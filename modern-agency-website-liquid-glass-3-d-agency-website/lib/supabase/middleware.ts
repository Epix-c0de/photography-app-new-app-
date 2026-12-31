import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { safeNextPath } from "@/lib/auth/redirect"

const GUEST_ONLY_PATHS = ["/login", "/signup", "/forgot-password"]

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { secure: process.env.NODE_ENV === "production" },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  // Keep this call directly after createServerClient so the session is refreshed.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname, search } = request.nextUrl

  // The old mock admin login now hands off to the real Supabase sign-in screen.
  if (pathname === "/admin/login") {
    const url = request.nextUrl.clone()
    url.pathname = user ? "/admin" : "/login"
    url.search = user ? "" : "?next=/admin"
    return NextResponse.redirect(url)
  }

  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/")

  if (isAdminRoute && !user) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.search = `?next=${encodeURIComponent(pathname + search)}`
    return NextResponse.redirect(url)
  }

  // Only treat the visitor as fully signed in when the PicPeak studio cookie
  // is present too; a lingering Supabase session without it must still be
  // able to reach the sign-in form so the exchange can run.
  const hasStudioSession = Boolean(request.cookies.get("admin_token")?.value)

  if (GUEST_ONLY_PATHS.includes(pathname) && user && hasStudioSession) {
    const destination = new URL(
      safeNextPath(request.nextUrl.searchParams.get("next"), "/admin/dashboard"),
      request.nextUrl.origin,
    )
    return NextResponse.redirect(destination)
  }

  return supabaseResponse
}
