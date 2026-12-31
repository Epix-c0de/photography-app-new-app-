import "server-only"

export type MpesaConfig = {
  env: "sandbox" | "production"
  baseUrl: string
  consumerKey: string
  consumerSecret: string
  shortcode: string
  passkey: string
  callbackUrl: string
  transactionType: "CustomerPayBillOnline" | "CustomerBuyGoodsOnline"
}

type ConfigResult =
  | { ok: true; config: MpesaConfig }
  | { ok: false; missing: string[] }

const REQUIRED_ENV = [
  "MPESA_CONSUMER_KEY",
  "MPESA_CONSUMER_SECRET",
  "MPESA_SHORTCODE",
  "MPESA_PASSKEY",
  "MPESA_CALLBACK_URL",
] as const

export function isMpesaConfigured(): boolean {
  return getMpesaConfig().ok
}

export function getMpesaConfig(): ConfigResult {
  const missing = REQUIRED_ENV.filter((name) => !process.env[name]?.trim())
  if (missing.length > 0) return { ok: false, missing: [...missing] }

  const env = process.env.MPESA_ENV?.trim().toLowerCase() === "production" ? "production" : "sandbox"
  const transactionType =
    process.env.MPESA_TRANSACTION_TYPE?.trim() === "CustomerBuyGoodsOnline"
      ? "CustomerBuyGoodsOnline"
      : "CustomerPayBillOnline"

  return {
    ok: true,
    config: {
      env,
      baseUrl:
        env === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke",
      consumerKey: process.env.MPESA_CONSUMER_KEY!.trim(),
      consumerSecret: process.env.MPESA_CONSUMER_SECRET!.trim(),
      shortcode: process.env.MPESA_SHORTCODE!.trim(),
      passkey: process.env.MPESA_PASSKEY!.trim(),
      callbackUrl: process.env.MPESA_CALLBACK_URL!.trim(),
      transactionType,
    },
  }
}

let cachedToken: { key: string; token: string; expiresAt: number } | null = null

async function getAccessToken(config: MpesaConfig): Promise<string> {
  const cacheKey = `${config.env}:${config.consumerKey}`
  if (cachedToken && cachedToken.key === cacheKey && cachedToken.expiresAt > Date.now()) {
    return cachedToken.token
  }

  const credentials = Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString("base64")
  const response = await fetch(`${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${credentials}` },
    cache: "no-store",
  })

  if (!response.ok) {
    throw new Error(`M-Pesa authentication failed (${response.status})`)
  }

  const data = (await response.json()) as { access_token?: string; expires_in?: string | number }
  if (!data.access_token) throw new Error("M-Pesa authentication returned no token")

  const ttlSeconds = Number(data.expires_in) || 3599
  cachedToken = {
    key: cacheKey,
    token: data.access_token,
    expiresAt: Date.now() + Math.max(60, ttlSeconds - 60) * 1000,
  }
  return data.access_token
}

function eatTimestamp(date = new Date()): string {
  // Daraja expects the timestamp in East Africa Time (UTC+3).
  const eat = new Date(date.getTime() + 3 * 60 * 60 * 1000)
  const pad = (value: number) => String(value).padStart(2, "0")
  return (
    `${eat.getUTCFullYear()}${pad(eat.getUTCMonth() + 1)}${pad(eat.getUTCDate())}` +
    `${pad(eat.getUTCHours())}${pad(eat.getUTCMinutes())}${pad(eat.getUTCSeconds())}`
  )
}

function stkPassword(config: MpesaConfig, timestamp: string): string {
  return Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString("base64")
}

export type StkPushInput = {
  phone: string
  amount: number
  accountReference: string
  description: string
}

export type StkPushResult =
  | { ok: true; merchantRequestId: string; checkoutRequestId: string; customerMessage: string }
  | { ok: false; error: string }

export async function initiateStkPush(config: MpesaConfig, input: StkPushInput): Promise<StkPushResult> {
  const token = await getAccessToken(config)
  const timestamp = eatTimestamp()

  const response = await fetch(`${config.baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: config.shortcode,
      Password: stkPassword(config, timestamp),
      Timestamp: timestamp,
      TransactionType: config.transactionType,
      Amount: input.amount,
      PartyA: input.phone,
      PartyB: config.shortcode,
      PhoneNumber: input.phone,
      CallBackURL: config.callbackUrl,
      AccountReference: input.accountReference.slice(0, 12),
      TransactionDesc: input.description.slice(0, 13),
    }),
    cache: "no-store",
  })

  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null

  if (!response.ok || !data || data.ResponseCode !== "0" || typeof data.CheckoutRequestID !== "string") {
    const detail =
      (data && (data.errorMessage as string | undefined)) ||
      (data && (data.ResponseDescription as string | undefined)) ||
      (data && (data.CustomerMessage as string | undefined)) ||
      `M-Pesa rejected the request (${response.status})`
    return { ok: false, error: detail }
  }

  return {
    ok: true,
    merchantRequestId: String(data.MerchantRequestID ?? ""),
    checkoutRequestId: data.CheckoutRequestID,
    customerMessage: String(data.CustomerMessage ?? "Enter your M-Pesa PIN to complete payment."),
  }
}

export type StkQueryState = "paid" | "processing" | "cancelled" | "failed"

export type StkQueryResult = {
  state: StkQueryState
  resultCode?: number
  message: string
}

const FAILURE_MESSAGES: Record<number, string> = {
  1: "Not enough M-Pesa balance on that number.",
  17: "M-Pesa is busy right now. Please try again in a moment.",
  1001: "The payment was not completed. Please try again.",
  1019: "The payment request expired before it was approved.",
  1032: "The request was cancelled on your phone.",
  2001: "The M-Pesa PIN entered was incorrect.",
}

export async function queryStkPush(config: MpesaConfig, checkoutRequestId: string): Promise<StkQueryResult> {
  const token = await getAccessToken(config)
  const timestamp = eatTimestamp()

  const response = await fetch(`${config.baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: config.shortcode,
      Password: stkPassword(config, timestamp),
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
    cache: "no-store",
  })

  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null
  if (!data) return { state: "processing", message: "Waiting for M-Pesa confirmation." }

  const errorCode = String(data.errorCode ?? "")
  if (errorCode === "500.001.1001" || /being processed/i.test(String(data.errorMessage ?? ""))) {
    return { state: "processing", message: "Waiting for you to enter your M-Pesa PIN." }
  }

  if (data.ResultCode === undefined || data.ResultCode === null) {
    if (response.status === 404) {
      return { state: "processing", message: "Waiting for M-Pesa confirmation." }
    }
    const message = (data.errorMessage as string | undefined) || "M-Pesa could not confirm this payment yet."
    return { state: "failed", message }
  }

  const resultCode = Number(data.ResultCode)
  if (resultCode === 0) {
    return { state: "paid", resultCode, message: "Payment confirmed." }
  }
  if (resultCode === 1032) {
    return { state: "cancelled", resultCode, message: FAILURE_MESSAGES[1032] }
  }
  return {
    state: "failed",
    resultCode,
    message: FAILURE_MESSAGES[resultCode] || (data.ResultDesc as string | undefined) || "The payment was not completed.",
  }
}
