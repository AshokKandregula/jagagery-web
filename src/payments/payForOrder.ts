import { confirmPayment, startPayment, type Order, type Payment } from '../api/client'
import { openCheckout } from './razorpayCheckout'

// The one way to pay for an order, used by checkout and by the order page.

const PAY_AGAIN = 'You can pay again for the same order.'
const NOT_CONFIRMED =
  'Your bank has not confirmed this payment yet. Check again in a minute before paying again.'

/** Resolves only when the order is paid, or placed with cash on delivery. Otherwise it throws what to tell the customer. */
export async function payForOrder(order: Pick<Order, 'id' | 'code' | 'payment_method'>): Promise<void> {
  // Starting again is safe: the server first asks Razorpay whether an earlier try went through.
  const payment = await startPayment(order.id)
  if (payment.provider === 'COD' || payment.status === 'PAID') return
  if (!payment.checkout) throw new Error(NOT_CONFIRMED)

  const result = await openCheckout(payment.checkout, order.payment_method, order.code)
  if (result.kind === 'closed') {
    throw new Error(`${result.reason || 'The payment was not finished.'} ${PAY_AGAIN}`)
  }

  let confirmed: Payment
  try {
    confirmed = await confirmPayment(payment.id, result.proof)
  } catch (err) {
    // fetch throws a TypeError when the connection drops: the money may have gone through.
    throw err instanceof TypeError ? new Error(NOT_CONFIRMED) : err
  }
  if (confirmed.status !== 'PAID') throw new Error(NOT_CONFIRMED)
}
