"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import { Check, Smartphone, X } from "lucide-react"
import { formatKes } from "@/lib/mpesa/catalog"
import { formatKenyanPhone } from "@/lib/mpesa/phone"

export type PaymentPurpose = "gallery" | "booking" | "print"

const PAID_COPY: Record<PaymentPurpose, string> = {
  gallery: "Your gallery plan is active. Keep your M-Pesa message as your receipt.",
  booking: "Your booking fee is confirmed. Keep your M-Pesa message as your receipt.",
  print: "Your print order is confirmed. We\u2019ll email you collection details shortly.",
}

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

const viewMotion = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -12 },
  transition: { duration: 0.3, ease: EASE },
}

const primaryAction =
  "inline-flex h-12 w-full items-center justify-center rounded-full bg-lime-300 px-5 text-sm font-bold tracking-tight text-black transition-colors hover:bg-lime-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"

const secondaryAction =
  "inline-flex h-11 w-full items-center justify-center rounded-full border border-white/15 bg-white/[0.04] px-5 text-sm font-semibold text-white transition-colors hover:border-white/30 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"

type PendingViewProps = {
  amount: number
  summary: string
  phone: string
  onCancel: () => void
}

export function PendingView({ amount, summary, phone, onCancel }: PendingViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <motion.section
      key="pending"
      {...viewMotion}
      aria-labelledby="pending-heading"
      className="liquid-glass rounded-[28px] p-5 text-center sm:p-7"
    >
      <div className="relative mx-auto grid size-20 place-items-center">
        <motion.span
          aria-hidden="true"
          className="absolute inset-1 rounded-full border border-lime-300/60"
          animate={{ scale: [1, 1.45], opacity: [0.7, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
        />
        <span className="relative grid size-16 place-items-center rounded-full border border-lime-300/40 bg-lime-300/10 text-lime-300">
          <Smartphone className="size-7" aria-hidden="true" />
        </span>
      </div>

      <h1
        id="pending-heading"
        ref={headingRef}
        tabIndex={-1}
        className="mt-5 text-balance text-2xl font-extrabold tracking-tight text-white outline-none"
      >
        Check your phone
      </h1>
      <p className="mx-auto mt-2 max-w-xs text-pretty text-sm leading-relaxed text-neutral-300">
        We sent an M-Pesa prompt to <span className="font-semibold text-white">{formatKenyanPhone(phone)}</span>. Enter
        your M-Pesa PIN on the prompt to approve this payment.
      </p>

      <div className="mt-5 rounded-2xl border border-white/10 bg-black/40 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400">Amount to approve</p>
        <p className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight text-lime-300 tabular-nums">
          {formatKes(amount)}
        </p>
        <p className="mt-2 text-pretty text-xs leading-relaxed text-neutral-400">{summary}</p>
      </div>

      <p role="status" aria-live="polite" className="mt-4 inline-flex items-center justify-center gap-2 text-[13px] text-neutral-200">
        <motion.span
          aria-hidden="true"
          className="size-2 rounded-full bg-lime-300"
          animate={{ opacity: [1, 0.25, 1] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
        Waiting for M-Pesa confirmation…
      </p>
      <p className="mx-auto mt-1.5 max-w-xs text-pretty text-xs leading-relaxed text-neutral-500">
        It can take up to a minute. Keep this page open while the prompt is on your phone.
      </p>

      <button type="button" onClick={onCancel} className={`${secondaryAction} mt-5`}>
        Cancel and edit details
      </button>
    </motion.section>
  )
}

type PaidViewProps = {
  purpose: PaymentPurpose
  amount: number
  summary: string
  onStartOver: () => void
}

export function PaidView({ purpose, amount, summary, onStartOver }: PaidViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <motion.section
      key="paid"
      {...viewMotion}
      aria-labelledby="paid-heading"
      className="liquid-glass rounded-[28px] p-5 text-center sm:p-7"
    >
      <motion.span
        aria-hidden="true"
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 18 }}
        className="mx-auto grid size-16 place-items-center rounded-full bg-lime-300 text-black"
      >
        <Check className="size-8" strokeWidth={3} />
      </motion.span>

      <h1
        id="paid-heading"
        ref={headingRef}
        tabIndex={-1}
        className="mt-5 text-balance text-2xl font-extrabold tracking-tight text-white outline-none"
      >
        Payment confirmed
      </h1>
      <p className="mt-2 text-[34px] font-extrabold leading-none tracking-tight text-lime-300 tabular-nums">
        {formatKes(amount)}
      </p>
      <p className="mt-2 text-pretty text-xs leading-relaxed text-neutral-400">{summary}</p>

      <p className="mx-auto mt-4 max-w-xs text-pretty text-sm leading-relaxed text-neutral-300">
        {PAID_COPY[purpose]}
      </p>

      <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-neutral-300">
        <span className="size-2 rounded-full bg-[#00A651]" aria-hidden="true" />
        Paid with M-Pesa
      </p>

      <div className="mt-6 space-y-2.5">
        <Link href="/" className={primaryAction}>
          Back to Epix Visuals
        </Link>
        <button type="button" onClick={onStartOver} className={secondaryAction}>
          Make another payment
        </button>
      </div>
    </motion.section>
  )
}

type FailedViewProps = {
  title: string
  message: string
  onRetry: () => void
}

export function FailedView({ title, message, onRetry }: FailedViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <motion.section
      key="failed"
      {...viewMotion}
      aria-labelledby="failed-heading"
      className="liquid-glass rounded-[28px] p-5 text-center sm:p-7"
    >
      <span
        aria-hidden="true"
        className="mx-auto grid size-16 place-items-center rounded-full border border-red-400/30 bg-red-400/10 text-red-300"
      >
        <X className="size-8" strokeWidth={2.5} />
      </span>

      <h1
        id="failed-heading"
        ref={headingRef}
        tabIndex={-1}
        className="mt-5 text-balance text-2xl font-extrabold tracking-tight text-white outline-none"
      >
        {title}
      </h1>
      <p className="mx-auto mt-2 max-w-xs text-pretty text-sm leading-relaxed text-neutral-300">{message}</p>

      <div className="mt-6 space-y-2.5">
        <button type="button" onClick={onRetry} className={primaryAction}>
          Try again
        </button>
        <Link href="/#pricing" className={secondaryAction}>
          Back to pricing
        </Link>
      </div>
    </motion.section>
  )
}
