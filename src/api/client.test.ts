import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, createOrder, requestOtp, setToken, verifyOtp } from './client'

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
