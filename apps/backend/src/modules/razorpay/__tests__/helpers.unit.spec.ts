import { createHmac } from "node:crypto"
import { describe, expect, it } from "@jest/globals"
import {
  toPaise,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from "../helpers"

describe("Razorpay payment helpers", () => {
  it("converts INR amounts to paise without floating point drift", () => {
    expect(toPaise("1234.56")).toBe(123456)
  })

  it("rejects amounts that cannot be represented as safe paise", () => {
    expect(() => toPaise("1.001")).toThrow()
    expect(() => toPaise("0")).toThrow()
  })

  it("verifies the checkout signature against the order and payment IDs", () => {
    const secret = "test-key-secret"
    const orderId = "order_123"
    const paymentId = "pay_456"
    const signature = createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex")

    expect(() =>
      verifyCheckoutSignature(orderId, paymentId, signature, secret)
    ).not.toThrow()
    expect(() =>
      verifyCheckoutSignature(orderId, paymentId, "invalid", secret)
    ).toThrow()
  })

  it("verifies webhook signatures over the unmodified request body", () => {
    const secret = "test-webhook-secret"
    const body = '{"event":"payment.captured"}'
    const signature = createHmac("sha256", secret).update(body).digest("hex")

    expect(() => verifyWebhookSignature(body, signature, secret)).not.toThrow()
    expect(() =>
      verifyWebhookSignature(body, signature, "wrong-secret")
    ).toThrow()
  })
})
