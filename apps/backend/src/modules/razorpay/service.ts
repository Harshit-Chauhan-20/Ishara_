import type {
  AuthorizePaymentInput,
  BigNumberInput,
  CapturePaymentInput,
  CancelPaymentInput,
  DeletePaymentInput,
  GetPaymentStatusInput,
  InitiatePaymentInput,
  ProviderWebhookPayload,
  RefundPaymentInput,
  RetrievePaymentInput,
  UpdatePaymentInput,
  WebhookActionResult,
} from "@medusajs/framework/types"
import {
  AbstractPaymentProvider,
  MathBN,
  MedusaError,
  PaymentSessionStatus,
} from "@medusajs/framework/utils"
import { randomUUID } from "node:crypto"
import Razorpay from "razorpay"
import {
  toPaise,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from "./helpers"

type RazorpayOptions = {
  keyId: string
  keySecret: string
  webhookSecret: string
}

type Data = Record<string, unknown>

const asRecord = (value: unknown): Data | undefined =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Data)
    : undefined

const asString = (value: unknown): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined

const paymentError = (message: string) =>
  new MedusaError(MedusaError.Types.INVALID_DATA, message)

const getPaymentStatus = (status: string): PaymentSessionStatus => {
  switch (status) {
    case "captured":
    case "refunded":
      return PaymentSessionStatus.CAPTURED
    case "authorized":
      return PaymentSessionStatus.AUTHORIZED
    case "failed":
      return PaymentSessionStatus.ERROR
    default:
      return PaymentSessionStatus.PENDING
  }
}

class RazorpayPaymentProvider extends AbstractPaymentProvider<RazorpayOptions> {
  static identifier = "razorpay"

  private readonly razorpay: Razorpay

  constructor(container: Record<string, unknown>, options: RazorpayOptions) {
    super(container, options)
    this.razorpay = new Razorpay({
      key_id: options.keyId,
      key_secret: options.keySecret,
    })
  }

  static validateOptions(options: Record<string, unknown>): void {
    for (const key of ["keyId", "keySecret", "webhookSecret"] as const) {
      if (typeof options[key] !== "string" || !options[key]) {
        throw paymentError(`Razorpay provider requires the ${key} option.`)
      }
    }
  }

  async initiatePayment(input: InitiatePaymentInput) {
    const data = input.data ?? {}
    const sessionId = asString(data.session_id)

    if (!sessionId) {
      throw paymentError("Razorpay payment session is missing its Medusa session ID.")
    }

    const result = await this.createOrder(
      input.amount,
      input.currency_code,
      sessionId,
      data
    )

    return {
      id: sessionId,
      status: PaymentSessionStatus.PENDING,
      data: result,
    }
  }

  async updatePayment(input: UpdatePaymentInput) {
    const data = input.data ?? {}
    const clientData = asRecord(data.client)

    if (clientData) {
      const verified = await this.verifyCheckoutPayment(
        data,
        clientData,
        input.amount,
        input.currency_code
      )

      return {
        status: PaymentSessionStatus.AUTHORIZED,
        data: verified,
      }
    }

    const existingPaymentId = asString(data.payment_id)
    if (existingPaymentId) {
      const payment = await this.getVerifiedPayment(
        existingPaymentId,
        data,
        input.amount,
        input.currency_code
      )

      return {
        status: getPaymentStatus(payment.status),
        data: { ...data, payment_status: payment.status },
      }
    }

    const expectedAmount = toPaise(input.amount)
    const sessionId = asString(data.session_id)

    if (
      sessionId &&
      asString(data.currency) === "INR" &&
      data.amount_paise === expectedAmount &&
      asString(data.order_id)
    ) {
      return { data }
    }

    if (!sessionId) {
      throw paymentError("Razorpay payment session is missing its Medusa session ID.")
    }

    return {
      data: await this.createOrder(
        input.amount,
        input.currency_code,
        sessionId,
        data
      ),
    }
  }

