import type { Metadata } from "next"
import { AuthShell } from "@/components/auth/auth-shell"
import { SignupForm } from "@/components/auth/signup-form"
import { safeNextPath } from "@/lib/auth/redirect"

export const metadata: Metadata = {
  title: "Create your account | Epix Visuals",
  description: "Create a Epix Visuals studio account to deliver private client galleries, proofing and downloads.",
}

export default function SignupPage({
  searchParams,
}: {
  searchParams: { next?: string }
}) {
  const next = safeNextPath(searchParams.next, "/admin")

  return (
    <AuthShell>
      <SignupForm next={next} />
    </AuthShell>
  )
}
