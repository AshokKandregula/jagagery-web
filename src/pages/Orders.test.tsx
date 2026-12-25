import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchOrderHistory, getToken, SignedOutError, type OrderHistoryRow } from '../api/client'
import { payForOrder } from '../payments/payForOrder'
import { Orders } from './Orders'

vi.mock('../api/client', async () => ({
  ...await vi.importActual<typeof import('../api/client')>('../api/client'),
  getToken: vi.fn(),
  fetchOrderHistory: vi.fn(),
}))
vi.mock('../payments/payForOrder', () => ({ payForOrder: vi.fn() }))

const paid: OrderHistoryRow = {
  id: 7, code: 'VAJ-0007', created_at: '2026-12-24T09:40:00Z', status: 'SHIPPED', status_display: 'Shipped',
  payment_method: 'UPI', payment_due_at: null, payment_state: 'PAID', payment_state_display: 'Paid',
  amount: '427.00',
  products: [
    { name: 'Bellam Block', form: 'BLOCK', form_display: 'Block', pack_size_grams: 500, quantity: 2 },
    { name: 'Bellam Powder', form: 'POWDER', form_display: 'Powder', pack_size_grams: 400, quantity: 1 },
  ],
}
const unpaid: OrderHistoryRow = {
  ...paid, id: 8, code: 'VAJ-0008', status: 'PENDING', status_display: 'Awaiting payment',
  payment_due_at: '2026-12-24T10:25:00Z', payment_state: 'AWAITING_PAYMENT', payment_state_display: 'Not paid yet',
}

const host = () => render(
  <MemoryRouter initialEntries={['/orders']}>
    <Routes>
      <Route path="/orders" element={<Orders />} />
      <Route path="/order/:id" element={<p>Thank-you page</p>} />
    </Routes>
  </MemoryRouter>,
)
const row = (code: string) => screen.findByRole('article', { name: code })

beforeEach(() => {
  vi.mocked(getToken).mockReset().mockReturnValue('signed-in')
  vi.mocked(payForOrder).mockReset().mockResolvedValue(undefined)
  vi.mocked(fetchOrderHistory).mockReset().mockResolvedValue({ results: [paid], next_before: null })
})