  async authorizePayment(input: AuthorizePaymentInput) {
    const data = input.data ?? {}
    const paymentId = asString(data.payment_id)
    let verifiedData: Data

    if (paymentId) {
      const payment = await this.getVerifiedPayment(
        paymentId,
        data,
        data.amount as BigNumberInput,
        asString(data.currency) ?? "INR"
      )
      verifiedData = { ...data, payment_status: payment.status }
    } else {
      const clientData = asRecord(data.client)
      if (!clientData) {
        throw paymentError("Razorpay checkout has not returned a payment.")
      }

      verifiedData = await this.verifyCheckoutPayment(
        data,
        clientData,
        data.amount as BigNumberInput,
        asString(data.currency) ?? "INR"
      )
    }

    const status = asString(verifiedData.payment_status)
    return {
      status:
        status === "captured"
          ? PaymentSessionStatus.CAPTURED
          : PaymentSessionStatus.AUTHORIZED,
      data: verifiedData,
    }
  }

  async capturePayment(input: CapturePaymentInput) {
    const data = input.data ?? {}
    const paymentId = asString(data.payment_id)

    if (!paymentId) {
      throw paymentError("Razorpay payment ID is missing; the payment cannot be captured.")
    }

    const payment = await this.razorpay.payments.fetch(paymentId)
    if (payment.status === "captured") {
      return { data: { ...data, payment_status: payment.status } }
    }
    if (payment.status !== "authorized") {
      throw paymentError(`Razorpay payment cannot be captured from status "${payment.status}".`)
    }

    const captured = await this.razorpay.payments.capture(
      paymentId,
      payment.amount,
      payment.currency
    )

    return {
      data: {
        ...data,
        payment_status: captured.status,
      },
    }
  }

  async refundPayment(input: RefundPaymentInput) {
    const data = input.data ?? {}
    const paymentId = asString(data.payment_id)

    if (!paymentId) {
      throw paymentError("Razorpay payment ID is missing; the payment cannot be refunded.")
    }

    const payment = await this.razorpay.payments.fetch(paymentId)
    if (payment.status !== "captured") {
      throw paymentError(`Razorpay payment cannot be refunded from status "${payment.status}".`)
    }

    const refund = await this.razorpay.payments.refund(paymentId, {
      amount: toPaise(input.amount),
    })

    return {
      data: {
        ...data,
        refund_id: refund.id,
      },
    }
  }

  async retrievePayment(input: RetrievePaymentInput) {
    const data = input.data ?? {}
    const paymentId = asString(data.payment_id)

    if (!paymentId) {
      throw paymentError("Razorpay payment ID is missing.")
    }

    const payment = await this.razorpay.payments.fetch(paymentId)
    return { data: { ...data, payment: { ...payment } } }
  }

  async getPaymentStatus(input: GetPaymentStatusInput) {
    const data = input.data ?? {}
    const paymentId = asString(data.payment_id)

    if (!paymentId) {
      return { status: PaymentSessionStatus.PENDING, data }
    }

    const payment = await this.razorpay.payments.fetch(paymentId)
    return {
      status: getPaymentStatus(payment.status),
      data: { ...data, payment_status: payment.status },
    }
  }

  async cancelPayment(input: CancelPaymentInput) {
    return this.deletePayment(input)
  }

  async deletePayment(input: DeletePaymentInput) {
    const data = input.data ?? {}
    const paymentId = asString(data.payment_id)

    if (!paymentId) {
      return { data: {} }
    }

    const payment = await this.razorpay.payments.fetch(paymentId)
    if (payment.status === "failed" || payment.status === "refunded") {
      return { data: {} }
    }

    throw paymentError(
      "Razorpay does not support cancelling an authorized or captured payment. Refund captured payments through the admin."
    )
  }

