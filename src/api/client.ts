// Typed API client. Shapes mirror the backend serializers (the OpenAPI contract at
// jagagery-backend/openapi-schema.yml). In dev, Vite proxies /api -> :8000.

export interface Variant {
  id: number
  sku: string | null
  form: string
  form_display: string
  pack_size_grams: number
  price: string
  mrp: string
  // null for a pack without a weight. Optional: an older backend omits it.
  unit_price_per_kg?: string | null
  is_sample: boolean
  is_active: boolean
  is_available: boolean
  available_quantity: number
  current_lot: CurrentLot | null
}

export interface Product {
  id: number
  name: string
  jaggery_type: string
  jaggery_type_display: string
  description: string
  subtitle: string
  use_cases: string[]
  nutrition: Record<string, string>
  rating: string
  review_count: number
  is_published: boolean
  is_available: boolean
  variants: Variant[]
  current_lot: CurrentLot | null
  // GST percentage as a decimal string ("5.00"). Optional: an older backend omits it.
  gst_rate?: string
  // '' when nobody has recorded it. Optional: an older backend omits it.
  country_of_origin?: string
  // Set only while the certificate is valid. Optional: an older backend omits it.
  organic_certificate?: OrganicCertificate | null
}

// contract: OrganicCertificate
export interface OrganicCertificate {
  number: string
  certifier: string
  valid_until_on: string
}

export interface CurrentLot {
  id: number
  code: string
  pressed_on: string
  best_before: string
  pressed_kg: string
  remaining_kg: string
  purity_note: string
  sulphur: string | null
  moisture_pct: string | null
  lab: string
  mill: string
  farms: string
}

export interface ProductFilters {
  form?: string
  pack_size?: number
}

export async function fetchProducts(filters: ProductFilters = {}): Promise<Product[]> {
  const params = new URLSearchParams()
  if (filters.form) params.set('form', filters.form)
  if (filters.pack_size) params.set('pack_size', String(filters.pack_size))
  const query = params.toString()
  const res = await fetch(`/api/products/${query ? `?${query}` : ''}`)
  if (!res.ok) throw new Error(`Catalog request failed: ${res.status}`)
  return res.json()
}

export async function fetchProduct(id: number): Promise<Product> {
  const res = await fetch(`/api/products/${id}/`)
  if (!res.ok) throw new Error(`Product ${id} not found (${res.status}).`)
  return res.json()
}

// --- The shop's own facts ----------------------------------------------------
// contract: Seller. An empty text is a fact the shop has not given yet.
export interface Seller {
  packer_name: string
  packer_address: string
  customer_care_phone: string
  customer_care_email: string
  fssai_licence: string
}

export async function fetchSeller(): Promise<Seller> {
  const words = 'We could not load the packer’s details.'
  const res = await reach('/api/seller/', {}, words)
  if (!res.ok) throw new Error(words)
  try {
    return await res.json()
  } catch {
    throw new Error(words)
  }
}

// --- Offers (advertised discount codes) -------------------------------------
// Coupons staff chose to show on the storefront. Display only: whether a code
// applies, and for how much, is decided by the server at checkout.
export interface Offer {
  code: string
  percent_off: number | null
  amount_off: string | null
  min_subtotal: string
}

export async function fetchOffers(): Promise<Offer[]> {
  const res = await fetch('/api/offers/')
  if (!res.ok) throw new Error(`Offers request failed: ${res.status}`)
  return res.json()
}

// --- Customer auth (phone OTP) ---------------------------------------------
// Customers prove ownership of a phone number with a 6-digit code, then hold a token
// (mirrors the backend accounts app). The token is what checkout & tracking need.

const TOKEN_KEY = 'jaggery_customer_token'
export const getToken = (): string | null => localStorage.getItem(TOKEN_KEY)
export const setToken = (t: string): void => localStorage.setItem(TOKEN_KEY, t)
export const clearToken = (): void => localStorage.removeItem(TOKEN_KEY)

export interface Customer { id: number; phone: string; name: string }

function authHeaders(): Record<string, string> {
  const t = getToken()
  return t ? { Authorization: `Token ${t}` } : {}
}

/** The shop could not be reached: whether the request arrived is unknown. */
export class ConnectionError extends Error {}

