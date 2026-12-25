import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearToken, confirmPayment, ConnectionError, createOrder, fetchMe, fetchOffers, fetchOrder, fetchOrderHistory,
  fetchOrderPayment, fetchPaymentOptions, fetchSeller, fetchTracking, getToken, OrderNotPayableError, requestOtp, setToken,
  SignedOutError, SignInLimitError, signOut, startPayment, verifyOtp,
} from './client'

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

  it('requestOtp says when another code can be asked for', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    fetchMock.mockResolvedValue(jsonResponse(201, { detail: 'OTP sent.', expires_in: 300, resend_in: 45 }))
    await expect(requestOtp('+919845022319')).resolves.toBe(45)
    // A server from before the limits does not say it.
    fetchMock.mockResolvedValue(jsonResponse(201, { detail: 'OTP sent.', expires_in: 300 }))
    await expect(requestOtp('+919845022319')).resolves.toBe(30)
  })

  it('requestOtp turns a limit into the words and the seconds left', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(429, { detail: 'Too many codes for this number.', retry_after: 1800 }),
    )
    const refusal: unknown = await requestOtp('+919845022319').catch((reason: unknown) => reason)
    expect(refusal).toBeInstanceOf(SignInLimitError)
    expect(refusal).toMatchObject({ message: 'Too many codes for this number.', retryAfter: 1800 })
  })

  it('requestOtp has its own words for a 429 that is not from the shop', async () => {
    const notJson = { ok: false, status: 429, json: async () => { throw new SyntaxError('<html>') } }
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(notJson as unknown as Response)
    await expect(requestOtp('+919845022319')).rejects.toMatchObject({
      message: 'Could not send the code. Please try again later.', retryAfter: 30,
    })
  })

  it('verifyOtp passes on why the server refused the code', async () => {
    const detail = 'That code is not right. You have 3 tries left.'
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(400, { detail }))
    await expect(verifyOtp('+919845022319', '123456', true, false)).rejects.toThrow(detail)
  })

  it('requestOtp says so when codes cannot be sent, or the shop cannot be reached', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    fetchMock.mockResolvedValue(jsonResponse(503, { detail: 'We cannot send sign-in codes right now.' }))
    await expect(requestOtp('+919845022319')).rejects.toThrow('We cannot send sign-in codes right now.')
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(requestOtp('+919845022319')).rejects.toBeInstanceOf(ConnectionError)
  })

  it('signOut ends the session on the server with its token', async () => {
    setToken('tok-123')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 204 } as Response)
    await signOut()
    const [url, init] = fetchMock.mock.calls[0]
    expect([url, init?.method]).toEqual(['/api/auth/sign-out/', 'POST'])
    expect((init?.headers as Record<string, string>).Authorization).toBe('Token tok-123')
  })

  it('signOut forgets the session here before the server answers', () => {
    setToken('tok-123')
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}))
    void signOut()
    expect(getToken()).toBeNull()
  })

  it('signOut does not wait for ever', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 204 } as Response)
    await signOut()
    expect(timeout).toHaveBeenCalledWith(10_000)
    expect(fetchMock.mock.calls[0][1]?.signal).toBe(timeout.mock.results[0].value)
  })

  it('signOut accepts a session that had already ended, and nothing else', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(401, {}))
    await expect(signOut()).resolves.toBeUndefined()
    fetchMock.mockResolvedValue(jsonResponse(500, {}))
    await expect(signOut()).rejects.toThrow('Could not sign out.')
  })

  it('fetchMe tells an ended session from another failure', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(401, {}))
    await expect(fetchMe()).rejects.toBeInstanceOf(SignedOutError)
    fetchMock.mockResolvedValue(jsonResponse(500, {}))
    await expect(fetchMe()).rejects.toThrow('Could not load your account.')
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

  it('fetchSeller reads the shop facts, and gives words when it cannot', async () => {
    const facts = { packer_name: 'Test Packer' }
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(200, facts))
    expect(await fetchSeller()).toEqual(facts)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/seller/')

    fetchMock.mockResolvedValue(jsonResponse(500, {}))
    await expect(fetchSeller()).rejects.toThrow('We could not load the packer’s details.')
    fetchMock.mockResolvedValue(new Response('<html>', { status: 200 }))
    await expect(fetchSeller()).rejects.toThrow('We could not load the packer’s details.')
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(fetchSeller()).rejects.toThrow('We could not load the packer’s details.')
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

  it('says why an order cannot be paid when the reason is a field error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(400, { order: ['This order was cancelled.'] }))
    await expect(startPayment(7)).rejects.toEqual(new OrderNotPayableError('This order was cancelled.'))
  })

  it.each([
    ['an HTML error page', '<!doctype html><h1>Server Error (500)</h1>'],
    ['an empty body', ''],
  ])('keeps the fallback text for %s', async (_case, body) => {
    expect(await checkoutError(new Response(body, { status: 500 }))).toEqual(new Error('Checkout failed.'))
  })
})
