/** The server's own words for a number it refuses. */
export const PHONE_MESSAGE = 'Enter a 10-digit Indian mobile number.'

const INDIAN_MOBILE = /^(?:\+91|91|0)?([6-9][0-9]{9})$/

/** `+91` and ten digits, however the number was typed; null when it is no Indian mobile number. */
export function indianMobile(typed: string): string | null {
  const digits = INDIAN_MOBILE.exec(typed.replace(/[\s-]/g, ''))?.[1]
  return digits ? `+91${digits}` : null
}