/** fetch throws a TypeError such as "Failed to fetch"; the customer gets words instead. */
async function reach(
  url: string, init?: RequestInit,
  words = 'We could not reach the shop. Check your connection and try again.',
): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch (err) {
    throw err instanceof TypeError ? new ConnectionError(words) : err
  }
}

// Only `detail` and list strings are customer text; other bare strings may be machine codes.
function serverMessages(body: unknown): string[] {
  if (Array.isArray(body)) {
    return body.flatMap((entry: unknown) => (typeof entry === 'string' ? readableText(entry) : serverMessages(entry)))
  }
  if (typeof body !== 'object' || body === null) return []
  if ('detail' in body) return serverMessages([body.detail])
  return Object.values(body).flatMap(serverMessages)
}

function readableText(raw: string): string[] {
  const text = raw.trim()
  return text === '' || text.startsWith('<') || text.includes('\n') ? [] : [text]
}

function joinSentences(messages: string[]): string {
  const unique = [...new Set(messages)]
  if (unique.length < 2) return unique.join('')
  return unique.map((text) => (/[.!?]$/.test(text) ? text : `${text}.`)).join(' ')
}

async function detailOf(res: Response, fallback: string): Promise<string> {
  try {
    return joinSentences(serverMessages(await res.json())) || fallback
  } catch {
    return fallback
  }
}

/** No code was sent: a limit was reached. */
export class SignInLimitError extends Error {
  constructor(message: string, readonly retryAfter: number) {
    super(message)
  }
}

/** The server no longer knows this session: the customer has to sign in again. */
export class SignedOutError extends Error {}

/** The error for a refused read of the customer's own orders. */
async function refusal(res: Response, fallback: string): Promise<Error> {
  if (res.status === 401) {
    clearToken()
    return new SignedOutError('Please sign in to see your orders.')
  }
  return new Error(await detailOf(res, fallback))
}

const RESEND_WAIT_SECONDS = 30   // for a server that does not say it
const SIGN_OUT_PATIENCE_MS = 10_000

/** Sends a code; resolves to the seconds until another one can be asked for. */
export async function requestOtp(phone: string): Promise<number> {
  const res = await reach('/api/auth/otp/request/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  })
  if (res.status === 429) {
    // A proxy in front of the shop can answer 429 too, without our JSON.
    const limit: { detail?: string; retry_after?: number } = await res.json().catch(() => ({}))
    throw new SignInLimitError(
      limit.detail ?? 'Could not send the code. Please try again later.', limit.retry_after ?? RESEND_WAIT_SECONDS,
    )
  }
  if (!res.ok) throw new Error(await detailOf(res, 'Could not send the code.'))
  const sent: { resend_in?: number } = await res.json()
  return sent.resend_in ?? RESEND_WAIT_SECONDS
}

export async function verifyOtp(
  phone: string,
  code: string,
  consentFulfilment: boolean,
  consentMarketing: boolean,
): Promise<{ token: string; customer: Customer }> {
  const res = await reach('/api/auth/otp/verify/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone, code,
      consent_fulfilment: consentFulfilment,
      consent_marketing: consentMarketing,
    }),
  })
  if (!res.ok) throw new Error(await detailOf(res, 'That code did not work.'))
  return res.json()
}

export async function fetchMe(): Promise<Customer> {
  const res = await reach('/api/auth/me/', { headers: authHeaders() })
  if (res.status === 401) throw new SignedOutError('Your session has ended. Please sign in again.')
  if (!res.ok) throw new Error(await detailOf(res, 'Could not load your account.'))
  return res.json()
}

/** Forgets the session here at once, and ends it on the server. Throws when the server did not confirm that. */
export async function signOut(): Promise<void> {
  const headers = authHeaders()
  clearToken()
  const res = await reach('/api/auth/sign-out/', {
    method: 'POST', headers, signal: AbortSignal.timeout(SIGN_OUT_PATIENCE_MS),
  })
  if (!res.ok && res.status !== 401) throw new Error(await detailOf(res, 'Could not sign out.'))
}

