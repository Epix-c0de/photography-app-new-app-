"use client"

import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { AnimatePresence, MotionConfig, motion } from "framer-motion"
import {
  ArrowLeft,
  CalendarCheck,
  Images,
  Loader2,
  Lock,
  Printer,
  Smartphone,
  type LucideIcon,
} from "lucide-react"
import { BookingPanel, GalleryPanel, PrintPanel } from "@/components/checkout/order-panels"
import { FailedView, PaidView, PendingView } from "@/components/checkout/payment-status"
import {
  BOOKING_FEE_MAX_KES,
  BOOKING_FEE_MIN_KES,
  GALLERY_PLANS,
  MAX_PRINT_ITEMS,
  PRINT_PRODUCTS,
  formatKes,
  getPlan,
  getPrintProduct,
  planAmount,
  type BillingCycle,
  type PlanKey,
} from "@/lib/mpesa/catalog"
import { normalizeKenyanPhone } from "@/lib/mpesa/phone"

type Purpose = "gallery" | "booking" | "print"
type Phase = "form" | "sending" | "pending" | "paid" | "failed"

type PendingPayment = {
  checkoutRequestId: string
  phone: string
  summary: string
  amount: number
}

type Failure = { title: string; message: string }

const PURPOSES: { key: Purpose; label: string; icon: LucideIcon }[] = [
  { key: "gallery", label: "Gallery plan", icon: Images },
  { key: "booking", label: "Booking fee", icon: CalendarCheck },
  { key: "print", label: "Print shop", icon: Printer },
]

const STEPS = ["Enter your M-Pesa number", "Approve the prompt on your phone", "M-Pesa confirms your payment"]

const POLL_INTERVAL_MS = 3000
const POLL_DEADLINE_MS = 100_000

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

const FIELD_LABEL = "text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400"

// Apply the URL's plan/cycle/purpose before the browser paints, so the toggle
// doesn't flash its default state on load.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect

