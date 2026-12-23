import type { Order } from '../api/client'
import type { CartItem } from './cartMath'

/** True if the bag still holds exactly what this order was made from. */
export function isBagOfOrder(items: Pick<CartItem, 'variantId' | 'quantity'>[], order: Pick<Order, 'items'>): boolean {
  const left = new Map(items.map((item) => [item.variantId, item.quantity]))
  // One bag line can be several order lines, one for each lot it was packed from.
  for (const line of order.items) left.set(line.variant, (left.get(line.variant) ?? 0) - line.quantity)
  return items.length > 0 && [...left.values()].every((quantity) => quantity === 0)
}
