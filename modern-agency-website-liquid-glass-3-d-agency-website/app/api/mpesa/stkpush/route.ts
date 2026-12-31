import { NextResponse } from "next/server"
import {
  ACCOUNT_REFERENCES,
  BOOKING_FEE_MAX_KES,
  BOOKING_FEE_MIN_KES,
  MAX_PRINT_ITEMS,
  TRANSACTION_DESCS,
  formatKes,
  getPlan,
  getPrintProduct,
  planAmount,
} from "@/lib/mpesa/catalog"
import { getMpesaConfig, initiateStkPush } from "@/lib/mpesa/client"
import { normalizeKenyanPhone } from "@/lib/mpesa/phone"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Purpose = "gallery" | "booking" | "print"

type OrderDraft = {
  purpose: Purpose
  amount: number
  summary: string
  accountReference: string
  description: string
}

type ParsedOrder = { ok: true; order: OrderDraft } | { ok: false; error: string }

function buildOrder(body: Record<string, unknown>): ParsedOrder {
  const purpose = body.purpose

  if (purpose === "gallery") {
    const plan = typeof body.plan === "string" ? getPlan(body.plan) : undefined
    if (!plan) return { ok: false, error: "Choose a gallery plan to continue." }
    const cycle = body.cycle === "yearly" ? "yearly" : "monthly"
    return {
      ok: true,
      order: {
        purpose,
        amount: planAmount(plan, cycle),
        summary: `${plan.name} plan · ${plan.storageGb} GB · ${cycle === "yearly" ? "Yearly" : "Monthly"}`,
        accountReference: ACCOUNT_REFERENCES.gallery,
        description: TRANSACTION_DESCS.gallery,
      },
    }
  }

  if (purpose === "booking") {
    const amount = body.amount
    if (typeof amount !== "number" || !Number.isInteger(amount)) {
      return { ok: false, error: "Enter a booking fee amount in whole shillings." }
    }
    if (amount < BOOKING_FEE_MIN_KES || amount > BOOKING_FEE_MAX_KES) {
      return {
        ok: false,
        error: `Booking fees must be between ${formatKes(BOOKING_FEE_MIN_KES)} and ${formatKes(BOOKING_FEE_MAX_KES)}.`,
      }
    }
    const reference =
      typeof body.reference === "string"
        ? body.reference.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 60)
        : ""
    return {
      ok: true,
      order: {
        purpose,
        amount,
        summary: reference ? `Booking fee · ${reference}` : "Booking fee",
        accountReference: ACCOUNT_REFERENCES.booking,
        description: TRANSACTION_DESCS.booking,
      },
    }
  }

  if (purpose === "print") {
    if (!Array.isArray(body.items)) return { ok: false, error: "Your print basket is empty." }

    const quantities = new Map<string, number>()
    for (const raw of body.items) {
      if (!raw || typeof raw !== "object") return { ok: false, error: "Your print basket is invalid." }
      const item = raw as { id?: unknown; qty?: unknown }
      if (typeof item.id !== "string") return { ok: false, error: "Your print basket is invalid." }
      if (typeof item.qty !== "number" || !Number.isInteger(item.qty) || item.qty < 1) {
        return { ok: false, error: "Print quantities must be whole numbers of at least 1." }
      }
      quantities.set(item.id, (quantities.get(item.id) ?? 0) + item.qty)
    }

    if (quantities.size === 0) return { ok: false, error: "Your print basket is empty." }

    let amount = 0
    let totalQty = 0
    for (const [id, qty] of quantities) {
      const product = getPrintProduct(id)
      if (!product) return { ok: false, error: "One of the prints in your basket is no longer available." }
      if (qty > product.maxQty) {
        return { ok: false, error: `${product.name} is limited to ${product.maxQty} per order.` }
      }
      totalQty += qty
      amount += product.priceKes * qty
    }

    if (totalQty > MAX_PRINT_ITEMS) {
      return { ok: false, error: `Print orders are limited to ${MAX_PRINT_ITEMS} items.` }
    }

    return {
      ok: true,
      order: {
        purpose,
        amount,
        summary: `Print shop · ${totalQty} item${totalQty === 1 ? "" : "s"}`,
        accountReference: ACCOUNT_REFERENCES.print,
        description: TRANSACTION_DESCS.print,
      },
    }
  }

  return { ok: false, error: "Choose what you are paying for." }
}

const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 6
const phoneCooldown = new Map<string, number>()
const ipHits = new Map<string, number[]>()

function rateLimit(ip: string, phone: string): "ok" | "phone" | "ip" {
  const now = Date.now()

  const recent = (ipHits.get(ip) ?? []).filter((stamp) => now - stamp < WINDOW_MS)
  if (recent.length >= MAX_PER_WINDOW) return "ip"

  const lastForPhone = phoneCooldown.get(phone) ?? 0
  if (now - lastForPhone < 45_000) return "phone"

  recent.push(now)
  ipHits.set(ip, recent)
  phoneCooldown.set(phone, now)
  if (ipHits.size > 5000) ipHits.clear()
  if (phoneCooldown.size > 5000) phoneCooldown.clear()
  return "ok"
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 })
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 })
  }

  const payload = body as Record<string, unknown>
  const parsed = buildOrder(payload)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const phone = typeof payload.phone === "string" ? normalizeKenyanPhone(payload.phone) : null
  if (!phone) {
    return NextResponse.json(
      { error: "Enter a valid Safaricom number, e.g. 0712 345 678." },
      { status: 400 },
    )
  }

  const configResult = getMpesaConfig()
  if (!configResult.ok) {
    return NextResponse.json(
      {
        error: "M-Pesa payments are not live yet. Please try again shortly.",
        code: "MPESA_NOT_CONFIGURED",
        missing: configResult.missing,
      },
      { status: 503 },
    )
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local"
  const limit = rateLimit(ip, phone)
  if (limit !== "ok") {
    return NextResponse.json(
      {
        error:
          limit === "phone"
            ? "An M-Pesa prompt was just sent to this number. Check your phone before trying again."
            : "Too many payment attempts. Please wait a few minutes and try again.",
      },
      { status: 429 },
    )
  }

  try {
    const result = await initiateStkPush(configResult.config, {
      phone,
      amount: parsed.order.amount,
      accountReference: parsed.order.accountReference,
      description: parsed.order.description,
    })

    if (!result.ok) {
      return NextResponse.json({ error: result.error, code: "MPESA_REJECTED" }, { status: 502 })
    }

    return NextResponse.json({
      checkoutRequestId: result.checkoutRequestId,
      customerMessage: result.customerMessage,
      summary: parsed.order.summary,
      amount: parsed.order.amount,
      phone,
    })
  } catch (error) {
    console.log("[v0] STK Push request failed:", error instanceof Error ? error.message : error)
    return NextResponse.json(
      { error: "We couldn't reach M-Pesa. Please try again in a moment.", code: "MPESA_UNAVAILABLE" },
      { status: 502 },
    )
  }
}
