import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getToken, requestOtp, setToken, verifyOtp } from '../api/client'
import { AccountRevamp } from './AccountRevamp'

vi.mock('../api/client', async () => ({
  ...await vi.importActual<typeof import('../api/client')>('../api/client'),
  getToken: vi.fn(),
  setToken: vi.fn(),
  requestOtp: vi.fn(),
  verifyOtp: vi.fn(),
}))

const host = (state?: unknown) => render(
  <MemoryRouter initialEntries={[{ pathname: '/account', state }]}>
    <Routes>
      <Route path="/account" element={<AccountRevamp />} />
      <Route path="/orders" element={<p>Orders page</p>} />
      <Route path="/checkout" element={<p>Checkout page</p>} />
    </Routes>
  </MemoryRouter>,
)

async function signIn() {
  const user = userEvent.setup()
  await user.type(screen.getByRole('textbox', { name: 'Phone number' }), '9000000001')
  await user.click(screen.getByRole('button', { name: 'Send secure code' }))
  await user.type(await screen.findByRole('textbox', { name: 'Code' }), '123456')
  await user.click(screen.getByRole('checkbox', { name: /order fulfilment/ }))
  await user.click(screen.getByRole('button', { name: 'Verify & continue' }))
}

beforeEach(() => {
  vi.mocked(getToken).mockReset().mockReturnValue(null)
  vi.mocked(setToken).mockReset()
  vi.mocked(requestOtp).mockReset().mockResolvedValue(undefined)
  vi.mocked(verifyOtp).mockReset().mockResolvedValue({
    token: 'fake', customer: { id: 1, phone: '+919000000001', name: '' },
  })
})

describe('<AccountRevamp>', () => {
  it('leads a signed-in customer to their orders', async () => {
    vi.mocked(getToken).mockReturnValue('signed-in')
    host()
    expect(screen.getByRole('link', { name: 'Your orders' })).toHaveAttribute('href', '/orders')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Use another number' }))
    expect(screen.getByRole('textbox', { name: 'Phone number' })).toBeInTheDocument()
  })

  it('goes back to the orders after a sign-in that started there', async () => {
    // The old sign-in is still stored but no longer valid: the form must show at once.
    vi.mocked(getToken).mockReturnValue('expired')
    host({ next: '/orders' })
    await signIn()
    expect(await screen.findByText('Orders page')).toBeInTheDocument()
  })

  it('goes to checkout after any other sign-in', async () => {
    host()
    await signIn()
    expect(await screen.findByText('Checkout page')).toBeInTheDocument()
  })
})
