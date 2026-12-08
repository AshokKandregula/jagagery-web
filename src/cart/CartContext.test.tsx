import { act, renderHook } from '@testing-library/react'
import { type ReactNode } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { CartProvider, useCart } from './CartContext'

const wrapper = ({ children }: { children: ReactNode }) => <CartProvider>{children}</CartProvider>

const lead = {
  variantId: 1, name: 'Jaggery', sku: 'AJ-1', price: '180',
  packSizeGrams: 500, formDisplay: 'Block',
}

describe('CartProvider', () => {
  beforeEach(() => localStorage.clear())

  it('adds an item and merges quantity when added again', () => {
    const { result } = renderHook(() => useCart(), { wrapper })

    act(() => result.current.add(lead))
    expect(result.current.count).toBe(1)

    act(() => result.current.add(lead, 2))
    expect(result.current.count).toBe(3)          // merged, not a second line
    expect(result.current.items).toHaveLength(1)
    expect(result.current.subtotalValue).toBe(540)
  })

  it('setQuantity to 0 removes the line', () => {
    const { result } = renderHook(() => useCart(), { wrapper })
    act(() => result.current.add(lead))
    act(() => result.current.setQuantity(1, 0))
    expect(result.current.items).toHaveLength(0)
  })

  it('caps quantity at the API-reported available amount', () => {
    const { result } = renderHook(() => useCart(), { wrapper })
    const limited = { ...lead, variantId: 2, availableQuantity: 2 }

    act(() => result.current.add(limited, 5))
    expect(result.current.items[0].quantity).toBe(2)

    act(() => result.current.setQuantity(2, 9))
    expect(result.current.items[0].quantity).toBe(2)
  })

  it('refreshes price, lot, and availability when an existing variant is re-added', () => {
    const { result } = renderHook(() => useCart(), { wrapper })
    act(() => result.current.add({
      ...lead, price: '180', lotCode: 'LOT-OLD', availableQuantity: 8,
    }, 4))

    act(() => result.current.add({
      ...lead, price: '190', lotCode: 'LOT-NEW', availableQuantity: 3,
    }))

    expect(result.current.items[0]).toMatchObject({
      price: '190', lotCode: 'LOT-NEW', availableQuantity: 3, quantity: 3,
    })
  })

  it('keeps the product GST rate on the bag item, and refreshes it on re-add', () => {
    const { result } = renderHook(() => useCart(), { wrapper })

    act(() => result.current.add({ ...lead, gstRate: '5.00' }))
    expect(result.current.items[0].gstRate).toBe('5.00')
    expect(localStorage.getItem('jaggery_cart')).toContain('"gstRate":"5.00"')

    act(() => result.current.add({ ...lead, gstRate: '12.00' }))
    expect(result.current.items[0].gstRate).toBe('12.00')
  })

  it('persists the bag to localStorage', () => {
    const { result } = renderHook(() => useCart(), { wrapper })
    act(() => result.current.add(lead))
    expect(localStorage.getItem('jaggery_cart')).toContain('"variantId":1')
  })
})
