"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { ArrowUpRight, CalendarCheck, CheckCircle2, HardDrive, Images, Printer, Smartphone } from "lucide-react"
import { MotionConfig, motion } from "framer-motion"
import { Button } from "@/components/ui/button"
import {
  EXTRA_STORAGE,
  GALLERY_PLANS,
  formatKes,
  planAmount,
  type BillingCycle,
} from "@/lib/mpesa/catalog"

const MPESA_WAYS = [
  {
    icon: Images,
    title: "Gallery plans",
    description: "Pay for your storage plan by STK Push — your plan activates as soon as M-Pesa confirms.",
    href: "/checkout?plan=studio",
    action: "Pay for a plan",
  },
  {
    icon: CalendarCheck,
    title: "Booking fees",
    description: "Clients approve their booking fee with their M-Pesa PIN — no card, no bank visit.",
    href: "/checkout?purpose=booking",
    action: "Pay a booking fee",
  },
  {
    icon: Printer,
    title: "Print shop",
    description: "Clients check out prints with M-Pesa STK Push and collect them from your studio.",
    href: "/checkout?purpose=print",
    action: "Order prints",
  },
]

const CYCLES: { key: BillingCycle; label: string }[] = [
  { key: "monthly", label: "Monthly" },
  { key: "yearly", label: "Yearly" },
]

