import type { Metadata } from "next"
import { AuthShell } from "@/components/auth/auth-shell"
import { LoginForm } from "@/components/auth/login-form"
import { safeNextPath } from "@/lib/auth/redirect"

export const metadata: Metadata = {
  title: "Sign in | Epix Visuals",
  description: "Sign in to your Epix Visuals studio to manage galleries, proofing and client deliveries.",
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string }
}) {
  const next = safeNextPath(searchParams.next, "/admin")

  return (
    <AuthShell>
      <LoginForm next={next} />
    </AuthShell>
  )
}
