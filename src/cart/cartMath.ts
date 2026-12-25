// Pure cart math — no React, so it's trivial to unit-test. The bag and checkout both
// derive their money from these. Prices are strings from the API (Decimal), so we
// Number() them here in one place.

export interface CartItem {
  variantId: number
  name: string
  sku: string | null
  price: string
  packSizeGrams: number
  formDisplay: string
  lotCode?: string
  availableQuantity?: number
  // The product's GST percentage when the item was added ("5.00"). Bags saved
  // before GST existed have none, which counts as 0 in the estimate.
  gstRate?: string
  quantity: number
}

// Free shipping over ₹799, else a flat ₹49 — mirrors orders.models (the backend is still
// the source of truth; this just previews the number in the bag).
export const FREE_SHIP_THRESHOLD = 799
export const SHIPPING_FLAT = 49
// Mirrors payments.models: the server adds it to the payment of a cash order.
const COD_HANDLING_FEE = 25

export const subtotal = (items: CartItem[]): number =>
  items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0)

export const itemCount = (items: CartItem[]): number =>
  items.reduce((n, i) => n + i.quantity, 0)

export const shippingFor = (sub: number): number =>
  sub >= FREE_SHIP_THRESHOLD || sub === 0 ? 0 : SHIPPING_FLAT

export const codFeeFor = (paymentMethod: string): number =>
  paymentMethod === 'COD' ? COD_HANDLING_FEE : 0

// GST preview: Σ price × quantity × rate ÷ 100. It ignores coupons (the server applies
// the discount, then the tax, at checkout), so screens label it "estimated" and it is
// never sent to the API.
// Each line is worked out in whole paise and rounded half-up before summing, the way the
// server rounds each order line — floats alone would turn 2.175 into 2.17.
export const estimatedTax = (items: CartItem[]): number =>
  items.reduce((paise, i) => paise + lineTaxPaise(i), 0) / 100

const lineTaxPaise = (item: CartItem): number => {
  const pricePaise = Math.round(Number(item.price) * 100)
  const rateHundredths = Math.round(usableRate(item.gstRate) * 100)
  return Math.floor((pricePaise * item.quantity * rateHundredths + 5000) / 10000)
}

// The rate comes out of browser storage, so it may be missing or damaged. Anything
// that is not a finite, non-negative number counts as 0 rather than poisoning the total.
const usableRate = (rate: string | undefined): number => {
  const value = Number(rate ?? 0)
  return Number.isFinite(value) && value >= 0 ? value : 0
}

// Preview amounts for display, without the ₹ sign: rounded to the paisa; whole rupees
// print bare ("427"), anything else with exactly two decimals ("243.25"). With GST the
// preview is often fractional, and hiding the paise would not match what is charged.
export const formatRupees = (amount: number): string => {
  const rounded = Math.round(amount * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
}

export const grandTotal = (items: CartItem[]): number => {
  const sub = subtotal(items)
  return sub + shippingFor(sub) + estimatedTax(items)
}
