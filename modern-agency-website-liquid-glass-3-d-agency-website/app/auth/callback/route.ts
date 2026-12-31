import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { safeNextPath } from "@/lib/auth/redirect"

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get("code")
  const next = safeNextPath(searchParams.get("next"), "/admin")

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      // Dashboard-bound users still need the PicPeak session cookie minted
      // from their Supabase session. /auth/complete does that from the browser
      // (same-origin fetch to /api/ext/login-exchange) and then enters /admin.
      const isDashboardBound = next === "/admin" || next.startsWith("/admin/")
      const destination = isDashboardBound
        ? `/auth/complete?next=${encodeURIComponent(next)}`
        : next
      return NextResponse.redirect(`${origin}${destination}`)
    }
  }

  return NextResponse.redirect(`${origin}/auth/error`)
}
