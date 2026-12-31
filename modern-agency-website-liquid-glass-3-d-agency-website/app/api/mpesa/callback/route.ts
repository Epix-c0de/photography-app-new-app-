import { NextResponse } from "next/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type CallbackItem = { Name?: string; Value?: string | number }

// Daraja posts the final result of every STK Push here. We acknowledge it so
// Safaricom stops retrying; the checkout screen confirms payment by querying
// the STK status endpoint, so no record is stored on this route.
export async function POST(request: Request) {
  let body: { Body?: { stkCallback?: { CheckoutRequestID?: string; ResultCode?: number; CallbackMetadata?: { Item?: CallbackItem[] } } } }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" })
  }

  const callback = body?.Body?.stkCallback
  if (callback?.CheckoutRequestID) {
    const items = callback.CallbackMetadata?.Item ?? []
    const pick = (name: string) => items.find((item) => item.Name === name)?.Value
    console.log("[v0] M-Pesa callback received", {
      checkoutRequestId: callback.CheckoutRequestID,
      resultCode: callback.ResultCode,
      amount: pick("Amount"),
      receipt: pick("MpesaReceiptNumber"),
    })
  }

  return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" })
}
