import type { PaymentProof, RazorpayCheckout } from '../api/client'

// Razorpay's own payment window. The script is loaded only when someone pays, so
// browsing the shop never contacts Razorpay.

const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js'
const SHOP_NAME = 'Verified Anakapalli Jaggery'

export interface RazorpayOptions {
  key: string
  order_id: string
  amount: number
  currency: string
  name: string
  description: string
  prefill: { method: string; contact?: string }
  handler: (proof: PaymentProof) => void
  modal: { ondismiss: () => void }
}

interface RazorpayWindow {
  on(event: 'payment.failed', handler: (response: { error: { description?: string } }) => void): void
  open(): void
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayWindow
  }
}

/** `closed` carries Razorpay's words for the last failed try, or '' if there was none. */
export type CheckoutResult =
  | { kind: 'signed'; proof: PaymentProof }
  | { kind: 'closed'; reason: string }

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.onload = () => resolve()
    script.onerror = () => {
      script.remove()
      reject(new Error('The payment window could not open. Check your connection and try again.'))
    }
    document.head.append(script)
  })
}

/** Open the window for one order and wait until the customer has paid or closed it. */
export async function openCheckout(
  checkout: RazorpayCheckout, paymentMethod: string, orderCode: string,
): Promise<CheckoutResult> {
  if (!window.Razorpay) await loadScript()
  const Razorpay = window.Razorpay
  if (!Razorpay) throw new Error('The payment window could not open. Try again in a minute.')
  return new Promise((resolve) => {
    let lastFailure = ''
    const payWindow = new Razorpay({
      key: checkout.key_id,
      order_id: checkout.razorpay_order_id,
      amount: checkout.amount_paise,
      currency: checkout.currency,
      name: SHOP_NAME,
      description: `Order ${orderCode}`,
      // No email, and the phone only when the server hands it over (DPDP, least data). Razorpay's
      // docs say it opens on this method only when both are given, else on its first screen.
      prefill: {
        method: paymentMethod.toLowerCase(),
        ...(checkout.contact ? { contact: checkout.contact } : {}),
      },
      handler: ({ razorpay_payment_id, razorpay_signature }) => {
        resolve({ kind: 'signed', proof: { razorpay_payment_id, razorpay_signature } })
      },
      modal: { ondismiss: () => resolve({ kind: 'closed', reason: lastFailure }) },
    })
    payWindow.on('payment.failed', ({ error }) => { lastFailure = error.description ?? '' })
    payWindow.open()
  })
}
