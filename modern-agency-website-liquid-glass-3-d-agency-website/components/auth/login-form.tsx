"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { authCallbackUrl } from "@/lib/auth/redirect"
import { dashboardPath, exchangeSupabaseSession } from "@/lib/auth/exchange"
import { AuthField } from "./auth-field"
import { FormAlert } from "./form-alert"
import { AuthSubmitButton } from "./auth-submit-button"

// Only the credential/existence signal is genericized — naming it would confirm
// whether an email is registered. Actionable states are passed through.
function loginErrorMessage(error: unknown): string {
  const { code, status } = (error ?? {}) as { code?: string; status?: number }

  if (code === "email_not_confirmed") {
    return "Confirm your email address first — we sent you a link when you signed up."
  }
  if (code === "over_request_rate_limit" || status === 429) {
    return "Too many attempts. Please wait a moment and try again."
  }
  if (code === "invalid_credentials") {
    return "Invalid email or password."
  }
  return "Something went wrong. Please try again."
}

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [needsConfirmation, setNeedsConfirmation] = useState(false)
  const [mfaRequired, setMfaRequired] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const router = useRouter()

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setNotice(null)
    setNeedsConfirmation(false)
    setMfaRequired(false)
    setIsLoading(true)

    try {
      const supabase = createClient()
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (signInError) {
        setNeedsConfirmation(signInError.code === "email_not_confirmed")
        setError(loginErrorMessage(signInError))
        return
      }

      const accessToken = signInData.session?.access_token
      if (!accessToken) {
        setError("Something went wrong. Please try again.")
        return
      }

      // Mint the PicPeak studio dashboard session from the Supabase login.
      const exchanged = await exchangeSupabaseSession(accessToken)
      if (!exchanged.ok) {
        try {
          await supabase.auth.signOut()
        } catch {
          // Best effort: never leave a half-signed-in Supabase session behind.
        }
        setMfaRequired(Boolean(exchanged.mfaRequired))
        setError(exchanged.message)
        return
      }

      window.location.assign(dashboardPath(next))
    } catch (caught) {
      console.error("Sign in failed:", caught)
      setError("Something went wrong. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  async function handleResend() {
    if (!email.trim()) {
      setError("Enter your email address above, then resend the link.")
      return
    }

    setIsResending(true)
    setError(null)
    setNotice(null)

    try {
      const supabase = createClient()
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: authCallbackUrl(next) },
      })

      if (resendError && (resendError.status === 429 || resendError.code === "over_email_send_rate_limit")) {
        setError("Too many emails requested. Please wait a few minutes and try again.")
        return
      }

      // Neutral wording either way so the response can't be used to probe accounts.
      setNeedsConfirmation(false)
      setNotice("If that address still needs confirming, a fresh link is on its way.")
    } catch (caught) {
      console.error("Resend confirmation failed:", caught)
      setError("Something went wrong. Please try again.")
    } finally {
      setIsResending(false)
    }
  }

  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-purple-300">
        Welcome back
      </p>
      <h1 className="mt-2.5 text-balance text-[1.7rem] font-semibold leading-[1.15] tracking-tight sm:text-[2rem]">
        Sign in to your studio
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-white/55">
        Pick up where you left off — galleries, proofing and deliveries in one place.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 flex flex-col gap-4">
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
          placeholder="Your password"
          autoComplete="current-password"
          required
          disabled={isLoading}
          labelAction={
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-purple-300 transition-colors hover:text-purple-200"
            >
              Forgot password?
            </Link>
          }
        />

        {error && (
          <FormAlert>
            {error}
            {mfaRequired && (
              <a
                href="/admin/mfa-login"
                className="mt-2 block font-medium text-lime-300 underline underline-offset-4 transition-colors hover:text-lime-200"
              >
                Continue with two-factor sign-in
              </a>
            )}
            {needsConfirmation && (
              <button
                type="button"
                onClick={handleResend}
                disabled={isResending}
                className="mt-2 block font-medium text-lime-300 underline underline-offset-4 transition-colors hover:text-lime-200 disabled:opacity-60"
              >
                {isResending ? "Sending..." : "Resend confirmation email"}
              </button>
            )}
          </FormAlert>
        )}
        {notice && <FormAlert tone="success">{notice}</FormAlert>}

        <AuthSubmitButton type="submit" loading={isLoading} loadingText="Signing in..." className="mt-1">
          Sign in
        </AuthSubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-white/55">
        New to Epix Visuals?{" "}
        <Link
          href="/signup"
          className="font-medium text-lime-300 transition-colors hover:text-lime-200"
        >
          Create an account
        </Link>
      </p>
    </div>
  )
}
