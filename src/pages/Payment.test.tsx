import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createOrder, fetchOrder, fetchOrderPayment, fetchPaymentOptions, OrderNotPayableError,
  type Order, type OrderPayment,
} from '../api/client'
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
  fetchOrderPayment: vi.fn(),
  fetchCertificate: vi.fn(async () => { throw new Error('No certificate.') }),
  fetchPaymentOptions: vi.fn(),
}))
vi.mock('../payments/payForOrder', () => ({ payForOrder: vi.fn() }))

const placed: Order = {
  id: 7, code: 'VAJ-0007', status: 'PENDING', status_display: 'To pack', payment_method: 'UPI',
  ship_name: 'Test Customer', ship_phone: '+919000000001', ship_line: '1 Test Street',
  ship_city: 'Vizag', ship_pincode: '531001', ship_state: 'Andhra Pradesh',
  subtotal: '360.00', discount: '0.00', shipping: '49.00', tax: '18.00', total: '427.00',
  coupon_code: '', reserved_kg: '1.00', created_at: '2026-01-01T00:00:00Z',
  items: [{
    id: 1, variant: 3, variant_sku: 'BLK', product_name: 'Bellam Block', form: 'BLOCK',
    pack_size_grams: 500, lot_code: null, quantity: 2, unit_price: '180.00', line_total: '360.00',
  }],
  payment_due_at: null,
}
const unpaid: Order = {
  ...placed, status_display: 'Awaiting payment', payment_due_at: '2026-01-01T00:45:00Z',
}

const paid: OrderPayment = {
  payment_state: 'PAID', payment_state_display: 'Paid', amount: '427.00', handling_fee: '0.00',
  paid_at: '2026-01-01T00:02:00Z', reference: 'pay_1', refunds: [],
}
const cash: OrderPayment = {
  payment_state: 'DUE_ON_DELIVERY', payment_state_display: 'To pay in cash on delivery',
  amount: '452.00', handling_fee: '25.00', paid_at: null, reference: '', refunds: [],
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
  vi.mocked(fetchOrderPayment).mockReset().mockResolvedValue(paid)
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

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The payment was not finished.')
    expect(alert).toHaveFocus()
    expect(screen.getByRole('link', { name: 'Open order VAJ-0007' })).toHaveAttribute('href', '/order/7')

    // The order is placed: changing the address or the method here would not reach it.
    await user.click(screen.getByRole('button', { name: '← Change payment' }))
    expect(screen.getByText(/Order VAJ-0007 is already placed/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '← Change address' })).not.toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Cash on delivery/ })).toBeDisabled()
    expect(screen.getByLabelText(/Harvest code/)).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Review order' }))
    expect(JSON.parse(localStorage.getItem('jaggery_cart') ?? '[]')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Pay securely · ₹427' }))
    expect(await screen.findByRole('heading', { name: 'VAJ-0007' })).toBeInTheDocument()
    expect(createOrder).toHaveBeenCalledOnce()
    expect(payForOrder).toHaveBeenCalledTimes(2)
    expect(payForOrder).toHaveBeenLastCalledWith(unpaid)
    expect(JSON.parse(localStorage.getItem('jaggery_cart') ?? '[]')).toHaveLength(0)
  })

  it('lets the customer place the order again when the server will never take its payment', async () => {
    const user = userEvent.setup()
    vi.mocked(payForOrder).mockRejectedValueOnce(new OrderNotPayableError('Please place it again.'))
    await reachPaymentStep(user)
    await user.click(screen.getByRole('button', { name: 'Review order' }))
    await user.click(screen.getByRole('button', { name: /Pay securely/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Please place it again.')
    await user.click(screen.getByRole('radio', { name: /Cash on delivery/ }))
    await user.click(screen.getByRole('button', { name: 'Review order' }))
    await user.click(screen.getByRole('button', { name: /Place COD order/ }))
    await screen.findByRole('heading', { name: 'VAJ-0007' })
    expect(createOrder).toHaveBeenCalledTimes(2)
    expect(createOrder).toHaveBeenLastCalledWith(expect.objectContaining({ payment_method: 'COD' }))
  })

  it('cannot be paid twice at once', async () => {
    const user = userEvent.setup()
    vi.mocked(payForOrder).mockReturnValue(new Promise(() => {}))
    await reachPaymentStep(user)
    await user.click(screen.getByRole('button', { name: 'Review order' }))
    await user.click(screen.getByRole('button', { name: /Pay securely/ }))
    expect(await screen.findByRole('button', { name: 'Waiting for the payment…' })).toBeDisabled()
  })

  it('keeps offering online payment when the options cannot be read', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchPaymentOptions).mockRejectedValue(new Error('down'))
    await reachPaymentStep(user)
    expect(screen.getByRole('radio', { name: /^UPI/ })).toBeEnabled()
  })

  it('goes back to the choice of payment when it learns late that only cash works', async () => {
    const user = userEvent.setup()
    let answer: (options: { is_online_available: boolean }) => void = () => {}
    vi.mocked(fetchPaymentOptions).mockReturnValue(new Promise((resolve) => { answer = resolve }))
    await reachPaymentStep(user)
    await user.click(screen.getByRole('button', { name: 'Review order' }))
    answer({ is_online_available: false })
    expect(await screen.findByText(/Online payment is not available right now/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Place COD order/ })).not.toBeInTheDocument()
  })

  it('adds no cash fee to a placed online order when online payment goes away', async () => {
    const user = userEvent.setup()
    let answer: (options: { is_online_available: boolean }) => void = () => {}
    vi.mocked(fetchPaymentOptions).mockReturnValue(new Promise((resolve) => { answer = resolve }))
    vi.mocked(payForOrder).mockRejectedValue(new Error('The payment was not finished.'))
    await reachPaymentStep(user)
    await user.click(screen.getByRole('button', { name: 'Review order' }))
    await user.click(screen.getByRole('button', { name: /Pay securely/ }))
    await screen.findByRole('alert')

    answer({ is_online_available: false })
    await user.click(await screen.findByRole('button', { name: 'Review order' }))

    expect(screen.queryByText('Cash handling fee')).not.toBeInTheDocument()
    expect(screen.getByText('Order total').parentElement).toHaveTextContent('₹427.00')
    expect(screen.getByRole('button', { name: 'Pay securely · ₹427' })).toBeInTheDocument()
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
    expect(screen.getByText('Cash handling fee').parentElement).toHaveTextContent('₹25')
    expect(screen.getByText('Preview total').parentElement).toHaveTextContent('₹452')
    await user.click(screen.getByRole('button', { name: 'Place COD order · ₹452' }))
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
    // The bag was this order: left full, it would be bought twice.
    expect(JSON.parse(localStorage.getItem('jaggery_cart') ?? '[]')).toHaveLength(0)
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

  it('turns into the cancelled page when the order ran out of time meanwhile', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrder).mockResolvedValueOnce(unpaid).mockResolvedValue({ ...placed, status: 'CANCELLED' })
    vi.mocked(payForOrder).mockRejectedValue(new OrderNotPayableError('Please place it again.'))
    host('/order/7')
    await user.click(await screen.findByRole('button', { name: /Pay now/ }))
    expect(await screen.findByText('Order cancelled')).toBeInTheDocument()
  })

  it('empties the bag of an order it finds paid without paying it here', async () => {
    host('/order/7')
    await screen.findByText('Order confirmed')
    expect(JSON.parse(localStorage.getItem('jaggery_cart') ?? '[]')).toHaveLength(0)
  })

  it('says a cancelled order is cancelled', async () => {
    vi.mocked(fetchOrder).mockResolvedValue({ ...placed, status: 'CANCELLED' })
    host('/order/7')
    expect(await screen.findByText('Order cancelled')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('jaggery_cart') ?? '[]')).toHaveLength(1)
    expect(screen.queryByText('Order confirmed')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Pay now/ })).not.toBeInTheDocument()
  })
})

