"use client"

import { isRazorpay } from "@lib/constants"
import {
  submitRazorpayPayment,
} from "@lib/data/razorpay"
import type { RazorpayPaymentResult } from "@lib/data/razorpay"
import { HttpTypes } from "@medusajs/types"
import { Button } from "@modules/common/components/ui"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import ErrorMessage from "../error-message"

const SCRIPT_URL = "https://checkout.razorpay.com/v1/checkout.js"

type CheckoutResponse = {
  razorpay_payment_id: string
  razorpay_order_id: string
  razorpay_signature: string
}

type RazorpayOptions = {
  key: string
  amount: number
  currency: string
  name: string
  order_id: string
  prefill: {
    name?: string
    email?: string
    contact?: string
  }
  handler: (response: CheckoutResponse) => void
  modal: {
    ondismiss: () => void
  }
  theme: {
    color: string
  }
}

type RazorpayCheckout = {
  open: () => void
  on: (event: "payment.failed", handler: () => void) => void
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayCheckout
  }
}

type RazorpayPaymentButtonProps = {
  cart: HttpTypes.StoreCart
  notReady: boolean
  "data-testid"?: string
}

const RazorpayPaymentButton = ({
  cart,
  notReady,
  "data-testid": dataTestId,
}: RazorpayPaymentButtonProps) => {
  const [scriptReady, setScriptReady] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const router = useRouter()
  const session = cart.payment_collection?.payment_sessions?.find((payment) =>
    isRazorpay(payment.provider_id)
  )
  const data = session?.data
  const keyId = typeof data?.key_id === "string" ? data.key_id : undefined
  const orderId =
    typeof data?.order_id === "string" ? data.order_id : undefined
  const amount =
    typeof data?.amount_paise === "number" &&
    Number.isSafeInteger(data.amount_paise)
      ? data.amount_paise
      : undefined
  const currency =
    typeof data?.currency === "string" ? data.currency : undefined
  const paymentId =
    typeof data?.payment_id === "string" ? data.payment_id : undefined

  useEffect(() => {
    if (paymentId) {
      return
    }

    if (window.Razorpay) {
      const timer = window.setTimeout(() => setScriptReady(true), 0)
      return () => window.clearTimeout(timer)
    }

    let script = document.querySelector<HTMLScriptElement>(
      `script[src="${SCRIPT_URL}"]`
    )
    const isNewScript = !script

    if (!script) {
      script = document.createElement("script")
      script.src = SCRIPT_URL
      script.async = true
    }

    const onLoad = () => setScriptReady(true)
    const onError = () =>
      setErrorMessage("Could not load Razorpay checkout. Please try again.")

    script.addEventListener("load", onLoad)
    script.addEventListener("error", onError)
    if (isNewScript) {
      document.body.appendChild(script)
    }

    return () => {
      script?.removeEventListener("load", onLoad)
      script?.removeEventListener("error", onError)
    }
  }, [paymentId])

  const handlePayment = async () => {
    if (paymentId) {
      setSubmitting(true)
      setErrorMessage(null)
      try {
        const result = await submitRazorpayPayment(undefined, cart.id)
        if ("error" in result) {
          setErrorMessage(result.error)
          router.refresh()
          setSubmitting(false)
        }
      } catch {
        setErrorMessage(
          "Your payment could not be confirmed. Please check your orders before trying again."
        )
        router.refresh()
        setSubmitting(false)
      }
      return
    }

    if (!window.Razorpay || !keyId || !orderId || !amount || !currency) {
      setErrorMessage("Razorpay checkout is not ready. Please refresh and try again.")
      return
    }

    setErrorMessage(null)
    setSubmitting(true)

    const checkout = new window.Razorpay({
      key: keyId,
      amount,
      currency,
      name: "ISHARA",
      order_id: orderId,
      prefill: {
        name: [
          cart.billing_address?.first_name,
          cart.billing_address?.last_name,
        ]
          .filter(Boolean)
          .join(" "),
        email: cart.email ?? undefined,
        contact: cart.billing_address?.phone ?? undefined,
      },
      handler: async (response) => {
        try {
          const result: RazorpayPaymentResult = await submitRazorpayPayment(
            response,
            cart.id
          )
          if ("error" in result) {
            setErrorMessage(result.error)
            router.refresh()
            setSubmitting(false)
          }
        } catch {
          setErrorMessage(
            "Your payment could not be confirmed. Please check your orders before trying again."
          )
          router.refresh()
          setSubmitting(false)
        }
      },
      modal: {
        ondismiss: () => setSubmitting(false),
      },
      theme: {
        color: "#8f2638",
      },
    })

    checkout.on("payment.failed", () => {
      setErrorMessage("Your payment was not completed. Please try again.")
      setSubmitting(false)
    })
    checkout.open()
  }

  return (
    <>
      <Button
        disabled={
          notReady ||
          submitting ||
          (!paymentId &&
            (!scriptReady || !keyId || !orderId || !amount || !currency))
        }
        onClick={handlePayment}
        size="large"
        isLoading={submitting}
        data-testid={dataTestId}
      >
        {paymentId ? "Complete order" : "Pay securely"}
      </Button>
      <ErrorMessage
        error={
          errorMessage ??
          (!paymentId && (!keyId || !orderId)
            ? "Razorpay checkout is not configured for this payment session."
            : null)
        }
        data-testid="razorpay-payment-error-message"
      />
    </>
  )
}

export default RazorpayPaymentButton