function MpesaCheckout() {
  const searchParams = useSearchParams()

  const [purpose, setPurpose] = useState<Purpose>("gallery")
  const [planKey, setPlanKey] = useState<PlanKey>("studio")
  const [cycle, setCycle] = useState<BillingCycle>("monthly")
  const [bookingAmount, setBookingAmount] = useState("")
  const [bookingRef, setBookingRef] = useState("")
  const [basket, setBasket] = useState<Record<string, number>>({})
  const [phone, setPhone] = useState("")

  const [phase, setPhase] = useState<Phase>("form")
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingPayment | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)

  useIsomorphicLayoutEffect(() => {
    const planParam = searchParams.get("plan")
    const purposeParam = searchParams.get("purpose")
    const cycleParam = searchParams.get("cycle")

    if (planParam && getPlan(planParam)) {
      setPlanKey(planParam as PlanKey)
      setPurpose("gallery")
    } else if (purposeParam === "booking" || purposeParam === "print") {
      setPurpose(purposeParam)
    }
    if (cycleParam === "yearly" || cycleParam === "monthly") setCycle(cycleParam)
  }, [searchParams])

  const selectedPlan = getPlan(planKey) ?? GALLERY_PLANS[1]

  const basketItems = useMemo(
    () =>
      PRINT_PRODUCTS.map((product) => ({ product, qty: basket[product.id] ?? 0 })).filter((item) => item.qty > 0),
    [basket],
  )
  const printCount = basketItems.reduce((sum, item) => sum + item.qty, 0)
  const printTotal = basketItems.reduce((sum, item) => sum + item.product.priceKes * item.qty, 0)

  const bookingNumber = bookingAmount === "" ? Number.NaN : Number(bookingAmount)
  const bookingValid =
    Number.isInteger(bookingNumber) && bookingNumber >= BOOKING_FEE_MIN_KES && bookingNumber <= BOOKING_FEE_MAX_KES
  const bookingError =
    purpose === "booking" && bookingAmount !== "" && !bookingValid
      ? `Enter an amount between ${formatKes(BOOKING_FEE_MIN_KES)} and ${formatKes(BOOKING_FEE_MAX_KES)}.`
      : null

  const total =
    purpose === "gallery"
      ? planAmount(selectedPlan, cycle)
      : purpose === "booking"
        ? bookingValid
          ? bookingNumber
          : 0
        : printTotal

  const summary =
    purpose === "gallery"
      ? `${selectedPlan.name} plan · ${selectedPlan.storageGb} GB · billed ${cycle === "yearly" ? "yearly" : "monthly"}`
      : purpose === "booking"
        ? bookingRef.trim()
          ? `Booking fee · ${bookingRef.trim()}`
          : "Booking fee"
        : printCount > 0
          ? `Print shop · ${printCount} item${printCount === 1 ? "" : "s"}`
          : "Add prints to your order to see the total."

  const canPay = total > 0 && phase !== "sending"
  const viewKey = phase === "pending" ? "pending" : phase === "paid" ? "paid" : phase === "failed" ? "failed" : "form"

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [viewKey])

  useEffect(() => {
    if (phase !== "pending" || !pending) return

    const startedAt = Date.now()
    let cancelled = false
    let timer: number | undefined

    const check = async () => {
      if (cancelled) return

      if (Date.now() - startedAt > POLL_DEADLINE_MS) {
        setFailure({
          title: "Prompt timed out",
          message:
            "We didn't get a confirmation from M-Pesa. If the prompt is still on your phone you can approve it — but don't pay twice. If money left your account, email hello@epixvisuals.com and we'll sort it out.",
        })
        setPhase("failed")
        return
      }

      try {
        const res = await fetch(`/api/mpesa/status?id=${encodeURIComponent(pending.checkoutRequestId)}`, {
          cache: "no-store",
        })
        const data = await res.json().catch(() => ({}))
        if (cancelled) return

        if (res.ok) {
          if (data.state === "paid") {
            setPhase("paid")
            return
          }
          if (data.state === "failed" || data.state === "cancelled") {
            setFailure({
              title: data.state === "cancelled" ? "Prompt cancelled" : "Payment not completed",
              message:
                typeof data.message === "string" && data.message
                  ? data.message
                  : "The payment was not completed. You can try again.",
            })
            setPhase("failed")
            return
          }
        }
      } catch {
        // Transient network hiccup — keep polling until the deadline.
      }

      timer = window.setTimeout(check, POLL_INTERVAL_MS)
    }

    timer = window.setTimeout(check, POLL_INTERVAL_MS)
    return () => {
      cancelled = true
      if (timer) window.clearTimeout(timer)
    }
  }, [phase, pending])

  const changePurpose = (next: Purpose) => {
    setPurpose(next)
    setFormError(null)
  }

  const changeQty = (id: string, qty: number) => {
    const product = getPrintProduct(id)
    if (!product) return
    setBasket((previous) => {
      const next = { ...previous }
      if (qty <= 0) delete next[id]
      else next[id] = Math.min(qty, product.maxQty, MAX_PRINT_ITEMS)
      return next
    })
  }

  const submit = async () => {
    if (phase === "sending") return

    setFormError(null)
    setPhoneError(null)

    const normalizedPhone = normalizeKenyanPhone(phone)
    if (!normalizedPhone) {
      setPhoneError("Enter a valid Safaricom number, e.g. 0712 345 678.")
      document.getElementById("phone")?.focus()
      return
    }

    if (purpose === "booking" && !bookingValid) {
      document.getElementById("booking-amount")?.focus()
      return
    }

    setPhase("sending")

    const payload =
      purpose === "gallery"
        ? { purpose, plan: planKey, cycle, phone }
        : purpose === "booking"
          ? { purpose, amount: bookingNumber, reference: bookingRef.trim(), phone }
          : {
              purpose,
              items: basketItems.map(({ product, qty }) => ({ id: product.id, qty })),
              phone,
            }

    try {
      const res = await fetch("/api/mpesa/stkpush", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok || typeof data.checkoutRequestId !== "string") {
        setFormError(
          typeof data.error === "string" ? data.error : "We couldn't start the M-Pesa request. Please try again.",
        )
        setPhase("form")
        return
      }

      setPending({
        checkoutRequestId: data.checkoutRequestId,
        phone: typeof data.phone === "string" ? data.phone : normalizedPhone,
        summary: typeof data.summary === "string" ? data.summary : summary,
        amount: typeof data.amount === "number" ? data.amount : total,
      })
      setPhase("pending")
    } catch {
      setFormError("Network error — check your connection and try again.")
      setPhase("form")
    }
  }

  const resetToForm = () => {
    setPending(null)
    setFailure(null)
    setFormError(null)
    setPhase("form")
  }

  const startOver = () => {
    setBookingAmount("")
    setBookingRef("")
    setBasket({})
    resetToForm()
  }

  const isSending = phase === "sending"

  return (
    <main className="min-h-[100dvh] bg-[#070707] text-white">
      <header className="liquid-glass-header sticky top-0 z-30 border-b border-white/10">
        <div className="mx-auto flex h-14 max-w-lg items-center justify-between gap-2 px-4">
          <Link
            href="/#pricing"
            aria-label="Back to pricing"
            className="grid size-9 place-items-center rounded-full border border-white/10 bg-white/5 text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
          <Link
            href="/"
            className="flex items-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300"
          >
            <Image src="/icons/picpeak-white.svg" alt="" width={22} height={22} className="size-5" />
            <span className="text-sm font-semibold tracking-tight">Epix Visuals</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-300">
            <Lock className="size-3 text-lime-300" aria-hidden="true" />
            Secure
          </span>
        </div>
      </header>

      <div className="mx-auto w-full max-w-lg px-4 pb-12 pt-6 sm:pt-10">
        <MotionConfig reducedMotion="user">
          <AnimatePresence mode="wait" initial={false}>
            {phase === "pending" && pending ? (
              <PendingView
                key="pending"
                amount={pending.amount}
                summary={pending.summary}
                phone={pending.phone}
                onCancel={resetToForm}
              />
            ) : phase === "paid" && pending ? (
              <PaidView
                key="paid"
                purpose={purpose}
                amount={pending.amount}
                summary={pending.summary}
                onStartOver={startOver}
              />
            ) : phase === "failed" && failure ? (
              <FailedView key="failed" title={failure.title} message={failure.message} onRetry={resetToForm} />
            ) : (
              <motion.div
                key="form"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3, ease: EASE }}
              >
                <div className="text-center">
                  <p className="inline-flex items-center gap-2 rounded-full border border-lime-300/30 bg-black/50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-lime-300">
                    <span className="size-1.5 rounded-full bg-[#00A651]" aria-hidden="true" />
                    M-Pesa checkout
                  </p>
                  <h1 className="mt-3 text-balance text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[40px]">
                    Pay with <span className="text-lime-300">M-Pesa.</span>
                  </h1>
                  <p className="mx-auto mt-3 max-w-sm text-pretty text-sm leading-relaxed text-neutral-300">
                    Choose what you&apos;re paying for, enter your Safaricom number, and approve the STK Push prompt on
                    your phone.
                  </p>
                </div>

                <form
                  noValidate
                  aria-busy={isSending}
                  onSubmit={(event) => {
                    event.preventDefault()
                    void submit()
                  }}
                  className="liquid-glass mt-6 rounded-[28px] p-4 sm:p-5"
                >
                  <fieldset disabled={isSending} className="min-w-0">
                    <legend className="sr-only">What are you paying for?</legend>
                    <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-black/40 p-1.5">
                      {PURPOSES.map(({ key, label, icon: Icon }) => {
                        const active = purpose === key
                        return (
                          <button
                            key={key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => changePurpose(key)}
                            className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 ${
                              active
                                ? "bg-lime-300 text-black"
                                : "text-neutral-300 hover:bg-white/[0.06] hover:text-white"
                            }`}
                          >
                            <Icon className="size-4" aria-hidden="true" />
                            <span className="text-[11px] font-semibold leading-tight">{label}</span>
                          </button>
                        )
                      })}
                    </div>

                    <div className="mt-4">
                      {purpose === "gallery" ? (
                        <GalleryPanel
                          planKey={planKey}
                          cycle={cycle}
                          onPlanChange={setPlanKey}
                          onCycleChange={setCycle}
                        />
                      ) : purpose === "booking" ? (
                        <BookingPanel
                          amount={bookingAmount}
                          reference={bookingRef}
                          amountError={bookingError}
                          onAmountChange={setBookingAmount}
                          onReferenceChange={setBookingRef}
                        />
                      ) : (
                        <PrintPanel basket={basket} printCount={printCount} onQtyChange={changeQty} />
                      )}
                    </div>

                    <div className="mt-5 border-t border-white/10 pt-4">
                      <p className="text-pretty text-xs leading-relaxed text-neutral-300">{summary}</p>
                      <div className="mt-3 flex items-end justify-between gap-3">
                        <span className="pb-0.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
                          Total to pay
                        </span>
                        <span
                          aria-live="polite"
                          className="text-[26px] font-extrabold leading-none tracking-tight text-lime-300 tabular-nums"
                        >
                          {total > 0 ? formatKes(total) : "—"}
                        </span>
                      </div>
                    </div>
                  </fieldset>

                  <div className="mt-5">
                    <label htmlFor="phone" className={FIELD_LABEL}>
                      M-Pesa number
                    </label>
                    <div
                      className={`mt-2 flex h-12 items-center gap-2.5 rounded-2xl border bg-black/40 px-3.5 transition-colors focus-within:border-lime-300/60 ${
                        phoneError ? "border-red-400/60" : "border-white/15"
                      }`}
                    >
                      <Smartphone className="size-4 shrink-0 text-neutral-400" aria-hidden="true" />
                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="0712 345 678"
                        value={phone}
                        disabled={isSending}
                        onChange={(event) => {
                          setPhone(event.target.value)
                          if (phoneError) setPhoneError(null)
                        }}
                        aria-invalid={phoneError ? true : undefined}
                        aria-describedby={phoneError ? "phone-error" : "phone-hint"}
                        className="h-full w-full bg-transparent text-base font-semibold tracking-wide text-white outline-none placeholder:font-normal placeholder:text-neutral-600 disabled:opacity-60"
                      />
                    </div>
                    {phoneError ? (
                      <p id="phone-error" role="alert" className="mt-1.5 text-xs leading-relaxed text-red-300">
                        {phoneError}
                      </p>
                    ) : (
                      <p id="phone-hint" className="mt-1.5 text-xs leading-relaxed text-neutral-500">
                        Safaricom line — M-Pesa will prompt this number.
                      </p>
                    )}
                  </div>

                  {formError && (
                    <p
                      role="alert"
                      className="mt-4 rounded-2xl border border-red-400/30 bg-red-400/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-200"
                    >
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={!canPay}
                    aria-busy={isSending}
                    className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-lime-300 px-5 text-sm font-bold tracking-tight text-black transition-colors hover:bg-lime-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-neutral-500 sm:text-[15px]"
                  >
                    {isSending ? (
                      <>
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        Sending prompt…
                      </>
                    ) : (
                      <>
                        <Smartphone className="size-4" aria-hidden="true" />
                        {total > 0 ? `Send STK Push · ${formatKes(total)}` : "Send STK Push"}
                      </>
                    )}
                  </button>

                  <p className="mt-3 flex items-start justify-center gap-1.5 text-center text-[11px] leading-relaxed text-neutral-400">
                    <Lock className="mt-0.5 size-3 shrink-0 text-lime-300" aria-hidden="true" />
                    <span>
                      You&apos;ll enter your M-Pesa PIN on your phone. Epix Visuals never sees it.
                    </span>
                  </p>
                </form>

                <ol className="mt-5 grid grid-cols-3 gap-2">
                  {STEPS.map((step, index) => (
                    <li key={step} className="rounded-2xl border border-white/10 bg-black/40 p-3">
                      <span className="grid size-5 place-items-center rounded-full bg-lime-300/15 text-[10px] font-bold text-lime-200">
                        {index + 1}
                      </span>
                      <p className="mt-2 text-pretty text-[11px] font-medium leading-snug text-neutral-300">{step}</p>
                    </li>
                  ))}
                </ol>

                <p className="mt-5 text-center text-xs leading-relaxed text-neutral-500">
                  Trouble paying? Email{" "}
                  <a
                    href="mailto:hello@epixvisuals.com"
                    className="font-medium text-lime-300 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"
                  >
                    hello@epixvisuals.com
                  </a>
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </MotionConfig>
      </div>
    </main>
  )
}

function CheckoutFallback() {
  return (
    <main className="grid min-h-[100dvh] place-items-center bg-[#070707] text-white">
      <Loader2 className="size-6 animate-spin text-lime-300 motion-reduce:animate-none" aria-label="Loading checkout" />
    </main>
  )
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<CheckoutFallback />}>
      <MpesaCheckout />
    </Suspense>
  )
}
