/** The server's own words for a number it refuses. */
export const PHONE_MESSAGE = 'Enter a 10-digit Indian mobile number.'

/** The ten digits after +91, however the number was typed or pasted. */
export function nationalDigits(typed: string): string {
  const digits = typed.replace(/\D/g, '').replace(/^0+/, '')
  return (digits.length === 12 ? digits.replace(/^91/, '') : digits).slice(0, 10)
}

export function isIndianMobile(digits: string): boolean {
  return /^[6-9]\d{9}$/.test(digits)
}
