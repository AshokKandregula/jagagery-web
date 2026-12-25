import { describe, expect, it } from 'vitest'
import { codFeeFor, estimatedTax, formatRupees, grandTotal, itemCount, shippingFor, subtotal, type CartItem } from './cartMath'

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

  it('only cash on delivery has a handling fee', () => {
    expect(codFeeFor('COD')).toBe(25)
    for (const method of ['UPI', 'CARD', 'NETBANKING']) expect(codFeeFor(method)).toBe(0)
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

  it('estimatedTax treats a non-numeric, non-finite or negative rate as zero', () => {
    expect(estimatedTax([item({ gstRate: 'abc' })])).toBe(0)
    expect(estimatedTax([item({ gstRate: '-5' })])).toBe(0)
    expect(estimatedTax([item({ gstRate: 'NaN' })])).toBe(0)
    expect(estimatedTax([item({ gstRate: 'Infinity' })])).toBe(0)
    // A bad rate on one line does not spoil the others.
    expect(estimatedTax([item({ gstRate: 'abc' }), item({ variantId: 2, price: '200', gstRate: '5' })])).toBeCloseTo(10)
  })

  it('estimatedTax rounds each line half-up to the paisa, like the server', () => {
    expect(estimatedTax([item({ price: '14.50', quantity: 3, gstRate: '5.00' })])).toBe(2.18)   // 2.175
    expect(estimatedTax([item({ price: '10.10', quantity: 1, gstRate: '5.00' })])).toBe(0.51)   // 0.505
    expect(estimatedTax([item({ price: '0.50', quantity: 1, gstRate: '5.00' })])).toBe(0.03)    // 0.025
  })

  it('estimatedTax sums the per-line rounded values, not the rounded sum', () => {
    // 0.505 + 0.505 = 1.01 unrounded, but each line rounds up to 0.51 first.
    expect(estimatedTax([
      item({ price: '10.10', quantity: 1, gstRate: '5.00' }),
      item({ variantId: 2, price: '10.10', quantity: 1, gstRate: '5.00' }),
    ])).toBe(1.02)
    expect(estimatedTax([
      item({ price: '14.50', quantity: 3, gstRate: '5.00' }),               // 2.18
      item({ variantId: 2, price: '180.00', quantity: 2, gstRate: '12' }),  // 43.20
    ])).toBe(45.38)
  })

  it('formatRupees prints whole rupees without decimals and paise with exactly two', () => {
    expect(formatRupees(427)).toBe('427')
    expect(formatRupees(0)).toBe('0')
    expect(formatRupees(243.25)).toBe('243.25')
    expect(formatRupees(9.5)).toBe('9.50')
  })

  it('formatRupees rounds to the paisa', () => {
    expect(formatRupees(0.005)).toBe('0.01')
    expect(formatRupees(243.254)).toBe('243.25')
    expect(formatRupees(9.999)).toBe('10')            // rounds up to a whole rupee
    expect(formatRupees(360 + 49 + 18.000000001)).toBe('427')
  })

  it('grandTotal includes the estimated tax', () => {
    expect(grandTotal([item({ price: '180', quantity: 2, gstRate: '5.00' })])).toBeCloseTo(427)  // 360 + 49 + 18
    expect(grandTotal([item({ price: '800', quantity: 1, gstRate: '5' })])).toBeCloseTo(840)     // free ship + 40
  })
})