  async getWebhookActionAndData(
    payload: ProviderWebhookPayload["payload"]
  ): Promise<WebhookActionResult> {
    const signature = asString(payload.headers["x-razorpay-signature"])
    if (!signature) {
      throw paymentError("Razorpay webhook signature is missing.")
    }

    const rawBody =
      typeof payload.rawData === "string"
        ? payload.rawData
        : payload.rawData.toString("utf8")
    verifyWebhookSignature(rawBody, signature, this.config.webhookSecret)

    const body = asRecord(payload.data)
    const event = asString(body?.event)

    if (
      event !== "payment.authorized" &&
      event !== "payment.captured" &&
      event !== "payment.failed"
    ) {
      return { action: "not_supported" }
    }

    const eventPayload = asRecord(body?.payload)
    const paymentEntity = asRecord(asRecord(eventPayload?.payment)?.entity)
    const paymentId = asString(paymentEntity?.id)
    const orderId = asString(paymentEntity?.order_id)

    if (!paymentId || !orderId) {
      throw paymentError("Razorpay webhook is missing its payment or order ID.")
    }

    const [order, payment] = await Promise.all([
      this.razorpay.orders.fetch(orderId),
      this.razorpay.payments.fetch(paymentId),
    ])
    const sessionId = asString(order.notes?.medusa_session_id)

    if (!sessionId) {
      throw paymentError("Razorpay order is missing its Medusa payment session ID.")
    }
    if (
      payment.order_id !== order.id ||
      Number(payment.amount) !== Number(order.amount) ||
      payment.currency.toUpperCase() !== "INR"
    ) {
      throw paymentError("Razorpay webhook payment does not match its order.")
    }

    const action: WebhookActionResult["action"] =
      payment.status === "captured"
        ? "captured"
        : payment.status === "authorized"
          ? "authorized"
          : payment.status === "failed"
            ? "failed"
            : "pending"

    return {
      action,
      data: {
        session_id: sessionId,
        amount: MathBN.div(Number(payment.amount), 100),
      },
    }
  }

  private async createOrder(
    amount: BigNumberInput,
    currencyCode: string,
    sessionId: string,
    existingData: Data
  ): Promise<Data> {
    if (currencyCode.toUpperCase() !== "INR") {
      throw paymentError("Razorpay is configured to accept INR payments only.")
    }

    const amountInPaise = toPaise(amount)
    const order = await this.razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `ishara_${randomUUID().replace(/-/g, "")}`,
      notes: { medusa_session_id: sessionId },
    })

    return {
      ...existingData,
      session_id: sessionId,
      key_id: this.config.keyId,
      order_id: order.id,
      amount: MathBN.convert(amount).toString(),
      amount_paise: amountInPaise,
      currency: "INR",
      payment_status: "created",
    }
  }

  private async verifyCheckoutPayment(
    data: Data,
    clientData: Data,
    amount: BigNumberInput,
    currencyCode: string
  ): Promise<Data> {
    const orderId = asString(data.order_id)
    const responseOrderId = asString(clientData.razorpay_order_id)
    const paymentId = asString(clientData.razorpay_payment_id)
    const signature = asString(clientData.razorpay_signature)

    if (
      !orderId ||
      responseOrderId !== orderId ||
      !paymentId ||
      !signature
    ) {
      throw paymentError("Razorpay checkout response is incomplete or does not match the order.")
    }
    if (currencyCode.toUpperCase() !== "INR") {
      throw paymentError("Razorpay is configured to accept INR payments only.")
    }

    verifyCheckoutSignature(
      orderId,
      paymentId,
      signature,
      this.config.keySecret
    )

    const payment = await this.getVerifiedPayment(
      paymentId,
      data,
      amount,
      currencyCode
    )
    const nextData = { ...data }
    delete nextData.client

    return {
      ...nextData,
      payment_id: payment.id,
      payment_status: payment.status,
    }
  }

  private async getVerifiedPayment(
    paymentId: string,
    data: Data,
    amount: BigNumberInput,
    currencyCode: string
  ) {
    if (currencyCode.toUpperCase() !== "INR") {
      throw paymentError("Razorpay is configured to accept INR payments only.")
    }

    const expectedOrderId = asString(data.order_id)
    const payment = await this.razorpay.payments.fetch(paymentId)

    if (
      !expectedOrderId ||
      payment.order_id !== expectedOrderId ||
      Number(payment.amount) !== toPaise(amount) ||
      payment.currency.toUpperCase() !== "INR" ||
      (payment.status !== "authorized" && payment.status !== "captured")
    ) {
      throw paymentError("Razorpay payment does not match the current payment session.")
    }

    return payment
  }
}

export default RazorpayPaymentProvider
