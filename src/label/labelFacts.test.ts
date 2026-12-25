import { describe, expect, it } from 'vitest'
import type { Product, Seller, Variant } from '../api/client'
import { NO_LOT, NOT_GIVEN, netQuantity, packFacts, shopFacts, unitPrice } from './labelFacts'

const variant: Variant = {
  id: 11, sku: 'BLK-400', form: 'BLOCK', form_display: 'Block', pack_size_grams: 400,
  price: '150.00', mrp: '165.00', unit_price_per_kg: '375.00', is_sample: false,
  is_active: true, is_available: true, available_quantity: 3,
  current_lot: {
    id: 1, code: 'T-1', pressed_on: '2026-11-02', best_before: '2027-05-02', pressed_kg: '10.00',
    remaining_kg: '5.00', purity_note: '', sulphur: null, moisture_pct: null, lab: '', mill: '', farms: '',
  },
}
const product: Product = {
  id: 1, name: 'Block', jaggery_type: 'SUGARCANE', jaggery_type_display: 'Sugarcane', description: '',
  subtitle: '', use_cases: [], nutrition: {}, rating: '0.0', review_count: 0, is_published: true,
  is_available: true, variants: [variant], current_lot: null, country_of_origin: 'India',
  organic_certificate: { number: 'TEST-1', certifier: 'Test Certifier', valid_until_on: '2027-03-31' },
}
const seller: Seller = {
  packer_name: 'Test Packer', packer_address: '1 Test Road', customer_care_phone: '+910000000000',
  customer_care_email: 'care@example.com', fssai_licence: 'TEST-LICENCE',
}
const values = (facts: { label: string; value: string }[]) => (
  Object.fromEntries(facts.map((fact) => [fact.label, fact.value]))
)

describe('labelFacts', () => {
  it('states every fact of a complete product', () => {
    expect(values(packFacts(product, variant))).toEqual({
      'Net quantity': '400 g',
      'MRP (including all taxes)': '₹165.00',
      'Unit price': '₹375.00 per kg',
      'Best before (current lot)': '2027-05-02',
      'Country of origin': 'India',
      'Organic certificate': 'Test Certifier, no. TEST-1, valid until 2027-03-31',
    })
    expect(values(shopFacts(seller))).toEqual({
      'Packed by': 'Test Packer',
      'Packer’s address': '1 Test Road',
      'Customer care': '+910000000000 · care@example.com',
      'FSSAI licence number': 'TEST-LICENCE',
    })
  })

  it('keeps the row of a missing fact and says it is not given', () => {
    const bare = packFacts(
      { ...product, country_of_origin: '', organic_certificate: null },
      { ...variant, current_lot: null, unit_price_per_kg: undefined },
    )
    expect(bare.filter((fact) => fact.isMissing)).toEqual([
      { label: 'Unit price', value: NOT_GIVEN, isMissing: true },
      { label: 'Best before (current lot)', value: NO_LOT, isMissing: true },
      { label: 'Country of origin', value: NOT_GIVEN, isMissing: true },
    ])
    expect(bare.map((fact) => fact.label)).not.toContain('Organic certificate')

    const unset = shopFacts({
      packer_name: '', packer_address: '', customer_care_phone: '', customer_care_email: '', fssai_licence: '',
    })
    expect(unset.map((fact) => fact.value)).toEqual([NOT_GIVEN, NOT_GIVEN, NOT_GIVEN, NOT_GIVEN])
  })

  it('says what GST comes on top of the unit price', () => {
    expect(unitPrice({ ...product, gst_rate: '2.50' }, variant)).toBe('₹375.00 per kg · + 2.5% GST')
    expect(unitPrice({ ...product, gst_rate: '0.00' }, variant)).toBe('₹375.00 per kg · no GST')
  })

  it('writes weights from one kilogram in kilograms', () => {
    expect([999, 1000, 1400].map(netQuantity)).toEqual(['999 g', '1 kg', '1.4 kg'])
  })
})
