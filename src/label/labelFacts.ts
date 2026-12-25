import type { Product, Seller, Variant } from '../api/client'

// What the packet's label says, as rows of the product page. A fact nobody has
// recorded keeps its row and says so; nothing is worked out or guessed here.

export const NOT_GIVEN = 'Not given yet'
export const NO_LOT = 'Shown when a lot is in stock'

export interface LabelFact {
  label: string
  value: string
  isMissing: boolean
}

function fact(label: string, value: string | null | undefined, whenMissing = NOT_GIVEN): LabelFact {
  return value ? { label, value, isMissing: false } : { label, value: whenMissing, isMissing: true }
}

export function netQuantity(grams: number): string {
  return grams >= 1000 ? `${grams / 1000} kg` : `${grams} g`
}

/** The server's price per kg and the GST that comes on top; null when there is no unit price. */
export function unitPrice(product: Product, variant: Variant): string | null {
  if (!variant.unit_price_per_kg) return null
  const perKg = `₹${variant.unit_price_per_kg} per kg`
  // No rate at all (an older backend) is unknown, not zero, so nothing is said about it.
  if (product.gst_rate === undefined) return perKg
  // Number() drops the trailing zeros of the API string: "5.00" → 5, "2.50" → 2.5.
  const rate = Number(product.gst_rate)
  return `${perKg} · ${rate > 0 ? `+ ${rate}% GST` : 'no GST'}`
}

export function packFacts(product: Product, variant: Variant): LabelFact[] {
  const facts = [
    fact('Net quantity', netQuantity(variant.pack_size_grams)),
    fact('MRP (including all taxes)', variant.mrp && `₹${variant.mrp}`),
    fact('Unit price', unitPrice(product, variant)),
    fact('Best before (current lot)', variant.current_lot?.best_before, NO_LOT),
    fact('Country of origin', product.country_of_origin),
  ]
  const certificate = product.organic_certificate
  if (certificate) {
    facts.push(fact(
      'Organic certificate',
      `${certificate.certifier}, no. ${certificate.number}, valid until ${certificate.valid_until_on}`,
    ))
  }
  return facts
}

/** Facts that are the same for everything the shop sells. */
export function shopFacts(seller: Seller): LabelFact[] {
  const care = [seller.customer_care_phone, seller.customer_care_email].filter(Boolean).join(' · ')
  return [
    fact('Packed by', seller.packer_name),
    fact('Packer’s address', seller.packer_address),
    fact('Customer care', care),
    fact('FSSAI licence number', seller.fssai_licence),
  ]
}
