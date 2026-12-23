import { describe, expect, it } from 'vitest'
import type { OrderItemRead } from '../api/client'
import { isBagOfOrder } from './bagOrder'

const line = (variant: number, quantity: number): OrderItemRead => ({
  id: variant * 10 + quantity, variant, variant_sku: null, product_name: 'Jaggery', form: 'BLOCK',
  pack_size_grams: 500, lot_code: null, quantity, unit_price: '1.00', line_total: '1.00',
})

describe('isBagOfOrder', () => {
  it('recognises the bag an order was made from, also when a line was split over two lots', () => {
    const bag = [{ variantId: 1, quantity: 3 }, { variantId: 2, quantity: 1 }]
    expect(isBagOfOrder(bag, { items: [line(1, 2), line(1, 1), line(2, 1)] })).toBe(true)
  })

  it('keeps a bag that was changed since, and says no for an empty one', () => {
    const order = { items: [line(1, 2)] }
    expect(isBagOfOrder([{ variantId: 1, quantity: 3 }], order)).toBe(false)
    expect(isBagOfOrder([{ variantId: 1, quantity: 2 }, { variantId: 2, quantity: 1 }], order)).toBe(false)
    expect(isBagOfOrder([{ variantId: 2, quantity: 2 }], order)).toBe(false)
    expect(isBagOfOrder([], order)).toBe(false)
  })
})
