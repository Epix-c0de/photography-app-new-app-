"use client"

import { useState } from "react"
import Link from "next/link"
import { MailCheck } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { authCallbackUrl } from "@/lib/auth/redirect"
import { dashboardPath, exchangeSupabaseSession } from "@/lib/auth/exchange"
import { AuthField } from "./auth-field"
import { FormAlert } from "./form-alert"
import { AuthSubmitButton } from "./auth-submit-button"

function signUpErrorMessage(error: unknown): { message: string; code: string } {
  const { code, status } = (error ?? {}) as { code?: string; status?: number }

  if (code === "weak_password") {
    return {
      code: "weak_password",
      message: "Choose a stronger password — at least 8 characters, mixing letters and numbers.",
    }
  }
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || status === 429) {
    return {
      code: "rate_limit",
      message: "Too many attempts. Please wait a few minutes and try again.",
    }
  }
  if (code === "email_address_invalid") {
    return { code: "email_invalid", message: "That email address doesn't look right. Check it and try again." }
  }
  return { code: "unknown", message: "Something went wrong while creating your account. Please try again." }
}

export function SignupForm({ next }: { next: string }) {
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsLoading(true)

    try {
      const supabase = createClient()
      const trimmedEmail = email.trim()
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo: authCallbackUrl(next),
          // Landing signup is the photographer onboarding path, so the
          // profile trigger must create an `admin` profile (mobile admin
          // signup sends the same metadata). Client accounts stay app-only.
          data: { full_name: fullName.trim(), role: "admin" },
        },
      })

      if (signUpError) {
        setError(signUpErrorMessage(signUpError).message)
        return
      }

      // With email confirmation off Supabase returns a live session immediately.
      if (data.session) {
        const exchanged = await exchangeSupabaseSession(data.session.access_token)
        if (!exchanged.ok) {
          try {
            await supabase.auth.signOut()
          } catch {
            // Best effort.
          }
          setError(exchanged.message)
          return
        }

        window.location.assign(dashboardPath(next))
        return
      }

      setSentTo(trimmedEmail)
    } catch (caught) {
      console.error("Sign up failed:", caught)
      setError("Something went wrong while creating your account. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  if (sentTo) {
    return (
      <div>
        <div className="grid h-11 w-11 place-items-center rounded-xl border border-lime-300/25 bg-lime-300/10 text-lime-300">
          <MailCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-balance text-[1.7rem] font-semibold leading-[1.15] tracking-tight sm:text-[2rem]">
          Check your inbox
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-white/55">
          We sent a confirmation link to{" "}
          <span className="font-medium text-white">{sentTo}</span>. Open it to activate
          your studio account and head straight to your dashboard.
        </p>
        <div className="mt-7 flex flex-col gap-3">
          <Link
            href="/login"
            className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-lime-400 px-5 text-[15px] font-semibold text-black transition-all hover:bg-lime-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            Go to sign in
          </Link>
          <button
            type="button"
            onClick={() => {
              setSentTo(null)
              setPassword("")
            }}
            className="self-center rounded-lg px-2 py-1 text-sm text-white/55 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300/60"
          >
            Use a different email
          </button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-purple-300">
        Get started
      </p>
      <h1 className="mt-2.5 text-balance text-[1.7rem] font-semibold leading-[1.15] tracking-tight sm:text-[2rem]">
        Create your studio account
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-white/55">
        Set up private galleries, client proofing and deliveries in a few minutes.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3.5">
        <AuthField
          label="Full name"
          name="fullName"
          type="text"
          value={fullName}
          onChange={setFullName}
          placeholder="Amina Wanjiru"
          autoComplete="name"
          required
          disabled={isLoading}
        />

        <AuthField
          label="Email"
          name="email"
          type="email"
          value={email}
          onChange={setEmail}
          placeholder="you@studio.com"
          autoComplete="email"
          required
          disabled={isLoading}
        />

        <AuthField
          label="Password"
          name="password"
          type="password"
          value={password}
          onChange={setPassword}
          placeholder="Create a password"
          autoComplete="new-password"
          minLength={8}
          hint="At least 8 characters."
          required
          disabled={isLoading}
        />

        {error && <FormAlert>{error}</FormAlert>}

        <AuthSubmitButton type="submit" loading={isLoading} loadingText="Creating your account..." className="mt-1">
          Create account
        </AuthSubmitButton>

        <p className="text-center text-xs leading-relaxed text-white/50">
          By creating an account you agree to our{" "}
          <Link href="/t&c" className="text-white/70 underline underline-offset-2 hover:text-white">
            Terms &amp; Conditions
          </Link>
          .
        </p>
      </form>

      <p className="mt-5 text-center text-sm text-white/55">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-lime-300 transition-colors hover:text-lime-200"
        >
          Sign in
        </Link>
      </p>
    </div>
  )
}
