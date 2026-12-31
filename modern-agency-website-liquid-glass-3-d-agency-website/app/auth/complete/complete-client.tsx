"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Loader2 } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { FormAlert } from "@/components/auth/form-alert"
import { createClient } from "@/lib/supabase/client"
import { dashboardPath, exchangeSupabaseSession } from "@/lib/auth/exchange"

function AuthCompleteInner() {
  const searchParams = useSearchParams()
  const next = searchParams.get("next")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function run() {
      try {
        const supabase = createClient()
        const {
          data: { session },
        } = await supabase.auth.getSession()

        if (!session?.access_token) {
          if (!cancelled) {
            window.location.replace(`/login?next=${encodeURIComponent(next || "/admin")}`)
          }
          return
        }

        const exchanged = await exchangeSupabaseSession(session.access_token)
        if (!exchanged.ok) {
          try {
            await supabase.auth.signOut()
          } catch {
            // Best effort.
          }
          if (!cancelled) setError(exchanged.message)
          return
        }

        if (!cancelled) window.location.replace(dashboardPath(next))
      } catch (caught) {
        console.error("Finishing sign-in failed:", caught)
        if (!cancelled) setError("We couldn't finish signing you in. Please try again.")
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [next])

  if (error) {
    return (
      <AuthShell>
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-purple-300">
            Studio access
          </p>
          <h1 className="mt-2.5 text-balance text-[1.7rem] font-semibold leading-[1.15] tracking-tight sm:text-[2rem]">
            We couldn&apos;t open your studio
          </h1>
          <div className="mt-4">
            <FormAlert>{error}</FormAlert>
          </div>
          <div className="mt-7 flex flex-col gap-3">
            <Link
              href="/login"
              className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-lime-400 px-5 text-[15px] font-semibold text-black transition-all hover:bg-lime-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Back to sign in
            </Link>
            <Link
              href="/signup"
              className="inline-flex h-12 w-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] px-5 text-[15px] font-medium text-white transition-colors hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300/60"
            >
              Create a photographer account
            </Link>
          </div>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      <div className="flex flex-col items-start">
        <Loader2 className="h-6 w-6 animate-spin text-lime-300" aria-hidden="true" />
        <h1 className="mt-4 text-balance text-[1.7rem] font-semibold leading-[1.15] tracking-tight sm:text-[2rem]">
          Opening your studio
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-white/55">
          Confirming your account and taking you to your dashboard.
        </p>
      </div>
    </AuthShell>
  )
}

export function AuthCompleteClient() {
  return (
    <Suspense fallback={null}>
      <AuthCompleteInner />
    </Suspense>
  )
}