// --- Orders (checkout + read) ----------------------------------------------
export interface AddressInput {
  name: string; phone: string; line: string; city: string; pincode: string; state: string
}
export interface OrderItemInput { variant: number; quantity: number }
export interface OrderItemRead {
  id: number; variant: number; variant_sku: string | null; product_name: string
  form: string; pack_size_grams: number; lot_code: string | null
  quantity: number; unit_price: string; line_total: string
  tax_rate?: string; taxable_value?: string; tax_amount?: string
}
export interface Order {
  id: number; code: string; status: string; status_display: string; payment_method: string
  ship_name: string; ship_phone: string; ship_line: string; ship_city: string; ship_pincode: string; ship_state: string
  subtotal: string; discount: string; shipping: string; tax?: string; total: string; coupon_code: string
  reserved_kg: string; items: OrderItemRead[]; created_at: string
  // Set while an online order is unpaid; null once paid. Optional: an older backend omits it.
  payment_due_at?: string | null
}

export interface CheckoutInput {
  items: OrderItemInput[]
  address: AddressInput
  coupon?: string
  payment_method?: string
}

export async function createOrder(payload: CheckoutInput): Promise<Order> {
  const res = await reach('/api/orders/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload),
  }, 'We did not hear back, so your order may already be placed. Ask the mill before ordering again.')
  if (res.status === 401) throw new Error('Please sign in to place your order.')
  if (!res.ok) throw new Error(await detailOf(res, 'Checkout failed.'))
  return res.json()
}

export async function fetchOrder(id: number): Promise<Order> {
  const res = await reach(`/api/orders/${id}/`, { headers: authHeaders() })
  if (!res.ok) throw await refusal(res, `Could not load order ${id}.`)
  return res.json()
}

// --- Order history -----------------------------------------------------------
// contract: PaymentStateEnum
export type PaymentState = 'PAID' | 'CHECKING_PAYMENT' | 'AWAITING_PAYMENT' | 'PAYMENT_EXPIRED'
  | 'DUE_ON_DELIVERY' | 'PAID_ON_DELIVERY' | 'NOT_PAID'

// contract: OrderHistoryProduct
export interface OrderHistoryProduct {
  name: string
  form: string
  form_display: string
  pack_size_grams: number
  quantity: number
}

// contract: OrderHistoryRow
export interface OrderHistoryRow {
  id: number
  code: string
  created_at: string
  status: string
  status_display: string
  payment_method: string
  payment_due_at: string | null
  payment_state: PaymentState
  payment_state_display: string
  // What the customer pays, the cash on delivery fee included.
  amount: string
  products: OrderHistoryProduct[]
}

// contract: OrderHistoryPage
export interface OrderHistoryPage {
  results: OrderHistoryRow[]
  next_before: number | null
}

// contract: OrderRefund
export interface OrderRefund {
  amount: string
  status: 'ON_ITS_WAY' | 'SENT_BACK'
  status_display: string
  created_at: string
}

// contract: OrderPayment
export interface OrderPayment {
  payment_state: PaymentState
  payment_state_display: string
  amount: string
  handling_fee: string
  paid_at: string | null
  reference: string
  refunds: OrderRefund[]
  /** What it costs in cash, the fee included; null or absent when it cannot be switched. */
  cash_on_delivery_amount?: string | null
}

// contract: OrderCancellation
export interface OrderCancellation {
  can_cancel: boolean
  reasons: { code: string; label: string }[]
  refund_amount: string
  refund_state: 'NOTHING_TO_REFUND' | 'BEING_ARRANGED' | 'ON_ITS_WAY' | 'SENT_BACK' | null
  refund_state_display: string
  cancelled_at: string | null
  cancelled_text: string
}

/** Your own orders, newest first. `before` continues from the last page's `next_before`. */
export async function fetchOrderHistory(before?: number): Promise<OrderHistoryPage> {
  const query = before === undefined ? '' : `?${new URLSearchParams({ before: String(before) }).toString()}`
  const res = await reach(`/api/order-history/${query}`, { headers: authHeaders() })
  if (!res.ok) throw await refusal(res, 'Could not load your orders.')
  return res.json()
}

export async function fetchOrderPayment(orderId: number): Promise<OrderPayment> {
  const res = await reach(`/api/orders/${orderId}/payment/`, { headers: authHeaders() })
  if (!res.ok) throw await refusal(res, 'Could not load how this order is paid.')
  return res.json()
}

