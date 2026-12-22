import { beforeEach, describe, expect, it, vi } from 'vitest'
import { confirmPayment, startPayment, type Payment } from '../api/client'
import { payForOrder } from './payForOrder'
import { openCheckout } from './razorpayCheckout'

vi.mock('../api/client', () => ({ startPayment: vi.fn(), confirmPayment: vi.fn() }))
vi.mock('./razorpayCheckout', () => ({ openCheckout: vi.fn() }))

const order = { id: 501, code: 'VAJ-1', payment_method: 'UPI' }
const checkout = { key_id: 'k', razorpay_order_id: 'order_1', amount_paise: 38920, currency: 'INR' }
const payment = (over: Partial<Payment> = {}): Payment => (
  { id: 9, order: 501, provider: 'RAZORPAY', status: 'PENDING', amount: '389.20', checkout, ...over }
)
const proof = { razorpay_payment_id: 'pay_1', razorpay_signature: 'abc' }

describe('payForOrder', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(startPayment).mockResolvedValue(payment())
    vi.mocked(openCheckout).mockResolvedValue({ kind: 'signed', proof })
    vi.mocked(confirmPayment).mockResolvedValue(payment({ status: 'PAID', checkout: null }))
  })

  it('ends quietly only after the server says the payment is paid', async () => {
    await payForOrder(order)
    expect(openCheckout).toHaveBeenCalledWith(checkout, 'UPI', 'VAJ-1')
    expect(confirmPayment).toHaveBeenCalledWith(9, proof)
  })

  it('opens no window for cash on delivery', async () => {
    vi.mocked(startPayment).mockResolvedValue(payment({ provider: 'COD', checkout: null }))
    await payForOrder({ ...order, payment_method: 'COD' })
    expect(openCheckout).not.toHaveBeenCalled()
  })

  it('opens no window when the server finds the order already paid', async () => {
    vi.mocked(startPayment).mockResolvedValue(payment({ status: 'PAID', checkout: null }))
    await payForOrder(order)
    expect(openCheckout).not.toHaveBeenCalled()
  })

  it('asks the customer to wait, not to pay twice, while the bank is not done', async () => {
    vi.mocked(startPayment).mockResolvedValue(payment({ checkout: null }))
    await expect(payForOrder(order)).rejects.toThrow('Your bank has not confirmed this payment yet.')
    expect(openCheckout).not.toHaveBeenCalled()

    vi.mocked(startPayment).mockResolvedValue(payment())
    vi.mocked(confirmPayment).mockResolvedValue(payment({ checkout: null }))
    await expect(payForOrder(order)).rejects.toThrow('Your bank has not confirmed this payment yet.')
  })

  it('says the same when the connection drops after the money was sent', async () => {
    vi.mocked(confirmPayment).mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(payForOrder(order)).rejects.toThrow('Your bank has not confirmed this payment yet.')
  })

  it('says so in plain words when the shop cannot be reached', async () => {
    vi.mocked(startPayment).mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(payForOrder(order)).rejects.toThrow('We could not reach the shop.')
  })

  it('passes on what the server says when it refuses the proof', async () => {
    vi.mocked(confirmPayment).mockRejectedValue(new Error('This payment could not be verified.'))
    await expect(payForOrder(order)).rejects.toThrow('This payment could not be verified.')
  })

  it('says the order can be paid again after a closed or a failed payment', async () => {
    vi.mocked(openCheckout).mockResolvedValue({ kind: 'closed', reason: '' })
    await expect(payForOrder(order)).rejects.toThrow(
      'The payment was not finished. You can pay again for the same order.',
    )
    vi.mocked(openCheckout).mockResolvedValue({ kind: 'closed', reason: 'Declined by the bank' })
    await expect(payForOrder(order)).rejects.toThrow(
      'Declined by the bank. You can pay again for the same order.',
    )
    expect(confirmPayment).not.toHaveBeenCalled()
  })
})
