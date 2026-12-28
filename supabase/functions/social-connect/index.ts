import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isPlatform, signState } from "../_shared/oauth-state.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // The photographer is taken from the bearer token, never from the body —
    // that is what stops one account authorising a connection for another.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);

    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace(/^Bearer\s+/i, ""),
    );
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    let body: { platform?: unknown; client?: unknown } = {};
    try {
      body = await req.json();
    } catch {
      /* an empty body is fine; platform validation below reports it */
    }

    if (!isPlatform(body.platform)) return json({ error: "Unsupported platform" }, 400);

    const platform = body.platform;
    const client = body.client === "web" ? "web" : "app";

    // OAuth credentials are operator-managed rows, not build-time config.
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
      console.error("social-connect settings read failed:", settingsError.message);
      return json({ error: "Unable to read social OAuth settings" }, 500);
    }

    const config: Record<string, string> = {};
    (settings || []).forEach((row) => {
      if (row.key) config[row.key] = row.value || "";
    });

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const callbackBase = `${supabaseUrl}/functions/v1/social-callback`;
    const state = await signState({ sub: user.id, platform, client });

    let authUrl = "";

    if (platform === "instagram" || platform === "facebook") {
      if (!config.facebook_app_id) {
        return json({
          error: "Facebook App ID not configured. Ask admin to set up Social OAuth in settings.",
        }, 400);
      }
      const scopes = platform === "instagram"
        ? "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement"
        : "pages_manage_posts,pages_show_list,pages_read_engagement";
      authUrl =
        `https://www.facebook.com/v17.0/dialog/oauth?client_id=${config.facebook_app_id}` +
        `&redirect_uri=${encodeURIComponent(callbackBase)}&scope=${scopes}` +
        `&state=${encodeURIComponent(state)}&response_type=code`;
    } else {
      if (!config.tiktok_client_key) {
        return json({
          error: "TikTok Client Key not configured. Ask admin to set up Social OAuth in settings.",
        }, 400);
      }
      authUrl =
        `https://www.tiktok.com/v2/auth/authorize/?client_key=${config.tiktok_client_key}` +
        `&redirect_uri=${encodeURIComponent(callbackBase)}&scope=${encodeURIComponent("user.info.basic,video.publish")}` +
        `&state=${encodeURIComponent(state)}`;
    }

    return json({ url: authUrl });
  } catch (error: any) {
    console.error("social-connect error:", error);
    return json({ error: error?.message || "Failed to generate auth URL" }, 500);
  }
});
