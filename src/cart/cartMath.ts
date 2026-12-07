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

export const subtotal = (items: CartItem[]): number =>
  items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0)

export const itemCount = (items: CartItem[]): number =>
  items.reduce((n, i) => n + i.quantity, 0)

export const shippingFor = (sub: number): number =>
  sub >= FREE_SHIP_THRESHOLD || sub === 0 ? 0 : SHIPPING_FLAT

// GST preview: Σ price × quantity × rate ÷ 100. It ignores coupons (the server applies
// the discount, then the tax, at checkout), so screens label it "estimated" and it is
// never sent to the API.
export const estimatedTax = (items: CartItem[]): number =>
  items.reduce((sum, i) => sum + Number(i.price) * i.quantity * Number(i.gstRate ?? 0) / 100, 0)

export const grandTotal = (items: CartItem[]): number => {
  const sub = subtotal(items)
  return sub + shippingFor(sub) + estimatedTax(items)
}