export async function fetchCancellation(orderId: number): Promise<OrderCancellation> {
  const res = await reach(`/api/orders/${orderId}/cancellation/`, { headers: authHeaders() })
  if (!res.ok) throw await refusal(res, 'Could not load whether this order can be cancelled.')
  return res.json()
}

/** Cancel the whole order. Sending it again changes nothing and refunds nothing twice. */
export async function cancelOrder(orderId: number, reason: string): Promise<void> {
  const res = await reach(`/api/orders/${orderId}/cancellation/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ reason }),
  })
  if (!res.ok) throw await refusal(res, 'Could not cancel this order.')
}

/** Pay an unpaid online order in cash on delivery instead. */
export async function switchToCash(orderId: number): Promise<void> {
  const res = await reach(`/api/orders/${orderId}/cash-on-delivery/`, { method: 'POST', headers: authHeaders() })
  if (!res.ok) throw await refusal(res, 'Could not change how this order is paid.')
}

// --- Payments ----------------------------------------------------------------
// contract: RazorpayCheckout
export interface RazorpayCheckout {
  key_id: string
  razorpay_order_id: string
  amount_paise: number
  currency: string
  /** The phone number to fill in. Absent unless the shop allows sending it. */
  contact?: string
}

// contract: Payment
export interface Payment {
  id: number; order: number; provider: string; status: string; amount: string
  // Set while the order can be paid online now, otherwise null.
  checkout: RazorpayCheckout | null
}

// contract: PaymentConfirm
export interface PaymentProof {
  razorpay_payment_id: string
  razorpay_signature: string
}

// contract: PaymentOptions
export interface PaymentOptions { is_online_available: boolean }

export async function fetchPaymentOptions(): Promise<PaymentOptions> {
  const res = await fetch('/api/payments/options/')
  if (!res.ok) throw new Error(`Payment options request failed: ${res.status}`)
  return res.json()
}

/** The server will never take a payment for this order: it has to be placed again. */
export class OrderNotPayableError extends Error {}

export async function startPayment(order: number): Promise<Payment> {
  const res = await reach('/api/payments/', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({ order }) })
  if (res.status === 400) throw new OrderNotPayableError(await detailOf(res, 'This order cannot be paid. Please place it again.'))
  if (!res.ok) throw new Error(await detailOf(res, 'Order saved, but payment could not start.'))
  return res.json()
}

export async function confirmPayment(payment: number, proof: PaymentProof): Promise<Payment> {
  const res = await reach(`/api/payments/${payment}/confirm/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(proof),
  })
  if (!res.ok) throw new Error(await detailOf(res, 'Payment confirmation is still pending.'))
  return res.json()
}

// --- Tracking ---------------------------------------------------------------
export interface TrackingEvent { id: number; label: string; detail: string; happened_at: string }
export interface Tracking {
  order: string; status: string; status_display: string; placed_at: string
  items: OrderItemRead[]
  shipment: {
    courier: string; awb: string; status: string; status_display: string
    expected_delivery: string | null
    delivery_partner_name: string; delivery_partner_phone: string
    map_latitude: string | null; map_longitude: string | null
    events: TrackingEvent[]
  } | null
}

export async function fetchTracking(orderId: number): Promise<Tracking> {
  const res = await reach(`/api/orders/${orderId}/tracking/`, { headers: authHeaders() })
  if (!res.ok) throw await refusal(res, 'Could not load tracking.')
  return res.json()
}

export interface Certificate {
  lot: string; pressed_on: string; best_before: string
  mill: string; farms: string; sulphur: string; moisture_pct: string
  lab: string; report_date: string; fssai_licence: string
  production_log: { label: string; detail: string; happened_on: string }[]
}

export async function fetchCertificate(lot: string): Promise<Certificate> {
  const res = await reach(`/api/batches/${encodeURIComponent(lot)}/certificate/`)
  if (!res.ok) throw new Error(await detailOf(res, 'Certificate is not ready yet.'))
  return res.json()
}

export interface WholesaleInput {
  business_name: string; contact_name: string; phone: string; email?: string
  quantity_kg: string; product_form: string; notes?: string
}

export async function requestWholesaleQuote(payload: WholesaleInput): Promise<void> {
  const res = await fetch('/api/wholesale-quotes/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(await detailOf(res, 'Could not send the quote request.'))
}
