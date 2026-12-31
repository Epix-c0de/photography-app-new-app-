import type { Metadata } from "next"
import Link from "next/link"
import { Link2Off } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = {
  title: "Choose a new password | Epix Visuals",
  description: "Set a new password for your Epix Visuals studio account.",
}

export default async function ResetPasswordPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return (
      <AuthShell>
        <div>
          <div className="grid h-11 w-11 place-items-center rounded-xl border border-red-400/25 bg-red-500/10 text-red-200">
            <Link2Off className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-balance text-[1.7rem] font-semibold leading-[1.15] tracking-tight sm:text-[2rem]">
            This link has expired
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-white/55">
            Reset links only work once and expire after an hour. Request a fresh one to
            choose a new password.
          </p>
          <Link
            href="/forgot-password"
            className="mt-7 inline-flex h-12 w-full items-center justify-center rounded-xl bg-lime-400 px-5 text-[15px] font-semibold text-black transition-all hover:bg-lime-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            Request a new link
          </Link>
          <p className="mt-6 text-center text-sm text-white/55">
            <Link href="/login" className="transition-colors hover:text-white">
              Back to sign in
            </Link>
          </p>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      <ResetPasswordForm />
    </AuthShell>
  )
}
