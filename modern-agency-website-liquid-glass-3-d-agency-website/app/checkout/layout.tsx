import type { Metadata } from "next"
import type React from "react"

export const metadata: Metadata = {
  title: "Pay with M-Pesa | Epix Visuals Checkout",
  description:
    "Pay for Epix Visuals gallery plans, booking fees and print orders with M-Pesa STK Push — approve the prompt on your phone.",
  robots: { index: false, follow: false },
}

export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return children
}
