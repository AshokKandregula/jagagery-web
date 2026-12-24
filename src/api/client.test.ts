import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, confirmPayment, createOrder, fetchOffers, fetchOrder, fetchOrderHistory, fetchOrderPayment, fetchPaymentOptions, fetchTracking, getToken, OrderNotPayableError, requestOtp, setToken, SignedOutError, startPayment, verifyOtp } from './client'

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

  it('confirmPayment sends Razorpay\'s proof with the auth token', async () => {
    setToken('tok-123')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(200, { status: 'PAID' }))
    const proof = { razorpay_payment_id: 'pay_1', razorpay_signature: 'abc' }
    await confirmPayment(9, proof)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/payments/9/confirm/')
    expect(JSON.parse(init?.body as string)).toEqual(proof)
    expect(init?.headers).toMatchObject({ Authorization: 'Token tok-123' })
  })

  it('fetchPaymentOptions reads whether online payment works, and fails on a server error', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(200, { is_online_available: false }))
    expect(await fetchPaymentOptions()).toEqual({ is_online_available: false })
    expect(fetchMock).toHaveBeenCalledWith('/api/payments/options/')
    fetchMock.mockResolvedValue(jsonResponse(500, {}))
    await expect(fetchPaymentOptions()).rejects.toThrow('Payment options')
  })

  it('a lost connection is told in words on every step of ordering and paying', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    const address = { name: 'A', phone: '1', line: 'l', city: 'c', pincode: '531001', state: 's' }
    const proof = { razorpay_payment_id: 'pay_1', razorpay_signature: 'abc' }
    for (const request of [
      () => fetchOrder(7),
      () => startPayment(7), () => confirmPayment(9, proof),
    ]) await expect(request()).rejects.toThrow('We could not reach the shop.')
    // Trying this one again could place a second order.
    await expect(createOrder({ items: [], address })).rejects.toThrow('your order may already be placed')
  })

  it('startPayment tells an order that must be placed again from one that can be retried', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(400, { detail: 'Please place it again.' }))
    await expect(startPayment(7)).rejects.toBeInstanceOf(OrderNotPayableError)
    fetchMock.mockResolvedValue(jsonResponse(503, { detail: 'Try again in a minute.' }))
    const retry = await startPayment(7).catch((err: unknown) => err)
    expect(retry).not.toBeInstanceOf(OrderNotPayableError)
    expect(retry).toEqual(new Error('Try again in a minute.'))
  })

  it('asks for the next page of orders with the marker of the last one', async () => {
    setToken('tok')
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockImplementation(async () => jsonResponse(200, { results: [], next_before: null }))
    await fetchOrderHistory()
    await fetchOrderHistory(41)
    expect(fetchMock.mock.calls.map(([url]) => url))
      .toEqual(['/api/order-history/', '/api/order-history/?before=41'])
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Token tok' })
  })

  it('tells a lost sign-in from an order that is not theirs', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(401, { detail: 'Invalid token.' }))
    for (const read of [fetchOrderPayment, fetchOrder, fetchTracking, () => fetchOrderHistory()]) {
      setToken('expired')
      await expect(read(7)).rejects.toBeInstanceOf(SignedOutError)
      expect(getToken()).toBeNull()
    }
    fetchMock.mockResolvedValue(jsonResponse(404, { detail: 'Order not found.' }))
    await expect(fetchOrderPayment(7)).rejects.toThrow('Order not found.')
  })
})
