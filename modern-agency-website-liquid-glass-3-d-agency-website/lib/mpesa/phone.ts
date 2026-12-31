export function normalizeKenyanPhone(input: string): string | null {
  if (typeof input !== "string") return null

  let digits = input.replace(/\D/g, "")
  if (digits.startsWith("254")) digits = digits.slice(3)
  else if (digits.startsWith("0")) digits = digits.slice(1)

  if (!/^[17]\d{8}$/.test(digits)) return null
  return `254${digits}`
}

export function formatKenyanPhone(msisdn: string): string {
  const local = msisdn.startsWith("254") ? `0${msisdn.slice(3)}` : msisdn
  if (local.length !== 10) return msisdn
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`
}