export function Pricing() {
  const [cycle, setCycle] = useState<BillingCycle>("monthly")

  return (
    <section id="pricing" className="text-white">
      <div className="container mx-auto px-4 py-16 sm:py-24">
        <MotionConfig reducedMotion="user">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-lime-300/40 bg-black/50 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.2em] text-lime-300 backdrop-blur">
              Pricing · Billed in KES
            </span>
            <h2 className="mt-4 text-balance text-4xl font-extrabold tracking-tight sm:text-5xl">
              Pay for storage. <span className="text-lime-300">Not for galleries.</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-pretty text-sm leading-relaxed text-neutral-300 sm:text-base">
              Every plan includes unlimited galleries, client proofing and delivery. Choose the storage your studio
              needs and pay by M-Pesa STK Push — straight from your phone.
            </p>
          </div>

          <div className="mt-7 flex flex-col items-center gap-2">
            <div
              role="group"
              aria-label="Billing cycle"
              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/60 p-1 backdrop-blur"
            >
              {CYCLES.map((option) => {
                const active = cycle === option.key
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCycle(option.key)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 ${
                      active ? "bg-lime-300 text-black" : "text-neutral-300 hover:text-white"
                    }`}
                  >
                    {option.label}
                    {option.key === "yearly" && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          active ? "bg-black/15 text-black" : "bg-lime-300/15 text-lime-200"
                        }`}
                      >
                        2 months free
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-neutral-500">
              {cycle === "yearly" ? "One payment covers twelve months of storage." : "Billed every month in Kenyan Shillings."}
            </p>
          </div>

          <div className="mt-8 grid items-stretch gap-5 lg:grid-cols-3 lg:gap-6">
            {GALLERY_PLANS.map((plan, index) => {
              const amount = planAmount(plan, cycle)
              const yearlySaving = plan.monthlyKes * 12 - plan.yearlyKes
              return (
                <motion.div
                  key={plan.key}
                  className="h-full"
                  initial={{ opacity: 0, y: 36 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.6, delay: index * 0.08, ease: [0.22, 1, 0.36, 1] }}
                >
                  <article
                    className={`group relative flex h-full flex-col overflow-hidden rounded-[28px] border bg-neutral-950 transition-colors duration-300 ${
                      plan.featured
                        ? "border-lime-300/45 shadow-[0_30px_90px_-32px_rgba(184,245,61,0.5)]"
                        : "border-white/10 hover:border-white/25"
                    }`}
                  >
                    <div className="relative h-40 overflow-hidden sm:h-44">
                      <Image
                        src={plan.image}
                        alt={plan.imageAlt}
                        fill
                        sizes="(min-width: 1024px) 400px, 100vw"
                        className="object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                      />
                      <span
                        className={`pointer-events-none absolute inset-0 bg-gradient-to-b via-black/35 to-neutral-950 ${
                          plan.featured ? "from-lime-300/[0.12]" : "from-black/40"
                        }`}
                      />
                      <span
                        className={`absolute left-5 top-4 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] backdrop-blur ${
                          plan.featured
                            ? "border-lime-300/50 bg-lime-300/15 text-lime-200"
                            : "border-white/15 bg-black/55 text-white"
                        }`}
                      >
                        <span
                          className={`size-1.5 rounded-full ${plan.featured ? "bg-lime-300" : "bg-white/60"}`}
                          aria-hidden="true"
                        />
                        {plan.badge}
                      </span>
                      <span className="absolute right-5 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                        <HardDrive className="size-3.5 text-lime-300" aria-hidden="true" />
                        {plan.storageGb} GB
                      </span>
                      <div className="absolute inset-x-0 bottom-0 p-5">
                        <h3 className="text-2xl font-bold leading-none tracking-tight text-white">{plan.name}</h3>
                        <p className="mt-2 text-xs leading-relaxed text-white/65">{plan.tagline}</p>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col gap-5 px-5 pb-5 pt-4">
                      <div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-400">KES</span>
                          <span className="text-[38px] font-extrabold leading-none tracking-tight text-white tabular-nums">
                            {amount.toLocaleString("en-KE")}
                          </span>
                          <span className="text-xs text-white/50">/{cycle === "yearly" ? "year" : "month"}</span>
                        </div>
                        <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">
                          {cycle === "yearly"
                            ? `Works out to ${formatKes(Math.round(plan.yearlyKes / 12))}/month · you save ${formatKes(yearlySaving)}`
                            : `Billed monthly · go yearly and save ${formatKes(yearlySaving)}`}
                        </p>
                      </div>

                      <span className="h-px w-full bg-white/10" aria-hidden="true" />

                      <ul className="grid gap-2.5">
                        {plan.features.map((feature) => (
                          <li key={feature} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-lime-300" aria-hidden="true" />
                            <span className="text-sm leading-relaxed text-neutral-300">{feature}</span>
                          </li>
                        ))}
                      </ul>

                      <Button
                        asChild
                        className={`mt-auto h-11 w-full rounded-full px-5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300 ${
                          plan.featured
                            ? "bg-lime-300 text-black hover:bg-lime-200"
                            : "border border-white/15 bg-white/[0.04] text-white hover:border-lime-300/50 hover:bg-white/[0.1]"
                        }`}
                      >
                        <Link href={`/checkout?plan=${plan.key}&cycle=${cycle}`}>{plan.cta}</Link>
                      </Button>
                    </div>
                  </article>
                </motion.div>
              )
            })}
          </div>

          <div className="mt-10 rounded-[28px] border border-white/10 bg-neutral-950/85 p-5 sm:p-7">
            <div className="flex items-start gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#00A651] text-white">
                <Smartphone className="size-5" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold tracking-tight text-white">M-Pesa STK Push</h3>
                  <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-300">
                    M-PESA
                  </span>
                </div>
                <p className="mt-1.5 text-pretty text-sm leading-relaxed text-neutral-300">
                  Enter your number, approve the prompt on your phone with your M-Pesa PIN. No card details, no bank
                  queues — plans, booking fees and print orders all confirm in seconds.
                </p>
              </div>
            </div>

            <ul className="mt-5 grid gap-2.5 sm:grid-cols-3 sm:gap-3">
              {MPESA_WAYS.map(({ icon: Icon, title, description, href, action }) => (
                <li key={title}>
                  <Link
                    href={href}
                    className="group flex h-full flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 transition-colors hover:border-lime-300/40 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 sm:p-4"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-black/40 text-lime-300">
                        <Icon className="size-[18px]" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 text-sm font-semibold text-white">{title}</span>
                      <ArrowUpRight
                        className="size-4 shrink-0 text-neutral-500 transition-colors group-hover:text-lime-300"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="block text-pretty text-xs leading-relaxed text-neutral-400">{description}</span>
                    <span className="sr-only">{action}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-6 text-center text-xs leading-relaxed text-neutral-400">
            Prices in Kenyan Shillings (KES) · plans activate once M-Pesa confirms your payment.
            <br />
            Need more room? Extra storage from {formatKes(EXTRA_STORAGE.kesPerMonth)} per {EXTRA_STORAGE.gb} GB / month.
          </p>
        </MotionConfig>
      </div>
    </section>
  )
}
