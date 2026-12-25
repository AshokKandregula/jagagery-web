import type { OrderHistoryProduct } from '../api/client'

// How the facts of an order are put into words. The mobile app's lib/order_facts.dart
// says the same; change both together.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const INDIA_OFFSET_MS = 330 * 60 * 1000
const STEPS = [
  { status: 'PENDING', label: 'Placed' },
  { status: 'PACKED', label: 'Packed' },
  { status: 'SHIPPED', label: 'Shipped' },
  { status: 'DELIVERED', label: 'Delivered' },
]
const PAYMENT_METHODS: Record<string, string> = {
  UPI: 'UPI',
  CARD: 'Card',
  NETBANKING: 'Net banking',
  COD: 'Cash on delivery',
}

export interface OrderStep {
  label: string
  state: 'done' | 'current' | 'next'
}

const dayOf = (date: Date): string => (
  `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`
)

/** '2026-12-24' as '24 Dec 2026'. */
export function formatDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? day : dayOf(date)
}

/** A moment in Indian time, as '24 Dec 2026, 3:10 pm'. India has no summer time. */
export function formatTime(moment: string): string {
  const date = new Date(new Date(moment).getTime() + INDIA_OFFSET_MS)
  if (Number.isNaN(date.getTime())) return moment
  const hours = date.getUTCHours()
  const minutes = String(date.getUTCMinutes()).padStart(2, '0')
  return `${dayOf(date)}, ${hours % 12 || 12}:${minutes} ${hours < 12 ? 'am' : 'pm'}`
}

/** From placed to delivered; empty for a cancelled order. */
export function orderSteps(status: string): OrderStep[] {
  const reached = STEPS.findIndex((step) => step.status === status)
  if (reached < 0) return []
  return STEPS.map(({ label }, index) => {
    if (index === reached) return { label, state: 'current' }
    return { label, state: index < reached ? 'done' : 'next' }
  })
}

/** 'BLOCK' as 'Block': an order line carries only the code. */
export const formName = (code: string): string => code.charAt(0) + code.slice(1).toLowerCase()

export const paymentMethodName = (code: string): string => PAYMENT_METHODS[code] ?? code

// No-break spaces keep the size and the quantity on one line of a narrow phone.
export const productLine = (product: OrderHistoryProduct): string => (
  `${product.name} · ${product.form_display} ${product.pack_size_grams}g\u00a0×\u00a0${product.quantity}`
)
