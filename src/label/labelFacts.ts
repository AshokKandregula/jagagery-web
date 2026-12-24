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

/** Facts of the product and the chosen pack. */
export function packFacts(product: Product, variant: Variant): LabelFact[] {
  const facts = [
    fact('Net quantity', netQuantity(variant.pack_size_grams)),
    fact('MRP (including all taxes)', variant.mrp && `₹${variant.mrp}`),
    fact('Unit price', variant.unit_price_per_kg && `₹${variant.unit_price_per_kg} per kg`),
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
