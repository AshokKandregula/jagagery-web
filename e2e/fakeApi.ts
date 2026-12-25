import { test as base, expect, type Request } from '@playwright/test'
import * as data from './fixtures'

// A fake backend for browser tests. Every request to /api/ is answered here and
// never reaches a server. A request with no route below fails the test, so a
// new endpoint cannot pass unnoticed: add it here, shaped from the contract.

export interface Reply { status: number; body?: unknown }
type Handler = (request: Request) => Reply

export interface FakeApi {
  /** Replace the reply for one route, keyed `METHOD /api/path/` (query string included). */
  set(route: string, handler: Handler): void
  /** JSON bodies the app sent to one route, in order. */
  calls(route: string): unknown[]
  /** How the customer ends Razorpay's window from now on. `paid` unless a test says otherwise. */
  razorpay(ending: RazorpayEnding): void
  /** The options the app opened Razorpay's window with, in order. */
  windows(): Promise<unknown[]>
}

export type RazorpayEnding = 'paid' | 'closed' | 'failed'

const ok = (body: unknown): Handler => () => ({ status: 200, body })
const created = (body?: unknown): Handler => () => ({ status: 201, body })

function defaultRoutes(): Map<string, Handler> {
  return new Map<string, Handler>([
    ['GET /api/products/', ok(data.products)],
    ...data.products.map((product): [string, Handler] => [`GET /api/products/${product.id}/`, ok(product)]),
    ['GET /api/offers/', ok(data.offers)],
    ['GET /api/seller/', ok(data.seller)],
    ['POST /api/auth/otp/request/', created({ detail: 'OTP sent.', expires_in: 300, resend_in: 30 })],
    ['POST /api/auth/otp/verify/', ok({ token: data.TEST_TOKEN, customer: data.customer })],
    ['GET /api/auth/me/', ok(data.customer)],
    ['POST /api/auth/sign-out/', () => ({ status: 204 })],
    ['POST /api/orders/', created(data.placedOrder)],
    [`GET /api/orders/${data.placedOrder.id}/`, ok(data.placedOrder)],
    [`GET /api/orders/${data.placedOrder.id}/payment/`, ok(data.paidOrderPayment)],
    ['GET /api/order-history/', ok({ results: [data.unpaidRow], next_before: data.unpaidRow.id })],
    [`GET /api/order-history/?before=${data.unpaidRow.id}`, ok({ results: [data.cashRow], next_before: null })],
    [`GET /api/orders/${data.unpaidRow.id}/`, ok(data.lateOrder)],
    [`GET /api/orders/${data.unpaidRow.id}/payment/`, ok(data.latePayment)],
    [`GET /api/orders/${data.unpaidRow.id}/tracking/`, ok({ ...data.cashTracking, shipment: null })],
    [`GET /api/orders/${data.unpaidRow.id}/cancellation/`, ok(data.lateCancellation)],
    [`POST /api/orders/${data.unpaidRow.id}/cancellation/`, ok(data.cancelledCancellation)],
    [`POST /api/orders/${data.unpaidRow.id}/cash-on-delivery/`, ok(data.cashPayment)],
    [`GET /api/orders/${data.cashRow.id}/cancellation/`, ok(data.shippedCancellation)],
    [`GET /api/orders/${data.cashRow.id}/`, ok(data.cashOrder)],
    [`GET /api/orders/${data.cashRow.id}/payment/`, ok(data.cashPayment)],
    [`GET /api/orders/${data.cashRow.id}/tracking/`, ok(data.cashTracking)],
    ['GET /api/payments/options/', ok({ is_online_available: true })],
    ['POST /api/payments/', created(data.pendingPayment)],
    [`POST /api/payments/${data.pendingPayment.id}/confirm/`, ok(data.paidPayment)],
    [`GET /api/batches/${data.certificate.lot}/certificate/`, ok(data.certificate)],
  ])
}

// Stands in for https://checkout.razorpay.com/v1/checkout.js. No browser test reaches Razorpay.
const RAZORPAY_SCRIPT = `
  window.razorpayWindows = window.razorpayWindows || []
  window.Razorpay = class {
    constructor(options) { this.options = options }
    on(event, handler) { if (event === 'payment.failed') this.failed = handler }
    async open() {
      window.razorpayWindows.push(JSON.parse(JSON.stringify(this.options)))
      const ending = await window.razorpayEnding()
      if (ending === 'paid') return this.options.handler(${JSON.stringify(data.proof)})
      if (ending === 'failed') this.failed({ error: { description: 'Declined by the test bank.' } })
      this.options.modal.ondismiss()
    }
  }`

// Like the real API, these need `Authorization: Token <key>`.
const needsToken = (path: string) => path.startsWith('/api/orders/') || path.startsWith('/api/order-history/')
  || ['/api/auth/me/', '/api/auth/sign-out/'].includes(path)
  || (path.startsWith('/api/payments/') && path !== '/api/payments/options/')

export const test = base.extend<{ api: FakeApi }>({
  api: [async ({ page }, use) => {
    const routes = defaultRoutes()
    const received = new Map<string, unknown[]>()
    const unknown: string[] = []
    let ending: RazorpayEnding = 'paid'

    await page.exposeFunction('razorpayEnding', () => ending)
    await page.route('https://checkout.razorpay.com/**', (route) => (
      route.fulfill({ contentType: 'text/javascript', body: RAZORPAY_SCRIPT })
    ))

    await page.route('**/api/**', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const key = `${request.method()} ${url.pathname}${url.search}`
      const handler = routes.get(key)
      if (!handler) {
        unknown.push(key)
        await route.fulfill({ status: 501, json: { detail: `No fake API route for ${key}` } })
        return
      }
      received.set(key, [...(received.get(key) ?? []), request.postDataJSON()])
      const reply = needsToken(url.pathname) && request.headers().authorization !== `Token ${data.TEST_TOKEN}`
        ? { status: 401, body: { detail: 'Authentication credentials were not provided.' } }
        : handler(request)
      await route.fulfill(reply.body === undefined ? { status: reply.status } : { status: reply.status, json: reply.body })
    })

    await use({
      set: (key, handler) => { routes.set(key, handler) },
      calls: (key) => received.get(key) ?? [],
      razorpay: (next) => { ending = next },
      windows: () => page.evaluate(() => (window as Window & { razorpayWindows?: unknown[] }).razorpayWindows ?? []),
    })

    expect(unknown, 'The app called API routes the fake backend does not have. '
      + 'Add each one to e2e/fakeApi.ts, shaped from contract/openapi.yaml').toEqual([])
  }, { auto: true }],
})

export { expect }