describe('what the order page says the order costs', () => {
  const summary = async () => (await screen.findByRole('heading', { name: 'In your order' })).parentElement
  const rows = async () => Array.from((await summary())?.children ?? []).map((row) => row.textContent)

  it('shows the cash fee as its own row, in the amount to pay at the door', async () => {
    vi.mocked(fetchOrder).mockResolvedValue({ ...placed, payment_method: 'COD' })
    vi.mocked(fetchOrderPayment).mockResolvedValue(cash)
    host('/order/7')

    await screen.findByText('Total')
    expect((await rows()).slice(-5)).toEqual([
      'Shipping₹49.00', 'GST₹18.00', 'Cash on delivery fee₹25.00', 'Total₹452.00', 'Track the parcel',
    ])
    expect(document.body).not.toHaveTextContent('427.00')
    expect(fetchOrderPayment).toHaveBeenCalledWith(7)
  })

  it('shows no fee on an order without one', async () => {
    host('/order/7')

    await screen.findByText('Total paid')
    expect((await rows()).slice(-3)).toEqual(['GST₹18.00', 'Total paid₹427.00', 'Track the parcel'])
  })

  it.each([
    ['PAID', 'Total paid'],
    ['PAID_ON_DELIVERY', 'Total paid'],
    ['DUE_ON_DELIVERY', 'Total'],
    ['CHECKING_PAYMENT', 'Total'],
  ] as const)('an order that is %s says "%s"', async (payment_state, words) => {
    vi.mocked(fetchOrderPayment).mockResolvedValue({ ...paid, payment_state })
    host('/order/7')

    expect((await screen.findByText(/^Total/)).textContent).toBe(words)
  })

  it('shows no amount until it knows the right one', async () => {
    let answer: (payment: OrderPayment) => void = () => {}
    vi.mocked(fetchOrderPayment).mockReturnValue(new Promise((resolve) => { answer = resolve }))
    host('/order/7')

    expect(await screen.findByRole('status')).toHaveTextContent('Loading the amount…')
    expect(await summary()).not.toHaveTextContent(/Total|427/)
    await act(async () => answer(cash))
    expect(await rows()).toContain('Total₹452.00')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('says the amount could not be loaded, keeps the order number, and tries again', async () => {
    vi.mocked(fetchOrderPayment).mockRejectedValueOnce(new Error('We could not reach the shop.'))
    host('/order/7')

    expect(await screen.findByRole('alert')).toHaveTextContent('The amount could not be loaded.')
    expect(screen.getByRole('heading', { name: 'VAJ-0007' })).toBeInTheDocument()
    expect(await summary()).not.toHaveTextContent(/Total|427/)

    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Total paid')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('offers to print the order, and calls nothing an invoice', async () => {
    host('/order/7')

    expect(await screen.findByRole('button', { name: 'Print / save order' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/invoice/i)
  })
})
