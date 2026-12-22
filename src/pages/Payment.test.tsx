import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createOrder, fetchOrder, fetchPaymentOptions, type Order } from '../api/client'
import { CartProvider } from '../cart/CartContext'
import { payForOrder } from '../payments/payForOrder'
import { CheckoutRevamp } from './CheckoutRevamp'
import { ConfirmationRevamp } from './ConfirmationRevamp'

// Paying online: what checkout and the order page show before, after and without a payment.

vi.mock('../api/client', async () => ({
  ...await vi.importActual<typeof import('../api/client')>('../api/client'),
  getToken: vi.fn(() => 'signed-in'),
  createOrder: vi.fn(),
  fetchOrder: vi.fn(),
  fetchCertificate: vi.fn(async () => { throw new Error('No certificate.') }),
  fetchPaymentOptions: vi.fn(),
}))
vi.mock('../payments/payForOrder', () => ({ payForOrder: vi.fn() }))

const placed: Order = {
  id: 7, code: 'VAJ-0007', status: 'PENDING', status_display: 'To pack', payment_method: 'UPI',
  ship_name: 'Test Customer', ship_city: 'Vizag', ship_state: 'Andhra Pradesh',
  subtotal: '360.00', discount: '0.00', shipping: '49.00', tax: '18.00', total: '427.00',
  coupon_code: '', reserved_kg: '1.00', created_at: '2026-01-01T00:00:00Z', items: [],
  payment_due_at: null,
}
const unpaid: Order = {
  ...placed, status_display: 'Awaiting payment', payment_due_at: '2026-01-01T00:45:00Z',
}

const host = (path: string) => render(
  <CartProvider>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/checkout" element={<CheckoutRevamp />} />
        <Route path="/order/:id" element={<ConfirmationRevamp />} />
      </Routes>
    </MemoryRouter>
  </CartProvider>,
)

async function reachPaymentStep(user: ReturnType<typeof userEvent.setup>) {
  host('/checkout')
  await user.type(screen.getByLabelText('Full name'), 'Test Customer')
  await user.type(screen.getByLabelText('Phone'), '+919000000001')
  await user.type(screen.getByLabelText('Address'), '1 Test Street')
  await user.type(screen.getByLabelText('City'), 'Testpur')
  await user.type(screen.getByLabelText('Pincode'), '531001')
  await user.click(screen.getByRole('button', { name: 'Continue to payment' }))
}

beforeEach(() => {
  vi.mocked(createOrder).mockReset().mockResolvedValue(unpaid)
  vi.mocked(payForOrder).mockReset().mockResolvedValue(undefined)
  vi.mocked(fetchOrder).mockReset().mockResolvedValue(placed)
  vi.mocked(fetchPaymentOptions).mockReset().mockResolvedValue({ is_online_available: true })
  localStorage.setItem('jaggery_cart', JSON.stringify([{
    variantId: 3, name: 'Bellam Block', sku: 'BLK', price: '180.00',
    packSizeGrams: 500, formDisplay: 'Block', quantity: 2, gstRate: '5.00',
  }]))
})

describe('checkout', () => {
  it('keeps the bag after an unfinished payment and pays the same order again', async () => {
    const user = userEvent.setup()
    vi.mocked(payForOrder).mockRejectedValueOnce(new Error('The payment was not finished.'))
    await reachPaymentStep(user)
    await user.click(screen.getByRole('button', { name: 'Review order' }))
    await user.click(screen.getByRole('button', { name: /Pay securely/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The payment was not finished.')
    expect(JSON.parse(localStorage.getItem('jaggery_cart') ?? '[]')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Pay securely · ₹427' }))
    expect(await screen.findByRole('heading', { name: 'VAJ-0007' })).toBeInTheDocument()
    expect(createOrder).toHaveBeenCalledOnce()
    expect(payForOrder).toHaveBeenCalledTimes(2)
    expect(payForOrder).toHaveBeenLastCalledWith(unpaid)
    expect(JSON.parse(localStorage.getItem('jaggery_cart') ?? '[]')).toHaveLength(0)
  })

  it('offers only cash on delivery, and says why, when online payment is not available', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchPaymentOptions).mockResolvedValue({ is_online_available: false })
    vi.mocked(createOrder).mockResolvedValue({ ...placed, payment_method: 'COD' })
    await reachPaymentStep(user)

    expect(await screen.findByText(
      'Online payment is not available right now. You can order with cash on delivery.',
    )).toBeInTheDocument()
    for (const name of [/^UPI/, /^Card/, /^Net banking/]) {
      expect(screen.getByRole('radio', { name })).toBeDisabled()
    }
    expect(screen.getByRole('radio', { name: /Cash on delivery/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Review order' }))
    await user.click(screen.getByRole('button', { name: /Place COD order/ }))
    expect(createOrder).toHaveBeenCalledWith(expect.objectContaining({ payment_method: 'COD' }))
  })
})

describe('the order page', () => {
  it('never calls an unpaid order confirmed, and lets the customer pay it', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrder).mockResolvedValueOnce(unpaid)
    host('/order/7')

    expect(await screen.findByText('Payment not finished')).toBeInTheDocument()
    expect(screen.queryByText('Order confirmed')).not.toBeInTheDocument()
    expect(screen.queryByText('Total paid')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pay now · ₹427.00' }))
    expect(payForOrder).toHaveBeenCalledWith(unpaid)
    expect(await screen.findByText('Order confirmed')).toBeInTheDocument()
  })

  it('keeps the order payable when that payment fails too', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrder).mockResolvedValue(unpaid)
    vi.mocked(payForOrder).mockRejectedValue(new Error('Declined by the bank.'))
    host('/order/7')
    await user.click(await screen.findByRole('button', { name: /Pay now/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Declined by the bank.')
    expect(screen.getByRole('button', { name: /Pay now/ })).toBeEnabled()
  })

  it('says a cancelled order is cancelled', async () => {
    vi.mocked(fetchOrder).mockResolvedValue({ ...placed, status: 'CANCELLED' })
    host('/order/7')
    expect(await screen.findByText('Order cancelled')).toBeInTheDocument()
    expect(screen.queryByText('Order confirmed')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Pay now/ })).not.toBeInTheDocument()
  })
})
