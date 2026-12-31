"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { CheckCircle2 } from "lucide-react"

type Currency = "INR" | "USD"

const ACCENT = "#C6FF3A"

const PRICES: Record<
  Currency,
  {
    exterior: string
    interior: string
    walkthrough: string
    save: string
    firstRange: string
    additional: string
    unitLabel: string
  }
> = {
  INR: {
    exterior: "Private",
    interior: "In Sync",
    walkthrough: "Full Res",
    save: "Self-Hosted",
    firstRange: "",
    additional: "",
    unitLabel: "built in",
  },
  USD: {
    exterior: "Private",
    interior: "In Sync",
    walkthrough: "Full Res",
    save: "Self-Hosted",
    firstRange: "",
    additional: "",
    unitLabel: "built in",
  },
}

function guessLocalCurrency(): Currency {
  const lang = typeof navigator !== "undefined" ? navigator.language : ""
  const tz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : ""
  if (/-(IN|PK|BD)\b/i.test(lang) || /(Kolkata|Karachi|Dhaka)/i.test(tz || "")) return "INR"
  return "USD"
}

export function PricingArchviz() {
  const [currency, setCurrency] = useState<Currency>("USD")
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch("/api/geo", { cache: "no-store" })
        if (!res.ok) throw new Error("geo failed")
        const data = await res.json()
        if (!cancelled) setCurrency(data?.currency === "INR" ? "INR" : "USD")
      } catch {
        if (!cancelled) setCurrency(guessLocalCurrency())
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section id="pricing" className="text-white">
      <div className="container mx-auto px-4 py-16 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <div
            className="mx-auto mb-4 inline-flex items-center rounded-full px-3 py-1 text-xs font-medium text-white"
            style={{ backgroundColor: "rgba(0, 0, 0, 0.6)", border: `1px solid ${ACCENT}` }}
          >
            Built into every Epix Visuals gallery
          </div>
          <h2 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Inside the gallery.</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-neutral-300">
            Everything your clients see when you share a private, branded Epix Visuals gallery.
          </p>
          <div className="mt-6">
            <Button
              asChild
              className="rounded-full px-5 text-neutral-900 hover:brightness-95"
              style={{ backgroundColor: "#f2f2f2" }}
            >
              <Link href="#services">Explore Features</Link>
            </Button>
          </div>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {/* Gallery access */}
          <Card className="relative overflow-hidden rounded-2xl liquid-glass shadow-[0_12px_40px_rgba(0,0,0,0.3)] transition-all duration-300">
            <div
              className="absolute right-4 top-11 rounded-full px-2 py-0.5 text-[10px]"
              style={{ backgroundColor: "#1f1f1f", color: "#d4d4d4" }}
            >
              {PRICES[currency].save}
            </div>
            <CardHeader className="space-y-3 pb-4">
              <h3 className="text-sm font-semibold text-neutral-100">Gallery Access</h3>
              <div className="flex items-end gap-2 text-white">
                <div className="text-xl font-bold tracking-tight">{PRICES[currency].exterior}</div>
                <span className="pb-0.5 text-[11px] text-neutral-300">{PRICES[currency].unitLabel}</span>
              </div>
              <Button
                className="w-full rounded-full px-4 py-2 text-sm font-medium transition-colors"
                style={{ backgroundColor: "#0a0a0a", color: "#ffffff", border: "1px solid #333" }}
              >
                See Features
              </Button>
            </CardHeader>
            <CardContent className="pt-0">
              <ul className="grid gap-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4" style={{ color: ACCENT }} />
                  <span className="text-sm text-neutral-100">Private gallery access</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4" style={{ color: ACCENT }} />
                  <span className="text-sm text-neutral-100">Password protection & shareable links</span>
                </li>
                {[
                  "Mobile-optimised viewing",
                  "Gallery expiration",
                  "Automatic archiving",
                  "Custom branding",
                ].map((f, i) => (
                  <li key={i + 100} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4" style={{ color: ACCENT }} />
                    <span className="text-sm text-neutral-100">{f}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter />
          </Card>

          {/* Client proofing */}
          <Card className="relative overflow-hidden rounded-2xl liquid-glass shadow-[0_12px_40px_rgba(0,0,0,0.3)] transition-all duration-300">
            <CardHeader className="space-y-3 pb-4">
              <h3 className="text-sm font-semibold text-neutral-100">Client Proofing</h3>
              <div className="flex items-end gap-2 text-white">
                <div className="text-xl font-bold tracking-tight">{PRICES[currency].interior}</div>
                <span className="pb-0.5 text-[11px] text-neutral-300">{PRICES[currency].unitLabel}</span>
              </div>
              <Button
                className="w-full rounded-full px-4 py-2 text-sm font-medium transition-colors"
                style={{ backgroundColor: "#0a0a0a", color: "#ffffff", border: "1px solid #333" }}
              >
                See Features
              </Button>
            </CardHeader>
            <CardContent className="pt-0">
              <ul className="grid gap-2">
                {[
                  "Browse photographs",
                  "Select favourites",
                  "Leave comments",
                  "Give ratings",
                  "Communicate photo selections",
                ].map((f, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4" style={{ color: ACCENT }} />
                    <span className="text-sm text-neutral-100">{f}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter />
          </Card>

          {/* Delivery */}
          <Card className="relative overflow-hidden rounded-2xl liquid-glass-enhanced shadow-[0_16px_50px_rgba(0,0,0,0.4)] transition-all duration-300">
            <CardHeader className="relative space-y-3 pb-4">
              <h3 className="text-sm font-semibold text-neutral-100">Photo &amp; Video Delivery</h3>
              <div className="flex items-end gap-2 text-white">
                <div className="text-xl font-bold tracking-tight">{PRICES[currency].walkthrough}</div>
                <span className="pb-0.5 text-[11px] text-neutral-300">photos &amp; video</span>
              </div>
              <Button
                className="w-full rounded-full px-4 py-2 text-sm font-medium transition-colors"
                style={{ backgroundColor: "#0a0a0a", color: "#ffffff", border: "1px solid #333" }}
              >
                See Features
              </Button>
            </CardHeader>
            <CardContent className="relative pt-0">
              <ul className="grid gap-2">
                {[
                  "Individual image downloads",
                  "Bulk gallery downloads",
                  "Optional watermarks",
                  "Download protection",
                  "Organised photo presentation",
                ].map((f, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4" style={{ color: ACCENT }} />
                    <span className="text-sm text-neutral-100">{f}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter />
          </Card>
        </div>
      </div>
    </section>
  )
}
