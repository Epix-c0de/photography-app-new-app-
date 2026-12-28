import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isPlatform, verifyState } from "../_shared/oauth-state.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Provider-supplied text lands in this page; keep it out of the markup. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** JSON for an inline <script> — `<` must not be able to close the tag. */
function jsString(value: string): string {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
}

/** Browser flow: hand the result back to the window that opened us, then close. */
function webResult(platform: string, status: "success" | "error", message: string): Response {
  const safePlatform = escapeHtml(platform);
  const safeMessage = escapeHtml(message);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Social connection</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;background:#0b0b12;color:#e8e8ef;
       display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
  main{max-width:26rem;padding:2rem;text-align:center}
  h1{font-size:1.1rem;margin:0 0 .5rem}
  p{color:#9a9aa8;font-size:.9rem;line-height:1.5;margin:0 0 1.25rem}
  .ok{color:#34d399}.bad{color:#f87171}
  button{background:#d4af37;color:#0b0b12;border:0;border-radius:.6rem;
         padding:.7rem 1.4rem;font-weight:600;cursor:pointer}
</style></head><body><main>
<h1 class="${status === "success" ? "ok" : "bad"}">${
    status === "success" ? `${safePlatform} connected` : "Connection failed"
  }</h1>
<p>${safeMessage}</p>
<p><a href="epixvisuals://social-callback?platform=${encodeURIComponent(platform)}&status=${status}" style="color:#d4af37">Return to the app</a></p>
<button onclick="window.close()">Close this window</button>
<script>
  try {
    window.opener && window.opener.postMessage(
      { type: "social-callback", platform: ${jsString(platform)},
        status: ${jsString(status)}, message: ${jsString(message)} }, "*");
  } catch (e) {}
  setTimeout(function () { try { window.close(); } catch (e) {} }, 1200);
</script>
</main></body></html>`;

  return new Response(html, {
    status: status === "success" ? 200 : 400,
    headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders },
  });
}

/** Mobile flow: deep link back into the app. */
function appResult(platform: string, status: "success" | "error", message: string): Response {
  const params = new URLSearchParams({ platform, status, message });
  return new Response(null, {
    status: 302,
    headers: { Location: `epixvisuals://social-callback?${params.toString()}` },
  });
}

