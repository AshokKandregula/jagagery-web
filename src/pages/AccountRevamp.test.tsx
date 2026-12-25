import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearToken, ConnectionError, fetchMe, getToken, requestOtp, setToken, SignedOutError, SignInLimitError, signOut, verifyOtp,
} from '../api/client'
import { AccountRevamp } from './AccountRevamp'

vi.mock('../api/client', async () => ({
  ...await vi.importActual<typeof import('../api/client')>('../api/client'),
  requestOtp: vi.fn(),
  verifyOtp: vi.fn(),
  fetchMe: vi.fn(),
  signOut: vi.fn(),
}))

const customer = { id: 1, phone: '+919000000001', name: '' }

/** Runs the promises that are waiting, and the clock for this long. */
const pass = (milliseconds = 0) => act(() => vi.advanceTimersByTimeAsync(milliseconds))

async function open(state?: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/account', state }]}>
      <Routes>
        <Route path="/account" element={<AccountRevamp />} />
        <Route path="/orders" element={<h1>Orders page</h1>} />
        <Route path="/checkout" element={<h1>Checkout page</h1>} />
      </Routes>
    </MemoryRouter>,
  )
  await pass()
}

async function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
  await pass()
}

const type = (label: string, value: string) => (
  fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value } })
)

async function askForCode(phone = '9000000001', state?: unknown) {
  await open(state)
  type('Phone number', phone)
  await click('Send secure code')
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.mocked(requestOtp).mockReset().mockResolvedValue(30)
  vi.mocked(verifyOtp).mockReset().mockResolvedValue({ token: 'tok', customer })
  vi.mocked(fetchMe).mockReset().mockResolvedValue(customer)
  vi.mocked(signOut).mockReset().mockImplementation(async () => clearToken())
})
afterEach(() => { vi.useRealTimers() })

