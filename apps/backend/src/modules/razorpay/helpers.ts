import { createHmac, timingSafeEqual } from "node:crypto"
import { MathBN } from "@medusajs/framework/utils"
import type { BigNumberInput } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"

export function toPaise(amount: BigNumberInput): number {
  const paise = MathBN.mult(amount, 100)

  if (
    !paise.isInteger() ||
    !paise.isGreaterThan(0) ||
    !paise.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER)
  ) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Razorpay requires a positive INR amount in paise."
    )
  }

  return paise.toNumber()
}

export function verifyCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string
): void {
  const expected = createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest()
  const received = Buffer.from(signature, "hex")
  const valid =
    received.length === expected.length && timingSafeEqual(received, expected)

  if (!valid) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Razorpay payment signature verification failed."
    )
  }
}

export function verifyWebhookSignature(
  rawBody: string,
  signature: string,
  webhookSecret: string
): void {
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest()
  const received = Buffer.from(signature, "hex")
  const valid =
    received.length === expected.length && timingSafeEqual(received, expected)

  if (!valid) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Razorpay webhook signature verification failed."
    )
  }
}
