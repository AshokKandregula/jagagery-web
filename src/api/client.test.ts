import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, createOrder, fetchOffers, requestOtp, setToken, verifyOtp } from './client'

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
}

describe('customer client', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })
  afterEach(() => clearToken())

  it('requestOtp posts the phone number', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(201, {}))
    await requestOtp('+919845022319')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/auth/otp/request/')
    expect(JSON.parse(init?.body as string)).toEqual({ phone: '+919845022319' })
  })

  it('verifyOtp sends consent flags and returns the token', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(200, { token: 'tok', customer: { id: 1 } }))

    const result = await verifyOtp('+91984', '123456', true, false)

    expect(result.token).toBe('tok')
    const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string)
    expect(body).toEqual({
      phone: '+91984', code: '123456',
      consent_fulfilment: true, consent_marketing: false,
    })
  })

  it('createOrder attaches the auth token and posts items + address', async () => {
    setToken('tok-123')
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(201, { id: 7, code: 'VAJ-24125' }))

    const order = await createOrder({
      items: [{ variant: 1, quantity: 2 }],
      address: { name: 'Asha', phone: '+91', line: '1 St', city: 'Vizag', pincode: '530001', state: 'AP' },
      payment_method: 'UPI',
    })

    expect(order.code).toBe('VAJ-24125')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/orders/')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Token tok-123')
  })

  it('createOrder surfaces a friendly message on 401', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(401, {}))
    await expect(
      createOrder({ items: [], address: { name: '', phone: '', line: '', city: '', pincode: '', state: '' } }),
    ).rejects.toThrow('Please sign in')
  })
})

describe('offers client', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('fetchOffers reads the public offers list without credentials', async () => {
    const offers = [{ code: 'HARVEST10', percent_off: 10, amount_off: null, min_subtotal: '500.00' }]
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(200, offers))

    expect(await fetchOffers()).toEqual(offers)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/offers/')
    expect(fetchMock.mock.calls[0][1]).toBeUndefined()
  })

  it('fetchOffers rejects when the request fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(500, {}))
    await expect(fetchOffers()).rejects.toThrow('Offers request failed: 500')
  })
})

describe('server error messages', () => {
  beforeEach(() => vi.restoreAllMocks())

  const stock = 'Classic Jaggery Block 500 g does not have enough sellable stock.'
  const checkoutError = async (response: Response): Promise<unknown> => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response)
    return createOrder({
      items: [], address: { name: '', phone: '', line: '', city: '', pincode: '', state: '' },
    }).catch((reason: unknown) => reason)
  }

  it.each<[string, unknown, string]>([
    ['a detail string', { detail: 'Order not found.' }, 'Order not found.'],
    ['a detail string beside other keys', { detail: 'Token expired.', messages: ['Internal note.'] }, 'Token expired.'],
    ['a bare list with one message', [stock], stock],
    ['a bare list with two messages', [stock, 'Try a smaller pack.'], `${stock} Try a smaller pack.`],
    ['messages without a full stop', ['Out of stock', 'Try a smaller pack'], 'Out of stock. Try a smaller pack.'],
    ['one message without a full stop', ['Out of stock'], 'Out of stock'],
    ['messages ending in ! and ?', ['Sold out!', 'Try a smaller pack?'], 'Sold out! Try a smaller pack?'],
    ['a field error', { coupon: ['Unknown coupon code.'] }, 'Unknown coupon code.'],
    ['errors on two fields', { coupon: ['Unknown coupon code.'], payment_method: ['"CARD" is not a valid choice.'] },
      'Unknown coupon code. "CARD" is not a valid choice.'],
    ['non_field_errors', { non_field_errors: ['This order cannot be placed.'] }, 'This order cannot be placed.'],
    ['an error on the second item of a list', { items: [{}, { quantity: ['A valid integer is required.'] }] },
      'A valid integer is required.'],
    ['the same message on two fields', { address: { name: ['This field is required.'], city: ['This field is required.'] } },
      'This field is required.'],
    ['a blank message beside a real one', { coupon: ['  ', 'Unknown coupon code.'] }, 'Unknown coupon code.'],
    ['a null field beside a real message', { address: null, coupon: ['Unknown coupon code.'] }, 'Unknown coupon code.'],
    ['a detail that is a list', { detail: ['Invalid phone.', 'Invalid code.'] }, 'Invalid phone. Invalid code.'],
  ])('shows the server text for %s', async (_case, body, message) => {
    expect(await checkoutError(jsonResponse(400, body))).toEqual(new Error(message))
  })

  it.each<[string, unknown]>([
    ['an empty list', []],
    ['an empty object', {}],
    ['a detail that is a number', { detail: 42 }],
    ['a detail that is an object without messages', { detail: { code: 'not_found' } }],
    ['a machine code without a message', { code: 'server_error' }],
    ['a stack trace', { detail: 'Traceback (most recent call last):\n  File "views.py", line 1' }],
    ['an HTML page inside JSON', ['<!doctype html><title>Server Error</title>']],
  ])('keeps the fallback text for %s', async (_case, body) => {
    expect(await checkoutError(jsonResponse(500, body))).toEqual(new Error('Checkout failed.'))
  })

  it.each([
    ['an HTML error page', '<!doctype html><h1>Server Error (500)</h1>'],
    ['an empty body', ''],
  ])('keeps the fallback text for %s', async (_case, body) => {
    expect(await checkoutError(new Response(body, { status: 500 }))).toEqual(new Error('Checkout failed.'))
  })
})
