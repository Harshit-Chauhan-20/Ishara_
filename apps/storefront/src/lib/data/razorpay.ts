"use server"

import { sdk } from "@lib/config"
import { isRazorpay } from "@lib/constants"
import { HttpTypes } from "@medusajs/types"
import { unstable_rethrow } from "next/navigation"
import { placeOrder } from "./cart"
import { getAuthHeaders, getCartId } from "./cookies"

type RazorpayCheckoutResponse = {
  razorpay_payment_id: string
  razorpay_order_id: string
  razorpay_signature: string
}

export type RazorpayPaymentResult = { success: true } | { error: string }

const GENERIC_ERROR =
  "We couldn't verify your payment. Please try again or contact support."

const getRazorpaySession = async (cartId: string) => {
  const { cart } = await sdk.client.fetch<HttpTypes.StoreCartResponse>(
    `/store/carts/${cartId}`,
    {
      method: "GET",
      headers: { ...(await getAuthHeaders()) },
      cache: "no-store",
    }
  )

  const session = cart.payment_collection?.payment_sessions?.find((payment) =>
    isRazorpay(payment.provider_id)
  )

  return session && { collectionId: cart.payment_collection!.id, session }
}

export async function submitRazorpayPayment(
  response?: RazorpayCheckoutResponse,
  cartId?: string
): Promise<RazorpayPaymentResult> {
  const id = cartId || (await getCartId())
  if (!id) {
    return { error: GENERIC_ERROR }
  }

  const current = await getRazorpaySession(id)
  if (!current) {
    return { error: GENERIC_ERROR }
  }

  if (typeof current.session.data?.payment_id === "string") {
    try {
      await placeOrder(id)
      return { success: true }
    } catch (error) {
      unstable_rethrow(error)
      return { error: GENERIC_ERROR }
    }
  }

  if (
    !response ||
    typeof response.razorpay_payment_id !== "string" ||
    typeof response.razorpay_order_id !== "string" ||
    typeof response.razorpay_signature !== "string"
  ) {
    return { error: GENERIC_ERROR }
  }

  const expectedOrderId = current?.session.data?.order_id

  if (
    typeof expectedOrderId !== "string" ||
    expectedOrderId !== response.razorpay_order_id
  ) {
    return { error: GENERIC_ERROR }
  }

  try {
    await sdk.store.payment.updatePaymentSession(
      current.collectionId,
      current.session.id,
      { client_data: response },
      {},
      { ...(await getAuthHeaders()) }
    )

    await placeOrder(id)
    return { success: true }
  } catch (error) {
    unstable_rethrow(error)
    return { error: GENERIC_ERROR }
  }
}