describe('signing in with a code', () => {
  it('counts down the seconds the server gave before a new code can be asked for', async () => {
    vi.mocked(requestOtp).mockResolvedValue(75)
    await askForCode()
    expect(screen.getByRole('button', { name: 'Resend in 1:15' })).toBeDisabled()
    await pass(70_000)
    expect(screen.getByRole('button', { name: 'Resend in 0:05' })).toBeDisabled()
    await pass(5_000)
    expect(screen.getByRole('button', { name: 'Resend code' })).toBeEnabled()
  })

  it('keeps the right time when the tab slept, as it does while the message is read', async () => {
    await askForCode()
    vi.setSystemTime(Date.now() + 29_000)
    await pass(1_000)
    expect(screen.getByRole('button', { name: 'Resend code' })).toBeEnabled()
  })

  it('shows a limit in the server\'s words with the time left', async () => {
    vi.mocked(requestOtp).mockRejectedValue(new SignInLimitError('Too many codes for this number.', 90))
    await askForCode()
    expect(screen.getByRole('alert')).toHaveTextContent('Too many codes for this number.')
    expect(screen.getByRole('button', { name: 'New code in 1:30' })).toBeDisabled()
    // The limit is for that number, so another number can try.
    type('Phone number', '9000000002')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send secure code' })).toBeEnabled()
  })

  it('refuses a number that is no Indian mobile number before asking the server', async () => {
    await askForCode('5000000001')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a 10-digit Indian mobile number.')
    expect(requestOtp).not.toHaveBeenCalled()
  })

  it('takes a number typed with its country code', async () => {
    await askForCode('+919000000001')
    expect(requestOtp).toHaveBeenCalledWith('+919000000001')
  })

  it('keeps to the number the code went to, even if the field changed while it was sent', async () => {
    let sent = (_wait: number) => {}
    vi.mocked(requestOtp).mockReturnValueOnce(new Promise((resolve) => { sent = resolve }))
    await askForCode()
    type('Phone number', '9000000002')
    sent(0)
    await pass()
    expect(screen.getByText('Code sent to +919000000001')).toBeInTheDocument()
    await click('Resend code')
    expect(requestOtp).toHaveBeenLastCalledWith('+919000000001')
    type('Code', '123456')
    fireEvent.click(screen.getByRole('checkbox', { name: /order fulfilment/ }))
    await click('Verify & continue')
    expect(verifyOtp).toHaveBeenCalledWith('+919000000001', '123456', true, false)
  })

  it('goes back to a code that still works when no new one can be sent', async () => {
    await askForCode()
    await click('Use another number')
    vi.mocked(requestOtp).mockRejectedValue(new SignInLimitError('Too many codes for this number.', 90))
    await click('Send secure code')
    expect(screen.getByRole('alert')).toHaveTextContent('Too many codes for this number.')
    expect(screen.getByRole('textbox', { name: 'Code' })).toBeInTheDocument()
  })

  it.each([
    'That code is not right. You have 3 tries left.',
    'Too many wrong tries. Ask for a new code.',
    'This code has expired. Ask for a new one.',
  ])('shows "%s" and stays on the code', async (words) => {
    vi.mocked(verifyOtp).mockRejectedValue(new Error(words))
    await askForCode()
    type('Code', '123456')
    fireEvent.click(screen.getByRole('checkbox', { name: /order fulfilment/ }))
    await click('Verify & continue')
    expect(screen.getByRole('alert')).toHaveTextContent(words)
    expect(getToken()).toBeNull()
  })

  it('empties the code when a new one is sent, because the old one no longer works', async () => {
    await askForCode()
    type('Code', '123456')
    await pass(30_000)
    screen.getByRole('button', { name: 'Resend code' }).focus()
    await click('Resend code')
    expect(screen.getByRole('textbox', { name: 'Code' })).toHaveValue('')
    expect(screen.getByRole('textbox', { name: 'Code' })).toHaveFocus()
  })

  it('goes back to the orders after a sign-in that started there', async () => {
    await askForCode('9000000001', { next: '/orders' })
    type('Code', '123456')
    fireEvent.click(screen.getByRole('checkbox', { name: /order fulfilment/ }))
    await click('Verify & continue')
    expect(screen.getByRole('heading', { name: 'Orders page' })).toBeInTheDocument()
  })

  it('keeps the session and goes to checkout', async () => {
    await askForCode()
    type('Code', '123456')
    fireEvent.click(screen.getByRole('checkbox', { name: /order fulfilment/ }))
    await click('Verify & continue')
    expect(verifyOtp).toHaveBeenCalledWith('+919000000001', '123456', true, false)
    expect(getToken()).toBe('tok')
    expect(screen.getByRole('heading', { name: 'Checkout page' })).toBeInTheDocument()
  })
})

describe('a signed-in customer', () => {
  beforeEach(() => setToken('tok'))

  it('is led to their orders', async () => {
    await open()
    expect(screen.getByRole('link', { name: 'Your orders' })).toHaveAttribute('href', '/orders')
  })

  it('sees who is signed in and can sign out', async () => {
    await open()
    expect(screen.getByRole('heading', { name: 'You are signed in' })).toBeInTheDocument()
    expect(screen.getByText('+919000000001')).toBeInTheDocument()
    await click('Sign out')
    expect(signOut).toHaveBeenCalledOnce()
    expect(getToken()).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Phone number' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('is signed out here, and told so, when the shop cannot be reached', async () => {
    vi.mocked(signOut).mockImplementation(async () => {
      clearToken()
      throw new ConnectionError('offline')
    })
    await open()
    await click('Sign out')
    expect(getToken()).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'You are signed out on this device, but the shop did not confirm that the session has ended.',
    )
  })

  it('is asked to sign in again when the server ended the session', async () => {
    vi.mocked(fetchMe).mockRejectedValue(new SignedOutError('Your session has ended. Please sign in again.'))
    await open()
    expect(getToken()).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has ended.')
    expect(screen.getByRole('textbox', { name: 'Phone number' })).toBeInTheDocument()
  })

  it('can load the account again after a failure, and stays signed in', async () => {
    vi.mocked(fetchMe).mockRejectedValueOnce(new Error('Could not load your account.'))
    await open()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load your account.')
    expect(getToken()).toBe('tok')
    await click('Try again')
    expect(screen.getByText('+919000000001')).toBeInTheDocument()
  })
})
