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
    ['POST /api/auth/otp/request/', created()],
    ['POST /api/auth/otp/verify/', ok({ token: data.TEST_TOKEN, customer: data.customer })],
    ['POST /api/orders/', created(data.placedOrder)],
    [`GET /api/orders/${data.placedOrder.id}/`, ok(data.placedOrder)],
    ['GET /api/payments/options/', ok({ is_online_available: true })],
    ['POST /api/payments/', created(data.pendingPayment)],
    [`POST /api/payments/${data.pendingPayment.id}/confirm/`, ok(data.paidPayment)],
    [`GET /api/batches/${data.certificate.lot}/certificate/`, ok(data.certificate)],
  ])
}

// Stands in for https://checkout.razorpay.com/v1/checkout.js. No browser test reaches Razorpay.
const razorpayScript = (ending: RazorpayEnding) => `
  window.razorpayWindows = window.razorpayWindows || []
  window.razorpayEnding = ${JSON.stringify(ending)}
  window.Razorpay = class {
    constructor(options) { this.options = options }
    on(event, handler) { this.failed = handler }
    open() {
      window.razorpayWindows.push(JSON.parse(JSON.stringify(this.options)))
      setTimeout(() => {
        if (window.razorpayEnding === 'paid') return this.options.handler(${JSON.stringify(data.proof)})
        if (window.razorpayEnding === 'failed') this.failed({ error: { description: 'Declined by the test bank.' } })
        this.options.modal.ondismiss()
      })
    }
  }`

// Like the real API, these need `Authorization: Token <key>`.
const needsToken = (path: string) => path.startsWith('/api/orders/')
  || (path.startsWith('/api/payments/') && path !== '/api/payments/options/')

export const test = base.extend<{ api: FakeApi }>({
  api: [async ({ page }, use) => {
    const routes = defaultRoutes()
    const received = new Map<string, unknown[]>()
    const unknown: string[] = []
    let ending: RazorpayEnding = 'paid'

    await page.route('https://checkout.razorpay.com/**', (route) => (
      route.fulfill({ contentType: 'text/javascript', body: razorpayScript(ending) })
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
      razorpay: (next) => {
        ending = next
        void page.evaluate((value) => { Object.assign(window, { razorpayEnding: value }) }, next)
      },
      windows: () => page.evaluate(() => (window as Window & { razorpayWindows?: unknown[] }).razorpayWindows ?? []),
    })

    expect(unknown, 'The app called API routes the fake backend does not have. '
      + 'Add each one to e2e/fakeApi.ts, shaped from contract/openapi.yaml').toEqual([])
  }, { auto: true }],
})

export { expect }
