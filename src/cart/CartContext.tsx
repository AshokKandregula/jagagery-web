import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react'
import { type CartItem, itemCount, subtotal } from './cartMath'

// The bag lives entirely on the client (the backend has no cart endpoint — checkout posts
// the whole item list at once). We persist it to localStorage so a refresh keeps the bag.

interface CartValue {
  items: CartItem[]
  add: (item: Omit<CartItem, 'quantity'>, quantity?: number) => void
  setQuantity: (variantId: number, quantity: number) => void
  remove: (variantId: number) => void
  clear: () => void
  count: number
  subtotalValue: number
}

const CartContext = createContext<CartValue | null>(null)
const STORAGE_KEY = 'jaggery_cart'

function load(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as CartItem[]) : []
  } catch {
    return []
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(load)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  }, [items])

  const value = useMemo<CartValue>(() => ({
    items,
    add: (item, quantity = 1) =>
      setItems((prev) => {
        const existing = prev.find((i) => i.variantId === item.variantId)
        if (existing) {
          return prev.map((i) =>
            i.variantId === item.variantId
              ? {
                  ...i,
                  ...item,
                  quantity: Math.min(
                    i.quantity + quantity,
                    item.availableQuantity ?? Number.POSITIVE_INFINITY,
                  ),
                }
              : i,
          )
        }
        return [...prev, {
          ...item,
          quantity: Math.min(quantity, item.availableQuantity ?? Number.POSITIVE_INFINITY),
        }]
      }),
    setQuantity: (variantId, quantity) =>
      setItems((prev) =>
        quantity <= 0
          ? prev.filter((i) => i.variantId !== variantId)
          : prev.map((i) => (i.variantId === variantId
            ? { ...i, quantity: Math.min(quantity, i.availableQuantity ?? Number.POSITIVE_INFINITY) }
            : i)),
      ),
    remove: (variantId) => setItems((prev) => prev.filter((i) => i.variantId !== variantId)),
    clear: () => setItems([]),
    count: itemCount(items),
    subtotalValue: subtotal(items),
  }), [items])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}