describe('<Orders>', () => {
  it('shows number, date, products, amount and status of each order', async () => {
    host()
    expect(screen.getByRole('status')).toHaveTextContent('Loading your orders…')
    const order = within(await row('VAJ-0007'))
    expect(order.getByText('24 Dec 2026, 3:10 pm')).toBeInTheDocument()
    expect(order.getByText('Bellam Block · Block 500g × 2')).toBeInTheDocument()
    expect(order.getByText('Bellam Powder · Powder 400g × 1')).toBeInTheDocument()
    expect(order.getByText('₹427.00')).toBeInTheDocument()
    expect(order.getByText('Shipped')).toBeInTheDocument()
    expect(order.getByText('Paid')).toBeInTheDocument()
    expect(order.getByRole('link', { name: 'Details of order VAJ-0007' })).toHaveAttribute('href', '/orders/7')
    expect(order.queryByRole('button', { name: /Pay now/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show older orders' })).not.toBeInTheDocument()
  })

  it('pays an unpaid order from its row and opens its page', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderHistory).mockResolvedValue({ results: [unpaid], next_before: null })
    host()
    const order = within(await row('VAJ-0008'))
    expect(order.getByText('Not paid yet')).toBeInTheDocument()
    await user.click(order.getByRole('button', { name: 'Pay now · ₹427.00' }))
    expect(payForOrder).toHaveBeenCalledWith(unpaid)
    expect(await screen.findByText('Thank-you page')).toBeInTheDocument()
  })

  it('takes one payment however often the button is pressed', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderHistory).mockResolvedValue({ results: [unpaid], next_before: null })
    vi.mocked(payForOrder).mockReturnValue(new Promise(() => {}))
    host()
    await user.click(await screen.findByRole('button', { name: /Pay now/ }))
    const waiting = screen.getByRole('button', { name: 'Waiting for the payment…' })
    await user.click(waiting)
    expect(waiting).toBeDisabled()
    expect(payForOrder).toHaveBeenCalledOnce()
  })

  it('stops asking for money that a bank holds after a try, and keeps the message', async () => {
    const user = userEvent.setup()
    vi.mocked(payForOrder).mockRejectedValue(new Error('Your bank has not confirmed this payment yet.'))
    vi.mocked(fetchOrderHistory)
      .mockResolvedValueOnce({ results: [unpaid, paid], next_before: null })
      .mockResolvedValueOnce({
        results: [{
          ...unpaid, payment_state: 'CHECKING_PAYMENT', payment_state_display: 'Your payment is being checked',
        }, paid],
        next_before: null,
      })
    host()
    await user.click(await screen.findByRole('button', { name: /Pay now/ }))
    expect(await screen.findByText('Your payment is being checked')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Your bank has not confirmed this payment yet.')
    expect(screen.queryByRole('button', { name: /Pay now/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(fetchOrderHistory).toHaveBeenLastCalledWith(9)
  })

  it('says why a payment did not work and can try again', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderHistory).mockResolvedValue({ results: [unpaid], next_before: null })
    vi.mocked(payForOrder).mockRejectedValue(new Error('The payment was not finished.'))
    host()
    await user.click(await screen.findByRole('button', { name: /Pay now/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The payment was not finished.')
    await waitFor(() => expect(screen.getByRole('button', { name: /Pay now/ })).toBeEnabled())
  })

  it.each(['CHECKING_PAYMENT', 'PAYMENT_EXPIRED', 'NOT_PAID', 'DUE_ON_DELIVERY'] as const)(
    'offers no payment when the server says %s', async (state) => {
      vi.mocked(fetchOrderHistory).mockResolvedValue({
        results: [{ ...unpaid, payment_state: state, payment_state_display: 'Some words' }], next_before: null,
      })
      host()
      expect(within(await row('VAJ-0008')).getByText('Some words')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Pay now/ })).not.toBeInTheDocument()
    },
  )

  it('asks for a sign-in when that is why the payment failed', async () => {
    const user = userEvent.setup()
    vi.mocked(payForOrder).mockRejectedValue(new Error('Invalid token.'))
    vi.mocked(fetchOrderHistory)
      .mockResolvedValueOnce({ results: [unpaid], next_before: null })
      .mockRejectedValueOnce(new SignedOutError('Please sign in to see your orders.'))
    host()
    await user.click(await screen.findByRole('button', { name: /Pay now/ }))
    expect(await screen.findByRole('link', { name: 'Sign in with phone' })).toBeInTheDocument()
  })

  it('takes the old message away while paying again', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderHistory).mockResolvedValue({ results: [unpaid], next_before: null })
    vi.mocked(payForOrder).mockRejectedValueOnce(new Error('Declined.')).mockReturnValueOnce(new Promise(() => {}))
    host()
    await user.click(await screen.findByRole('button', { name: /Pay now/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Declined.')
    await waitFor(() => expect(screen.getByRole('button', { name: /Pay now/ })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: /Pay now/ }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('adds older orders under the ones already shown', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderHistory).mockResolvedValueOnce({ results: [unpaid], next_before: 8 })
    host()
    await user.click(await screen.findByRole('button', { name: 'Show older orders' }))
    await row('VAJ-0007')
    expect(fetchOrderHistory).toHaveBeenLastCalledWith(8)
    expect(screen.getAllByRole('article').map((order) => order.getAttribute('aria-label')))
      .toEqual(['VAJ-0008', 'VAJ-0007'])
    expect(screen.queryByRole('button', { name: 'Show older orders' })).not.toBeInTheDocument()
  })

  it('asks for a page once however often the button is pressed', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderHistory)
      .mockResolvedValueOnce({ results: [unpaid], next_before: 8 })
      .mockReturnValueOnce(new Promise(() => {}))
    host()
    await user.click(await screen.findByRole('button', { name: 'Show older orders' }))
    await user.click(screen.getByRole('button', { name: 'Loading…' }))
    expect(fetchOrderHistory).toHaveBeenCalledTimes(2)
  })

  it('keeps the orders it has when older ones fail to load, and tries again', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderHistory)
      .mockResolvedValueOnce({ results: [unpaid], next_before: 8 })
      .mockRejectedValueOnce(new Error('We could not reach the shop.'))
    host()
    await user.click(await screen.findByRole('button', { name: 'Show older orders' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not reach the shop.')
    expect(await row('VAJ-0008')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show older orders' }))
    expect(await row('VAJ-0007')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says there are no orders yet', async () => {
    vi.mocked(fetchOrderHistory).mockResolvedValue({ results: [], next_before: null })
    host()
    expect(await screen.findByRole('heading', { name: 'No orders yet.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Shop this harvest' })).toHaveAttribute('href', '/shop')
    // Not every order gets a parcel, and not every lot has a certificate.
    expect(screen.getByText('Your orders will be here, each with its price and status.')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/certificate|parcel/i)
  })

  it('shows a failed load and not an empty list, and tries again', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderHistory).mockRejectedValueOnce(new Error('Could not load your orders.'))
    host()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your orders.')
    expect(screen.queryByText('No orders yet.')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await row('VAJ-0007')).toBeInTheDocument()
  })

  it('asks a signed-out customer to sign in, without a request', () => {
    vi.mocked(getToken).mockReturnValue(null)
    host()
    expect(screen.getByRole('heading', { name: 'Sign in to see your orders.' })).toBeInTheDocument()
    expect(fetchOrderHistory).not.toHaveBeenCalled()
  })

  it('asks for a new sign-in when the old one is no longer valid', async () => {
    vi.mocked(fetchOrderHistory).mockRejectedValue(new SignedOutError('Please sign in to see your orders.'))
    host()
    expect(await screen.findByRole('link', { name: 'Sign in with phone' })).toHaveAttribute('href', '/account')
  })
})