serve(async (req) => {
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const rawState = url.searchParams.get("state");
    const providerError = url.searchParams.get("error");

    // Verify first: a forged state must not reach the token exchange or the
    // database, otherwise anyone can attach tokens to any photographer.
    let state;
    try {
      state = await verifyState(rawState);
    } catch (err: any) {
      // The client type lives inside the state we just rejected, so we cannot
      // trust it either. The HTML result carries a manual app-return link for
      // mobile callers and closes itself for browser callers.
      console.warn("social-callback rejected state:", err?.message);
      return webResult("social", "error", err?.message || "Invalid state");
    }

    const { sub: photographerId, platform, client } = state;
    const fail = (message: string) =>
      client === "web" ? webResult(platform, "error", message) : appResult(platform, "error", message);
    const succeed = (message: string) =>
      client === "web" ? webResult(platform, "success", message) : appResult(platform, "success", message);

    if (providerError) {
      return fail(`The provider returned "${providerError}". Nothing was saved.`);
    }
    if (!code) return fail("Missing authorisation code.");
    if (!isPlatform(platform)) return fail("Unsupported platform.");
    if (!UUID_RE.test(photographerId)) return fail("Invalid photographer reference.");

    // Read OAuth credentials from platform_settings.
    const { data: settings, error: settingsError } = await supabase
      .from("platform_settings")
      .select("key, value")
      .in("key", [
        "facebook_app_id",
        "facebook_app_secret",
        "tiktok_client_key",
        "tiktok_client_secret",
      ]);
    if (settingsError) {
      console.error("social-callback settings read failed:", settingsError.message);
      return fail("Unable to read social OAuth settings.");
    }

    const config: Record<string, string> = {};
    (settings || []).forEach((row) => {
      if (row.key) config[row.key] = row.value || "";
    });

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const callbackBase = `${supabaseUrl}/functions/v1/social-callback`;

    let accessToken = "";
    let profileId = "";
    let profileName = "";
    let profileUrl = "";

    if (platform === "instagram" || platform === "facebook") {
      if (!config.facebook_app_id || !config.facebook_app_secret) {
        return fail("Facebook credentials not configured.");
      }

      const tokenResponse = await fetch(
        `https://graph.facebook.com/v17.0/oauth/access_token?client_id=${config.facebook_app_id}` +
          `&redirect_uri=${encodeURIComponent(callbackBase)}` +
          `&client_secret=${config.facebook_app_secret}&code=${encodeURIComponent(code)}`,
      );
      const tokenData = await tokenResponse.json();
      if (tokenData.error) return fail(tokenData.error.message || "Token exchange failed.");
      accessToken = tokenData.access_token;
      if (!accessToken) return fail("Provider returned no access token.");

      if (platform === "instagram") {
        const pagesResponse = await fetch(
          `https://graph.facebook.com/v17.0/me/accounts?fields=id,name,instagram_business_account&access_token=${accessToken}`,
        );
        const pagesData = await pagesResponse.json();
        if (pagesData.error) return fail(pagesData.error.message || "Could not list pages.");

        const page = (pagesData.data || []).find((p: { instagram_business_account?: unknown }) =>
          p.instagram_business_account
        );
        if (!page) return fail("No Instagram business account is linked to this Facebook page.");

        profileId = page.instagram_business_account.id;
        profileName = page.name;

        const igResponse = await fetch(
          `https://graph.facebook.com/v17.0/${profileId}?fields=username,name&access_token=${accessToken}`,
        );
        const igData = await igResponse.json();
        if (igData.username) {
          profileName = igData.username;
          profileUrl = `https://instagram.com/${igData.username}`;
        } else {
          profileUrl = `https://instagram.com/${page.name}`;
        }
      } else {
        const pagesResponse = await fetch(
          `https://graph.facebook.com/v17.0/me/accounts?fields=id,name&access_token=${accessToken}`,
        );
        const pagesData = await pagesResponse.json();
        if (pagesData.error) return fail(pagesData.error.message || "Could not list pages.");
        if (!pagesData.data?.length) return fail("No Facebook page is available on this account.");

        profileId = pagesData.data[0].id;
        profileName = pagesData.data[0].name;
        profileUrl = `https://facebook.com/${profileId}`;
        // Page tokens need the app secret appended to survive renews.
        accessToken = `${accessToken}|${config.facebook_app_secret}`;
      }
    } else {
      if (!config.tiktok_client_key || !config.tiktok_client_secret) {
        return fail("TikTok credentials not configured.");
      }

      const tokenResponse = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_key: config.tiktok_client_key,
          client_secret: config.tiktok_client_secret,
          code,
          grant_type: "authorization_code",
          redirect_uri: callbackBase,
        }),
      });
      const tokenData = await tokenResponse.json();
      if (tokenData.error) return fail(tokenData.error.description || "Token exchange failed.");
      accessToken = tokenData.data?.access_token || "";
      if (!accessToken) return fail("Provider returned no access token.");

      const userResponse = await fetch(
        "https://open.tiktokapis.com/v2/user/info/?fields=display_name,username",
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      const userData = await userResponse.json();
      profileId = userData.data?.user?.open_id || "";
      profileName = userData.data?.user?.username || "";
      profileUrl = `https://tiktok.com/@${userData.data?.user?.username || ""}`;
    }

    if (!accessToken) return fail("Provider returned no access token.");

    // photographer_id is the verified `sub` from the signed state.
    const { data: existing, error: lookupError } = await supabase
      .from("social_connections")
      .select("id")
      .eq("photographer_id", photographerId)
      .eq("platform", platform)
      .limit(1);

    if (lookupError) {
      console.error("social-callback lookup failed:", lookupError.message);
      return fail("Could not read your connections.");
    }

    const nowIso = new Date().toISOString();
    const row = {
      access_token: accessToken,
      profile_id: profileId || null,
      profile_name: profileName || null,
      profile_url: profileUrl || null,
      is_active: true,
      updated_at: nowIso,
    };

    const { error: writeError } = existing?.length
      ? await supabase.from("social_connections").update(row).eq("id", existing[0].id)
      : await supabase.from("social_connections").insert({
          photographer_id: photographerId,
          platform,
          ...row,
        });

    if (writeError) {
      console.error("social-callback write failed:", writeError.message);
      return fail("Could not save this connection.");
    }

    return succeed(`Connected as ${profileName || profileId || platform}.`);
  } catch (error: any) {
    console.error("social-callback error:", error);
    return json({ error: error?.message || "Callback failed" }, 500);
  }
});
