import { describe, expect, it } from 'vitest'
import { grandTotal, itemCount, shippingFor, subtotal, type CartItem } from './cartMath'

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
})
