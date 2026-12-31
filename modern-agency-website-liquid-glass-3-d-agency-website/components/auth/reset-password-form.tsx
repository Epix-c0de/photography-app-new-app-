"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { dashboardPath, exchangeSupabaseSession } from "@/lib/auth/exchange"
import { AuthField } from "./auth-field"
import { FormAlert } from "./form-alert"
import { AuthSubmitButton } from "./auth-submit-button"

type PasswordError = { message: string; expired: boolean }

function updatePasswordError(error: unknown): PasswordError {
  const { code, message } = (error ?? {}) as { code?: string; message?: string }

  if (code === "weak_password") {
    return {
      expired: false,
      message: "Choose a stronger password — at least 8 characters, mixing letters and numbers.",
    }
  }
  if (code === "same_password") {
    return {
      expired: false,
      message: "Your new password must be different from your current one.",
    }
  }
  if (/session missing|not authenticated|invalid claim/i.test(message ?? "")) {
    return {
      expired: true,
      message: "Your reset link has expired. Request a new one to continue.",
    }
  }
  return { expired: false, message: "Something went wrong. Please try again." }
}

export function ResetPasswordForm() {
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState<PasswordError | null>(null)
  const [isUpdated, setIsUpdated] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (password.length < 8) {
      setError({ expired: false, message: "Use at least 8 characters for your new password." })
      return
    }
    if (password !== confirmPassword) {
      setError({ expired: false, message: "Those passwords don't match. Try typing them again." })
      return
    }

    setIsLoading(true)

    try {
      const supabase = createClient()
      const { error: updateError } = await supabase.auth.updateUser({ password })

      if (updateError) {
        setError(updatePasswordError(updateError))
        return
      }

      // The password is updated and Supabase has a live session. Mint the
      // PicPeak dashboard session so we can land them straight in /admin.
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (session?.access_token) {
        const exchanged = await exchangeSupabaseSession(session.access_token)
        if (!exchanged.ok) {
          try {
            await supabase.auth.signOut()
          } catch {
            // Best effort.
          }
          setError({
            expired: false,
            message: `${exchanged.message} Your password was updated — sign in again to continue.`,
          })
          return
        }
      }

      setIsUpdated(true)
      router.refresh()
      window.setTimeout(() => {
        window.location.assign(dashboardPath("/admin"))
      }, 900)
    } catch (caught) {
      console.error("Password update failed:", caught)
      setError({ expired: false, message: "Something went wrong. Please try again." })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-purple-300">
        Almost there
      </p>
      <h1 className="mt-2.5 text-balance text-[1.7rem] font-semibold leading-[1.15] tracking-tight sm:text-[2rem]">
        Choose a new password
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-white/55">
        Pick something strong you don&apos;t use elsewhere. You&apos;ll stay signed in on
        this device.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 flex flex-col gap-4">
        <AuthField
          label="New password"
          name="new-password"
          type="password"
          value={password}
          onChange={setPassword}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          minLength={8}
          required
          autoFocus
          disabled={isLoading || isUpdated}
        />

        <AuthField
          label="Confirm new password"
          name="confirm-password"
          type="password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          placeholder="Type it once more"
          autoComplete="new-password"
          minLength={8}
          required
          disabled={isLoading || isUpdated}
        />

        {error && (
          <FormAlert>
            {error.message}
            {error.expired && (
              <Link
                href="/forgot-password"
                className="mt-2 block font-medium text-lime-300 underline underline-offset-4 transition-colors hover:text-lime-200"
              >
                Request a new reset link
              </Link>
            )}
          </FormAlert>
        )}
        {isUpdated && (
          <FormAlert tone="success">
            Password updated. Taking you to your studio...
          </FormAlert>
        )}

        <AuthSubmitButton
          type="submit"
          loading={isLoading || isUpdated}
          loadingText={isUpdated ? "Redirecting..." : "Updating password..."}
          className="mt-1"
        >
          Update password
        </AuthSubmitButton>
      </form>
    </div>
  )
}
