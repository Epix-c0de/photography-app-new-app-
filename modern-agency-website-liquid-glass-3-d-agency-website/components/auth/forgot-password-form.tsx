"use client"

import { useState } from "react"
import Link from "next/link"
import { MailCheck } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { authCallbackUrl } from "@/lib/auth/redirect"
import { AuthField } from "./auth-field"
import { FormAlert } from "./form-alert"
import { AuthSubmitButton } from "./auth-submit-button"

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("")
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsLoading(true)

    try {
      const supabase = createClient()
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: authCallbackUrl("/reset-password"),
      })

      if (resetError) {
        const { code, status } = resetError as { code?: string; status?: number }
        if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || status === 429) {
          setError("Too many reset emails requested. Please wait a few minutes and try again.")
        } else {
          setError("Something went wrong. Please try again.")
        }
        return
      }

      // Supabase doesn't reveal whether an address exists — same confirmation either way.
      setSentTo(email.trim())
    } catch (caught) {
      console.error("Password reset request failed:", caught)
      setError("Something went wrong. Please try again.")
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
          If an account exists for{" "}
          <span className="font-medium text-white">{sentTo}</span>, a secure link to set a
          new password is on its way. It expires in one hour.
        </p>
        <div className="mt-7 flex flex-col gap-3">
          <Link
            href="/login"
            className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-lime-400 px-5 text-[15px] font-semibold text-black transition-all hover:bg-lime-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            Back to sign in
          </Link>
          <button
            type="button"
            onClick={() => setSentTo(null)}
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
        Password help
      </p>
      <h1 className="mt-2.5 text-balance text-[1.7rem] font-semibold leading-[1.15] tracking-tight sm:text-[2rem]">
        Reset your password
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-white/55">
        Enter the email tied to your studio and we&apos;ll send a secure link to set a
        new password.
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
          autoFocus
          disabled={isLoading}
        />

        {error && <FormAlert>{error}</FormAlert>}

        <AuthSubmitButton type="submit" loading={isLoading} loadingText="Sending link..." className="mt-1">
          Send reset link
        </AuthSubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-white/55">
        Remembered it?{" "}
        <Link
          href="/login"
          className="font-medium text-lime-300 transition-colors hover:text-lime-200"
        >
          Back to sign in
        </Link>
      </p>
      <p className="mt-2 text-center text-sm text-white/55">
        No account yet?{" "}
        <Link
          href="/signup"
          className="font-medium text-white/80 transition-colors hover:text-white"
        >
          Create one
        </Link>
      </p>
    </div>
  )
}
