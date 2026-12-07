import { describe, expect, it } from 'vitest'
import { estimatedTax, grandTotal, itemCount, shippingFor, subtotal, type CartItem } from './cartMath'

const item = (over: Partial<CartItem> = {}): CartItem => ({
  variantId: 1, name: 'Jaggery', sku: null, price: '180',
  packSizeGrams: 500, formDisplay: 'Block', quantity: 1, ...over,
})

describe('cartMath', () => {
  it('subtotal sums price × quantity', () => {
    expect(subtotal([item({ price: '180', quantity: 2 }), item({ variantId: 2, price: '90', quantity: 1 })]))
      .toBe(450)
  })

  it('itemCount sums quantities', () => {
    expect(itemCount([item({ quantity: 2 }), item({ variantId: 2, quantity: 3 })])).toBe(5)
  })

  it('shipping is free at/over ₹799, flat ₹49 under it, and free for an empty bag', () => {
    expect(shippingFor(0)).toBe(0)
    expect(shippingFor(500)).toBe(49)
    expect(shippingFor(799)).toBe(0)
    expect(shippingFor(1200)).toBe(0)
  })

  it('grandTotal adds shipping to subtotal', () => {
    expect(grandTotal([item({ price: '300', quantity: 1 })])).toBe(349)   // 300 + 49
    expect(grandTotal([item({ price: '800', quantity: 1 })])).toBe(800)   // free ship
  })

  it('estimatedTax sums price × quantity × rate ÷ 100 across mixed rates', () => {
    expect(estimatedTax([
      item({ price: '180', quantity: 2, gstRate: '5' }),                  // 18
      item({ variantId: 2, price: '200', quantity: 1, gstRate: '12' }),   // 24
      item({ variantId: 3, price: '100', quantity: 1, gstRate: '0' }),    // 0
    ])).toBeCloseTo(42)
  })

  it('estimatedTax reads the API decimal-string rate ("5.00")', () => {
    expect(estimatedTax([item({ price: '180.00', quantity: 2, gstRate: '5.00' })])).toBeCloseTo(18)
  })

  it('estimatedTax counts an item with no rate as zero, and an empty bag as zero', () => {
    expect(estimatedTax([item({ price: '180', quantity: 2 })])).toBe(0)
    expect(estimatedTax([])).toBe(0)
  })

  it('grandTotal includes the estimated tax', () => {
    expect(grandTotal([item({ price: '180', quantity: 2, gstRate: '5.00' })])).toBeCloseTo(427)  // 360 + 49 + 18
    expect(grandTotal([item({ price: '800', quantity: 1, gstRate: '5' })])).toBeCloseTo(840)     // free ship + 40
  })
})
