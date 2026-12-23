import { confirmPayment, ConnectionError, startPayment, type Order } from '../api/client'
import { openCheckout } from './razorpayCheckout'

// The one way to pay for an order, used by checkout and by the order page.

const PAY_AGAIN = 'You can pay again for the same order.'
const NOT_CONFIRMED =
  'Your bank has not confirmed this payment yet. Check again in a minute before paying again.'

/**
 * Resolves only when the order is paid, or placed with cash on delivery. Otherwise it
 * throws what to tell the customer.
 */
export async function payForOrder(order: Pick<Order, 'id' | 'code' | 'payment_method'>): Promise<void> {
  // Starting again is safe: the server first asks Razorpay whether an earlier try went through.
  const payment = await startPayment(order.id)
  if (payment.provider === 'COD' || payment.status === 'PAID') return
  if (!payment.checkout) throw new Error(NOT_CONFIRMED)

  const result = await openCheckout(payment.checkout, order.payment_method, order.code)
  if (result.kind === 'closed') {
    const reason = result.reason || 'The payment was not finished.'
    throw new Error(`${reason.replace(/[.\s]*$/, '.')} ${PAY_AGAIN}`)
  }

  const confirmed = await confirmPayment(payment.id, result.proof).catch((err: unknown) => {
    // The customer has paid; only the answer was lost.
    throw err instanceof ConnectionError ? new Error(NOT_CONFIRMED) : err
  })
  if (confirmed.status !== 'PAID') throw new Error(NOT_CONFIRMED)
}
