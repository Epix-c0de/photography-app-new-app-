const DEFAULT_NEXT = "/admin/dashboard"

/**
 * Only same-origin, relative paths are allowed as post-auth destinations.
 * Anything protocol-relative ("//evil.com") or backslash-tricked falls back.
 */
export function safeNextPath(value: string | null | undefined, fallback = DEFAULT_NEXT): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback
  }
  return value
}

/**
 * Browser-only: build the email link target. Routes through the v0 redirect
 * proxy when present so auth callbacks reach the VM preview, and lands on the
 * app's /auth/callback route which exchanges the code for a session.
 */
export function authCallbackUrl(next: string): string {
  const base =
    process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ||
    `${window.location.origin}/auth/callback`
  const url = new URL(base)
  url.searchParams.set("next", safeNextPath(next))
  return url.toString()
}
