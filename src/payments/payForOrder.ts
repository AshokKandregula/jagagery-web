import { confirmPayment, startPayment, type Order } from '../api/client'
import { openCheckout } from './razorpayCheckout'

// The one way to pay for an order, used by checkout and by the order page.

const PAY_AGAIN = 'You can pay again for the same order.'
const NOT_CONFIRMED =
  'Your bank has not confirmed this payment yet. Check again in a minute before paying again.'

const NO_CONNECTION = 'We could not reach the shop. Check your connection and try again.'

/** fetch throws a TypeError when the connection fails; the customer gets words instead. */
async function orSay<T>(message: string, request: Promise<T>): Promise<T> {
  try {
    return await request
  } catch (err) {
    throw err instanceof TypeError ? new Error(message) : err
  }
}

/**
 * Resolves only when the order is paid, or placed with cash on delivery. Otherwise it
 * throws what to tell the customer.
 */
export async function payForOrder(order: Pick<Order, 'id' | 'code' | 'payment_method'>): Promise<void> {
  // Starting again is safe: the server first asks Razorpay whether an earlier try went through.
  const payment = await orSay(NO_CONNECTION, startPayment(order.id))
  if (payment.provider === 'COD' || payment.status === 'PAID') return
  if (!payment.checkout) throw new Error(NOT_CONFIRMED)

  const result = await openCheckout(payment.checkout, order.payment_method, order.code)
  if (result.kind === 'closed') {
    const reason = result.reason || 'The payment was not finished.'
    throw new Error(`${reason.replace(/[.\s]*$/, '.')} ${PAY_AGAIN}`)
  }

  // The connection may drop after the money was sent.
  const confirmed = await orSay(NOT_CONFIRMED, confirmPayment(payment.id, result.proof))
  if (confirmed.status !== 'PAID') throw new Error(NOT_CONFIRMED)
}
