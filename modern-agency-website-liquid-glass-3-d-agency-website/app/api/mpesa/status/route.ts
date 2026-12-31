import { NextResponse } from "next/server"
import { getMpesaConfig, queryStkPush } from "@/lib/mpesa/client"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const CHECKOUT_ID_PATTERN = /^[A-Za-z0-9_]{8,64}$/

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!CHECKOUT_ID_PATTERN.test(id)) {
    return NextResponse.json({ error: "Invalid payment reference." }, { status: 400 })
  }

  const configResult = getMpesaConfig()
  if (!configResult.ok) {
    return NextResponse.json(
      { error: "M-Pesa payments are not live yet.", code: "MPESA_NOT_CONFIGURED" },
      { status: 503 },
    )
  }

  try {
    const result = await queryStkPush(configResult.config, id)
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.log("[v0] STK query failed:", error instanceof Error ? error.message : error)
    return NextResponse.json(
      { error: "We couldn't check this payment right now." },
      { status: 502 },
    )
  }
}
