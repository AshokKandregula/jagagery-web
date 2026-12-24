import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openCheckout, type RazorpayOptions } from './razorpayCheckout'

const checkout = { key_id: 'test-key-id', razorpay_order_id: 'order_1', amount_paise: 38920, currency: 'INR' }

let options: RazorpayOptions
let failWith: (description?: string) => void
const opened = vi.fn()

class FakeRazorpay {
  constructor(given: RazorpayOptions) { options = given }
  on(event: string, handler: (response: { error: { description?: string } }) => void) {
    if (event !== 'payment.failed') throw new Error(`Razorpay has no event ${event}`)
    failWith = (description) => handler({ error: { description } })
  }
  open() { opened() }
}

const script = () => document.querySelector<HTMLScriptElement>('script[src*="razorpay"]')

describe('openCheckout', () => {
  beforeEach(() => {
    opened.mockClear()
    window.Razorpay = FakeRazorpay
  })
  afterEach(() => {
    delete window.Razorpay
    script()?.remove()
  })

  it('opens the server\'s order on the chosen method and sends no personal details', async () => {
    void openCheckout(checkout, 'NETBANKING', 'VAJ-1')
    await vi.waitFor(() => expect(opened).toHaveBeenCalledOnce())
    expect(options).toMatchObject({
      key: 'test-key-id', order_id: 'order_1', amount: 38920, currency: 'INR',
      description: 'Order VAJ-1', prefill: { method: 'netbanking' },
    })
    expect(Object.keys(options.prefill)).toEqual(['method'])
  })

  it('fills the phone number in only when the server hands it over', async () => {
    void openCheckout({ ...checkout, contact: '+919000000001' }, 'UPI', 'VAJ-1')
    await vi.waitFor(() => expect(opened).toHaveBeenCalledOnce())
    expect(options.prefill).toEqual({ method: 'upi', contact: '+919000000001' })
  })

  it('returns the proof when the payment succeeds', async () => {
    const result = openCheckout(checkout, 'UPI', 'VAJ-1')
    await vi.waitFor(() => expect(opened).toHaveBeenCalled())
    const proof = { razorpay_payment_id: 'pay_1', razorpay_order_id: 'order_1', razorpay_signature: 'abc' }
    options.handler(proof)
    expect(await result).toEqual({
      kind: 'signed', proof: { razorpay_payment_id: 'pay_1', razorpay_signature: 'abc' },
    })
  })

  it('says the window was closed, with the last failure when there was one', async () => {
    const closed = openCheckout(checkout, 'UPI', 'VAJ-1')
    await vi.waitFor(() => expect(opened).toHaveBeenCalledTimes(1))
    options.modal.ondismiss()
    expect(await closed).toEqual({ kind: 'closed', reason: '' })

    const failed = openCheckout(checkout, 'UPI', 'VAJ-1')
    await vi.waitFor(() => expect(opened).toHaveBeenCalledTimes(2))
    failWith('Your bank declined the payment.')
    options.modal.ondismiss()
    expect(await failed).toEqual({ kind: 'closed', reason: 'Your bank declined the payment.' })
  })

  it('loads the script only when it is needed, and can try again after it failed to load', async () => {
    delete window.Razorpay
    const first = openCheckout(checkout, 'UPI', 'VAJ-1')
    expect(script()?.src).toBe('https://checkout.razorpay.com/v1/checkout.js')
    script()?.dispatchEvent(new Event('error'))
    await expect(first).rejects.toThrow('The payment window could not open.')
    expect(script()).toBeNull()

    void openCheckout(checkout, 'UPI', 'VAJ-1')
    window.Razorpay = FakeRazorpay
    script()?.dispatchEvent(new Event('load'))
    await vi.waitFor(() => expect(opened).toHaveBeenCalledOnce())
  })
})
