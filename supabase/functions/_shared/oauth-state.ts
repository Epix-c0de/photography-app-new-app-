/**
 * Shared OAuth state signing for the social connect flow.
 *
 * `social-callback` runs in a browser-redirect context with no JWT, so the
 * only thing binding a callback to the photographer who started it is the
 * `state` parameter. The original implementation was `btoa(user_id)` — anyone
 * who could reach the callback could mint a state naming any photographer and
 * write tokens into that account's `social_connections` row.
 *
 * The state is now an HMAC-SHA256 over the payload, keyed with the project's
 * service-role key (or an explicit SOCIAL_STATE_SECRET when set). The key
 * never leaves the server, so a forged state fails verification.
 *
 * The Node backend (`epix/routes/social.js`) signs with the same algorithm
 * over the same base64url body — the two implementations must stay byte
 * compatible.
 */

export const PLATFORMS = ["instagram", "facebook", "tiktok"] as const;
export type Platform = (typeof PLATFORMS)[number];

/** OAuth round trips are short-lived; 10 minutes covers a slow consent screen. */
export const STATE_TTL_SECONDS = 600;
/** Tolerance for clock skew between the signer and the verifier. */
const CLOCK_SKEW_SECONDS = 60;

const encoder = new TextEncoder();

export type OAuthState = {
  /** Supabase auth user id of the photographer who started the flow. */
  sub: string;
  platform: Platform;
  /** "app" deep-links back into the mobile client, "web" returns an HTML page. */
  client: "app" | "web";
  iat: number;
  exp: number;
};

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function stateKey(): Promise<CryptoKey> {
  const secret = Deno.env.get("SOCIAL_STATE_SECRET") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!secret) throw new Error("State signing secret is not configured");
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

async function mac(body: string): Promise<Uint8Array> {
  const signature = await crypto.subtle.sign("HMAC", await stateKey(), encoder.encode(body));
  return new Uint8Array(signature);
}

/** Length-independent comparison so a probe cannot walk the signature byte by byte. */
function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function isPlatform(value: unknown): value is Platform {
  return typeof value === "string" && (PLATFORMS as readonly string[]).includes(value);
}

/** Builds `payload.signature` for the authorize URL's `state` parameter. */
export async function signState(
  payload: Pick<OAuthState, "sub" | "platform" | "client">,
): Promise<string> {
  const iat = Math.floor(Date.now() / 1000);
  const state: OAuthState = { ...payload, iat, exp: iat + STATE_TTL_SECONDS };
  const body = toBase64Url(encoder.encode(JSON.stringify(state)));
  return `${body}.${toBase64Url(await mac(body))}`;
}

/**
 * Verifies a state string, throwing a message safe to show the operator.
 * Rejects unsigned/forged states, wrong platforms and expired round trips.
 */
export async function verifyState(state: string | null): Promise<OAuthState> {
  if (!state) throw new Error("Missing state parameter");

  const parts = state.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new Error("Malformed state parameter");

  const expected = await mac(parts[0]);
  let actual: Uint8Array;
  try {
    actual = fromBase64Url(parts[1]);
  } catch {
    throw new Error("Malformed state signature");
  }
  if (!constantTimeEqual(expected, actual)) throw new Error("State signature does not verify");

  let parsed: OAuthState;
  try {
    parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
  } catch {
    throw new Error("Malformed state payload");
  }

  if (!parsed || typeof parsed.sub !== "string" || !isPlatform(parsed.platform)) {
    throw new Error("State payload is incomplete");
  }
  if (typeof parsed.exp !== "number" || typeof parsed.iat !== "number") {
    throw new Error("State payload is incomplete");
  }

  const now = Math.floor(Date.now() / 1000);
  if (now > parsed.exp) throw new Error("This sign-in link has expired, try again");
  if (parsed.iat - now > CLOCK_SKEW_SECONDS) throw new Error("State was issued in the future");

  return parsed;
}
