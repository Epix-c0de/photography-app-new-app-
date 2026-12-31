import type { Metadata } from "next"
import Link from "next/link"
import { Link2Off } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"

export const metadata: Metadata = {
  title: "Link didn't work | Epix Visuals",
  description: "The link you opened is invalid or has expired.",
}

export default function AuthErrorPage() {
  return (
    <AuthShell>
      <div>
        <div className="grid h-11 w-11 place-items-center rounded-xl border border-red-400/25 bg-red-500/10 text-red-200">
          <Link2Off className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-balance text-[1.7rem] font-semibold leading-[1.15] tracking-tight sm:text-[2rem]">
          That link didn&apos;t work
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-white/55">
          It may have expired or already been used. Request a fresh link and we&apos;ll
          get you back in.
        </p>
        <div className="mt-7 flex flex-col gap-3">
          <Link
            href="/forgot-password"
            className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-lime-400 px-5 text-[15px] font-semibold text-black transition-all hover:bg-lime-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            Request a new link
          </Link>
          <Link
            href="/login"
            className="inline-flex h-12 w-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] px-5 text-[15px] font-medium text-white transition-colors hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300/60"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </AuthShell>
  )
}
