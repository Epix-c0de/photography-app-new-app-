import { safeNextPath } from "./redirect"

export type ExchangeResult =
  | { ok: true }
  | { ok: false; message: string; mfaRequired?: boolean }

/**
 * Where to send a photographer after auth. `/admin` is the PicPeak studio
 * dashboard entry; its default landing screen is `/admin/dashboard`.
 */
export function dashboardPath(next?: string | null): string {
  const target = safeNextPath(next, "/admin")
  return target === "/admin" || target === "/admin/" ? "/admin/dashboard" : target
}

/**
 * Hand the Supabase access token to PicPeak's login-exchange bridge
 * (`POST /api/ext/login-exchange`). On success PicPeak sets its `admin_token`
 * session cookie on this origin, so the browser can enter `/admin/*` without
 * a second sign-in.
 */
export async function exchangeSupabaseSession(
  accessToken: string,
  rememberMe = false,
): Promise<ExchangeResult> {
  try {
    const response = await fetch("/api/ext/login-exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ access_token: accessToken, remember_me: rememberMe }),
    })

    const body = (await response.json().catch(() => null)) as
      | { success?: boolean; error?: string; mfaRequired?: boolean }
      | null

    if (response.ok && body?.success) {
      return { ok: true }
    }

    if (body?.mfaRequired) {
      return {
        ok: false,
        mfaRequired: true,
        message:
          "This account has two-factor authentication enabled. Finish signing in on the studio sign-in page.",
      }
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        message:
          typeof body?.error === "string" && body.error
            ? body.error
            : "This account doesn't have photographer access.",
      }
    }

    return {
      ok: false,
      message: "We couldn't open your studio dashboard. Please try again.",
    }
  } catch {
    return {
      ok: false,
      message: "We couldn't reach the studio server. Check your connection and try again.",
    }
  }
}
