"use client"

import { HardDrive, Minus, Plus } from "lucide-react"
import {
  BOOKING_FEE_MAX_KES,
  BOOKING_FEE_MIN_KES,
  GALLERY_PLANS,
  MAX_PRINT_ITEMS,
  PRINT_PRODUCTS,
  formatKes,
  planAmount,
  type BillingCycle,
  type PlanKey,
} from "@/lib/mpesa/catalog"

const QUICK_AMOUNTS = [1000, 2500, 5000, 10000]

const CYCLES: { key: BillingCycle; label: string }[] = [
  { key: "monthly", label: "Monthly" },
  { key: "yearly", label: "Yearly" },
]

const FIELD_LABEL = "text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400"

type GalleryPanelProps = {
  planKey: PlanKey
  cycle: BillingCycle
  onPlanChange: (key: PlanKey) => void
  onCycleChange: (cycle: BillingCycle) => void
}

export function GalleryPanel({ planKey, cycle, onPlanChange, onCycleChange }: GalleryPanelProps) {
  const selected = GALLERY_PLANS.find((plan) => plan.key === planKey) ?? GALLERY_PLANS[1]
  const yearlySaving = selected.monthlyKes * 12 - selected.yearlyKes

  return (
    <div className="space-y-4">
      <div>
        <p id="checkout-billing-label" className={FIELD_LABEL}>
          Billing
        </p>
        <div
          role="group"
          aria-labelledby="checkout-billing-label"
          className="mt-2 grid grid-cols-2 gap-1 rounded-full border border-white/10 bg-black/50 p-1"
        >
          {CYCLES.map((option) => {
            const active = cycle === option.key
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                onClick={() => onCycleChange(option.key)}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 ${
                  active ? "bg-lime-300 text-black" : "text-neutral-300 hover:text-white"
                }`}
              >
                {option.label}
                {option.key === "yearly" && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? "bg-black/15 text-black" : "bg-lime-300/15 text-lime-200"
                    }`}
                  >
                    −2 mo
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div role="radiogroup" aria-label="Choose your gallery plan" className="space-y-2">
        {GALLERY_PLANS.map((plan) => {
          const active = plan.key === selected.key
          const amount = planAmount(plan, cycle)
          return (
            <button
              key={plan.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onPlanChange(plan.key)}
              className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 ${
                active
                  ? "border-lime-300/70 bg-lime-300/[0.08]"
                  : "border-white/10 bg-white/[0.02] hover:border-white/25"
              }`}
            >
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[15px] font-semibold text-white">{plan.name}</span>
                  {plan.featured && (
                    <span className="rounded-full bg-lime-300/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-lime-200">
                      Popular
                    </span>
                  )}
                </span>
                <span className="mt-1 flex items-center gap-1.5 text-xs text-neutral-400">
                  <HardDrive className="size-3.5 shrink-0" aria-hidden="true" />
                  {plan.storageGb} GB storage
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2.5">
                <span className="text-right">
                  <span className="block text-[15px] font-bold leading-none text-white tabular-nums">
                    {formatKes(amount)}
                  </span>
                  <span className="mt-1 block text-[11px] text-neutral-400">
                    per {cycle === "yearly" ? "year" : "month"}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`grid size-5 shrink-0 place-items-center rounded-full border ${
                    active ? "border-lime-300 bg-lime-300" : "border-white/25"
                  }`}
                >
                  {active && <span className="size-2 rounded-full bg-black" />}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-xs leading-relaxed text-neutral-300">
        <span className="font-semibold text-white">{selected.name}</span> includes unlimited galleries and client
        proofing.{" "}
        {cycle === "yearly"
          ? `You save ${formatKes(yearlySaving)} paying yearly.`
          : `Prepay a year and save ${formatKes(yearlySaving)}.`}
      </p>
    </div>
  )
}

type BookingPanelProps = {
  amount: string
  reference: string
  amountError: string | null
  onAmountChange: (value: string) => void
  onReferenceChange: (value: string) => void
}

export function BookingPanel({
  amount,
  reference,
  amountError,
  onAmountChange,
  onReferenceChange,
}: BookingPanelProps) {
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="booking-amount" className={FIELD_LABEL}>
          Booking fee (KES)
        </label>
        <div
          className={`mt-2 flex h-12 items-center rounded-2xl border bg-black/40 px-3.5 transition-colors focus-within:border-lime-300/60 ${
            amountError ? "border-red-400/60" : "border-white/15"
          }`}
        >
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-400" aria-hidden="true">
            KES
          </span>
          <input
            id="booking-amount"
            name="booking-amount"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="5,000"
            maxLength={6}
            value={amount}
            onChange={(event) => onAmountChange(event.target.value.replace(/\D/g, ""))}
            aria-invalid={amountError ? true : undefined}
            aria-describedby={amountError ? "booking-amount-error" : "booking-amount-hint"}
            className="h-full w-full bg-transparent pl-2.5 text-base font-semibold tracking-wide text-white outline-none tabular-nums placeholder:font-normal placeholder:text-neutral-600"
          />
        </div>
        {amountError ? (
          <p id="booking-amount-error" role="alert" className="mt-1.5 text-xs leading-relaxed text-red-300">
            {amountError}
          </p>
        ) : (
          <p id="booking-amount-hint" className="mt-1.5 text-xs leading-relaxed text-neutral-500">
            Fees from {formatKes(BOOKING_FEE_MIN_KES)} to {formatKes(BOOKING_FEE_MAX_KES)}.
          </p>
        )}
        <div className="mt-2.5 flex flex-wrap gap-2">
          {QUICK_AMOUNTS.map((preset) => {
            const active = amount === String(preset)
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={active}
                onClick={() => onAmountChange(String(preset))}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 ${
                  active
                    ? "border-lime-300/70 bg-lime-300/15 text-lime-200"
                    : "border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25"
                }`}
              >
                {formatKes(preset)}
              </button>
            )
          })}
        </div>
      </div>

      <div>
        <label htmlFor="booking-reference" className={FIELD_LABEL}>
          What&apos;s it for? <span className="font-medium normal-case tracking-normal text-neutral-500">Optional</span>
        </label>
        <div className="mt-2 flex h-12 items-center rounded-2xl border border-white/15 bg-black/40 px-3.5 transition-colors focus-within:border-lime-300/60">
          <input
            id="booking-reference"
            name="booking-reference"
            type="text"
            autoComplete="off"
            maxLength={60}
            placeholder="e.g. Wanjiku & Brian — wedding"
            value={reference}
            onChange={(event) => onReferenceChange(event.target.value)}
            className="h-full w-full bg-transparent text-[15px] text-white outline-none placeholder:text-neutral-600"
          />
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">
          Helps you match this payment to the right booking. Shown on your summary.
        </p>
      </div>
    </div>
  )
}

type PrintPanelProps = {
  basket: Record<string, number>
  printCount: number
  onQtyChange: (id: string, qty: number) => void
}

export function PrintPanel({ basket, printCount, onQtyChange }: PrintPanelProps) {
  return (
    <div>
      <p className={FIELD_LABEL}>Choose your prints</p>
      <ul className="mt-2.5 space-y-2">
        {PRINT_PRODUCTS.map((product) => {
          const qty = basket[product.id] ?? 0
          const atProductCap = qty >= product.maxQty
          const atOrderCap = printCount >= MAX_PRINT_ITEMS
          return (
            <li
              key={product.id}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition-colors ${
                qty > 0 ? "border-lime-300/50 bg-lime-300/[0.06]" : "border-white/10 bg-white/[0.02]"
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight text-white">{product.name}</p>
                <p className="mt-1 text-[11px] leading-snug text-neutral-400">{product.detail}</p>
                <p className="mt-1.5 text-xs font-semibold text-neutral-200 tabular-nums">
                  {formatKes(product.priceKes)} <span className="font-normal text-neutral-500">each</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-label={`Remove one ${product.name}`}
                  disabled={qty === 0}
                  onClick={() => onQtyChange(product.id, qty - 1)}
                  className="grid size-9 place-items-center rounded-full border border-white/15 text-white transition-colors hover:border-white/35 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 disabled:opacity-30 disabled:hover:border-white/15 disabled:hover:bg-transparent"
                >
                  <Minus className="size-4" aria-hidden="true" />
                </button>
                <span className="w-5 text-center text-sm font-bold tabular-nums" aria-label={`${qty} selected`}>
                  {qty}
                </span>
                <button
                  type="button"
                  aria-label={`Add one ${product.name}`}
                  disabled={atProductCap || atOrderCap}
                  onClick={() => onQtyChange(product.id, qty + 1)}
                  className="grid size-9 place-items-center rounded-full border border-lime-300/40 bg-lime-300/10 text-lime-200 transition-colors hover:bg-lime-300/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 disabled:border-white/10 disabled:bg-transparent disabled:text-neutral-500 disabled:opacity-50"
                >
                  <Plus className="size-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-neutral-500">
        Orders up to {MAX_PRINT_ITEMS} prints. We&apos;ll confirm collection details once payment clears.
      </p>
    </div>
  )
}
