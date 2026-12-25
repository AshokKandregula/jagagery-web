import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cancelOrder, fetchCancellation, fetchCertificate, fetchOrder, fetchOrderPayment, fetchSeller, fetchTracking, getToken,
  SignedOutError, switchToCash,
  type Certificate, type Order, type OrderCancellation, type OrderPayment, type Seller, type Tracking,
} from '../api/client'
import { payForOrder } from '../payments/payForOrder'
import { OrderDetails } from './OrderDetails'

vi.mock('../api/client', async () => ({
  ...await vi.importActual<typeof import('../api/client')>('../api/client'),
  getToken: vi.fn(),
  fetchOrder: vi.fn(),
  fetchOrderPayment: vi.fn(),
  fetchTracking: vi.fn(),
  fetchCertificate: vi.fn(),
  fetchCancellation: vi.fn(),
  fetchSeller: vi.fn(),
  cancelOrder: vi.fn(),
  switchToCash: vi.fn(),
}))
vi.mock('../payments/payForOrder', () => ({ payForOrder: vi.fn() }))

const order: Order = {
  id: 7, code: 'VAJ-0007', status: 'SHIPPED', status_display: 'Shipped', payment_method: 'COD',
  ship_name: 'Test Customer', ship_phone: '+919000000001', ship_line: '1 Test Street',
  ship_city: 'Testpur', ship_pincode: '531001', ship_state: 'Andhra Pradesh',
  subtotal: '360.00', discount: '36.00', shipping: '49.00', tax: '16.20', total: '389.20',
  coupon_code: 'HARVEST10', reserved_kg: '1.00', created_at: '2026-12-24T09:40:00Z', payment_due_at: null,
  items: [{
    id: 1, variant: 3, variant_sku: 'BLK', product_name: 'Bellam Block', form: 'BLOCK', pack_size_grams: 500,
    lot_code: 'AJ-1', quantity: 2, unit_price: '180.00', line_total: '360.00',
    tax_rate: '5.00', taxable_value: '324.00', tax_amount: '16.20',
  }],
}
const cash: OrderPayment = {
  payment_state: 'DUE_ON_DELIVERY', payment_state_display: 'To pay in cash on delivery',
  amount: '414.20', handling_fee: '25.00', paid_at: null, reference: '', refunds: [],
}
const online: OrderPayment = {
  payment_state: 'PAID', payment_state_display: 'Paid', amount: '389.20', handling_fee: '0.00',
  paid_at: '2026-12-24T09:42:00Z', reference: 'pay_1', refunds: [],
}
const tooLate: OrderCancellation = {
  can_cancel: false, reasons: [], refund_amount: '0.00', refund_state: null, refund_state_display: '',
  cancelled_at: null, cancelled_text: '',
}
const canCancel: OrderCancellation = {
  ...tooLate, can_cancel: true, refund_amount: '389.20',
  reasons: [{ code: 'CHANGED_MIND', label: 'I changed my mind' }, { code: 'OTHER', label: 'Another reason' }],
}
const wasCancelled: OrderCancellation = {
  ...tooLate, refund_amount: '389.20', refund_state: 'ON_ITS_WAY', refund_state_display: 'On its way',
  cancelled_at: '2026-12-24T19:40:00Z', cancelled_text: 'Cancelled by you',
}
const tracking: Tracking = {
  order: 'VAJ-0007', status: 'SHIPPED', status_display: 'Shipped', placed_at: order.created_at, items: order.items,
  shipment: {
    courier: 'Test Courier', awb: 'TC-42', status: 'IN_TRANSIT', status_display: 'In transit',
    expected_delivery: '2026-12-27', delivery_partner_name: '', delivery_partner_phone: '',
    map_latitude: null, map_longitude: null,
    events: [{ id: 5, label: 'Left the mill', detail: 'Anakapalli', happened_at: '2026-12-25T04:30:00Z' }],
  },
}
const certificate: Certificate = {
  lot: 'AJ-1', pressed_on: '2026-12-01', best_before: '2027-06-01', mill: 'Test Mill', farms: 'Test farms',
  sulphur: 'Not detected', moisture_pct: '6.5', lab: 'Test Lab', report_date: '2026-12-03',
  fssai_licence: '00000000000000', production_log: [],
}
const noContact: Seller = {
  packer_name: '', packer_address: '', customer_care_phone: '', customer_care_email: '', fssai_licence: '',
}

const AccountStub = () => <p>{JSON.stringify(useLocation().state)}</p>
const host = () => render(
  <MemoryRouter initialEntries={['/orders/7']}>
    <Routes>
      <Route path="/orders/:id" element={<OrderDetails />} />
      <Route path="/account" element={<AccountStub />} />
      <Route path="/order/:id" element={<p>Thank-you page</p>} />
    </Routes>
  </MemoryRouter>,
)
const card = async (heading: string) => within(await screen.findByRole('region', { name: heading }))

beforeEach(() => {
  vi.mocked(getToken).mockReset().mockReturnValue('signed-in')
  vi.mocked(payForOrder).mockReset().mockResolvedValue(undefined)
  vi.mocked(fetchOrder).mockReset().mockResolvedValue(order)
  vi.mocked(fetchOrderPayment).mockReset().mockResolvedValue(cash)
  vi.mocked(fetchTracking).mockReset().mockResolvedValue(tracking)
  vi.mocked(fetchCertificate).mockReset().mockResolvedValue(certificate)
  vi.mocked(fetchCancellation).mockReset().mockResolvedValue(tooLate)
  vi.mocked(fetchSeller).mockReset().mockResolvedValue(noContact)
  vi.mocked(cancelOrder).mockReset().mockResolvedValue(undefined)
  vi.mocked(switchToCash).mockReset().mockResolvedValue(undefined)
})

describe('<OrderDetails>', () => {
  it('shows the order, how far it is, and where it goes', async () => {
    host()
    expect(screen.getByRole('status')).toHaveTextContent('Loading your order…')
    expect(await screen.findByRole('heading', { name: 'VAJ-0007', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Placed 24 Dec 2026, 3:10 pm')).toBeInTheDocument()
    const steps = within(screen.getByRole('list', { name: 'Steps of this order' })).getAllByRole('listitem')
    expect(steps.map((step) => step.textContent)).toEqual(['1Placed', '2Packed', '3ShippedNow', '4Delivered'])
    expect(steps[2]).toHaveAttribute('aria-current', 'step')
    const delivery = await card('Delivery')
    expect(delivery.getByText('Test Customer')).toBeInTheDocument()
    expect(delivery.getByText('+919000000001')).toBeInTheDocument()
    expect(delivery.getByText('1 Test Street, Testpur, Andhra Pradesh 531001')).toBeInTheDocument()
  })

  it('shows each product with its price, GST and lot', async () => {
    host()
    const products = await card('Products')
    expect(products.getByText('Bellam Block')).toBeInTheDocument()
    expect(products.getByText('Block 500g · 2 × ₹180.00')).toBeInTheDocument()
    expect(products.getByText('GST 5.00%: ₹16.20')).toBeInTheDocument()
    expect(products.getByText('₹360.00')).toBeInTheDocument()
    expect(products.getByText('Lot AJ-1')).toBeInTheDocument()
  })

  it('adds the cash on delivery fee to what the customer pays', async () => {
    host()
    const price = await card('Price')
    const rows = price.getAllByRole('term').map((term) => `${term.textContent} ${term.nextSibling?.textContent}`)
    expect(rows).toEqual([
      'Subtotal ₹360.00', 'Discount (HARVEST10) −₹36.00', 'Shipping ₹49.00', 'GST ₹16.20',
      'Cash on delivery fee ₹25.00', 'Total ₹414.20',
    ])
    const payment = await card('Payment')
    expect(payment.getByText('Cash on delivery')).toBeInTheDocument()
    expect(payment.getByText('To pay in cash on delivery')).toBeInTheDocument()
    expect(payment.queryByText('Reference')).not.toBeInTheDocument()
  })

  it('shows an online payment with its date, reference and refunds, and no fee or discount it has not', async () => {
    vi.mocked(fetchOrder).mockResolvedValue({ ...order, payment_method: 'UPI', discount: '0.00', coupon_code: '' })
    vi.mocked(fetchOrderPayment).mockResolvedValue({
      ...online,
      refunds: [
        { amount: '100.00', status: 'SENT_BACK', status_display: 'Sent back', created_at: '2026-12-26T04:30:00Z' },
        { amount: '100.00', status: 'ON_ITS_WAY', status_display: 'On its way', created_at: '2026-12-26T04:30:00Z' },
      ],
    })
    host()
    const payment = await card('Payment')
    expect(payment.getByText('Paid')).toBeInTheDocument()
    expect(payment.getByText('24 Dec 2026, 3:12 pm')).toBeInTheDocument()
    expect(payment.getByText('pay_1')).toBeInTheDocument()
    expect(payment.getByText('₹100.00 · Sent back')).toBeInTheDocument()
    expect(payment.getByText('₹100.00 · On its way')).toBeInTheDocument()
    const price = await card('Price')
    expect(price.queryByText(/Discount/)).not.toBeInTheDocument()
    expect(price.queryByText(/fee/)).not.toBeInTheDocument()
    expect(price.getByText('₹389.20')).toBeInTheDocument()
  })

  it('shows the parcel and its updates', async () => {
    host()
    const parcel = await card('Tracking')
    expect(parcel.getByText('Test Courier')).toBeInTheDocument()
    expect(parcel.getByText('TC-42')).toBeInTheDocument()
    expect(parcel.getByText('27 Dec 2026')).toBeInTheDocument()
    expect(parcel.getByText('Left the mill')).toBeInTheDocument()
    expect(parcel.getByText('25 Dec 2026, 10:00 am')).toBeInTheDocument()
  })

  it('says so when nothing was shipped yet', async () => {
    vi.mocked(fetchTracking).mockResolvedValue({ ...tracking, shipment: null })
    host()
    expect((await card('Tracking')).getByText('Not shipped yet. Tracking begins after packing.')).toBeInTheDocument()
  })

  it('opens the certificate of a lot, or says why it cannot', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchCertificate).mockRejectedValueOnce(new Error('This lot has no cleared certificate.'))
    host()
    await user.click(await screen.findByRole('button', { name: 'See certificate of lot AJ-1' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This lot has no cleared certificate.')
    await user.click(screen.getByRole('button', { name: 'See certificate of lot AJ-1' }))
    await screen.findByText('Test Mill')
    expect(screen.getAllByRole('term').slice(0, 7).map((term) => `${term.textContent} ${term.nextSibling?.textContent}`))
      .toEqual([
        'Pressed 1 Dec 2026', 'Best before 1 Jun 2027', 'Mill Test Mill', 'Farms Test farms',
        'Sulphur Not detected', 'Moisture 6.5%', 'Lab Test Lab',
      ])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(fetchCertificate).toHaveBeenLastCalledWith('AJ-1')
    await user.click(screen.getByRole('button', { name: 'Hide certificate of lot AJ-1' }))
    expect(screen.queryByText('Test Mill')).not.toBeInTheDocument()
  })

  it('leaves out what the report of a lot does not say', async () => {
    vi.mocked(fetchCertificate).mockResolvedValueOnce({ ...certificate, best_before: '', farms: '', moisture_pct: '', lab: '' })
    host()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'See certificate of lot AJ-1' }))
    const facts = within(screen.getByLabelText('Lot AJ-1')).getAllByRole('term').map((term) => term.textContent)
    expect(facts).toEqual(['Pressed', 'Mill', 'Sulphur'])
  })

  it('offers payment for an unpaid order and then opens its page', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrder).mockResolvedValue({ ...order, status: 'PENDING', payment_method: 'UPI' })
    vi.mocked(fetchOrderPayment).mockResolvedValue({
      ...online, payment_state: 'AWAITING_PAYMENT', payment_state_display: 'Not paid yet', paid_at: null, reference: '',
    })
    vi.mocked(payForOrder).mockRejectedValueOnce(new Error('The payment was not finished.'))
    host()
    await user.click(await screen.findByRole('button', { name: 'Pay now · ₹389.20' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The payment was not finished.')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Pay now · ₹389.20' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Pay now · ₹389.20' }))
    expect(await screen.findByText('Thank-you page')).toBeInTheDocument()
  })

  it('stops offering payment when its time ran out meanwhile, and keeps the message', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderPayment)
      .mockResolvedValueOnce({ ...online, payment_state: 'AWAITING_PAYMENT', payment_state_display: 'Not paid yet' })
      .mockResolvedValueOnce({
        ...online, payment_state: 'PAYMENT_EXPIRED', payment_state_display: 'The time to pay has passed',
      })
    vi.mocked(payForOrder).mockRejectedValue(new Error('This order can no longer be paid.'))
    vi.mocked(fetchOrder)
      .mockResolvedValueOnce({ ...order, status: 'PENDING', status_display: 'Awaiting payment' })
      .mockResolvedValueOnce({ ...order, status: 'CANCELLED', status_display: 'Cancelled' })
    host()
    await user.click(await screen.findByRole('button', { name: /Pay now/ }))
    expect(await screen.findByText('This order was cancelled.')).toBeInTheDocument()
    expect(await screen.findByText('The time to pay has passed')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('This order can no longer be paid.')
    expect(screen.queryByRole('button', { name: /Pay now/ })).not.toBeInTheDocument()
  })

  it('asks for a sign-in when that is why the payment failed', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderPayment)
      .mockResolvedValueOnce({ ...online, payment_state: 'AWAITING_PAYMENT', payment_state_display: 'Not paid yet' })
      .mockRejectedValueOnce(new SignedOutError('Please sign in to see your orders.'))
    vi.mocked(payForOrder).mockRejectedValue(new Error('Invalid token.'))
    host()
    await user.click(await screen.findByRole('button', { name: /Pay now/ }))
    expect(await screen.findByRole('link', { name: 'Sign in with phone' })).toBeInTheDocument()
  })

  it('shows no steps and no payment for a cancelled order', async () => {
    vi.mocked(fetchOrder).mockResolvedValue({ ...order, status: 'CANCELLED', status_display: 'Cancelled' })
    vi.mocked(fetchTracking).mockResolvedValue({ ...tracking, shipment: null })
    vi.mocked(fetchOrderPayment).mockResolvedValue({
      ...cash, payment_state: 'NOT_PAID', payment_state_display: 'Not paid',
    })
    host()
    expect(await screen.findByText('This order was cancelled.')).toBeInTheDocument()
    expect(screen.queryByText(/Tracking begins/)).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Steps of this order' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Pay now/ })).not.toBeInTheDocument()
  })

  it('shows nothing half-loaded: one failure is a failure, with a retry', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchOrderPayment).mockRejectedValueOnce(new Error('Could not load how this order is paid.'))
    host()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load how this order is paid.')
    expect(screen.queryByText('VAJ-0007')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'VAJ-0007' })).toBeInTheDocument()
  })

  it('asks for a sign-in when there is none or it is no longer valid', async () => {
    vi.mocked(fetchTracking).mockRejectedValue(new SignedOutError('Please sign in to see your orders.'))
    const { unmount } = host()
    await userEvent.setup().click(await screen.findByRole('link', { name: 'Sign in with phone' }))
    expect(screen.getByText('{"next":"/orders/7"}')).toBeInTheDocument()
    unmount()
    vi.mocked(getToken).mockReturnValue(null)
    vi.mocked(fetchOrder).mockClear()
    host()
    expect(screen.getByRole('link', { name: 'Sign in with phone' })).toBeInTheDocument()
    expect(fetchOrder).not.toHaveBeenCalled()
  })
})

describe('cancelling an order', () => {
  const placed: Order = { ...order, status: 'PENDING', status_display: 'To pack', payment_method: 'UPI' }
  const gone: Order = { ...placed, status: 'CANCELLED', status_display: 'Cancelled' }
  const confirm = () => screen.getByRole('button', { name: 'Yes, cancel the order' })

  beforeEach(() => {
    vi.mocked(fetchOrder).mockResolvedValue(placed)
    vi.mocked(fetchOrderPayment).mockResolvedValue(online)
    vi.mocked(fetchCancellation).mockResolvedValue(canCancel)
  })

  it('shows the refund and wants a reason before it cancels, then shows how the refund goes', async () => {
    const user = userEvent.setup()
    host()
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    expect(screen.getByText('₹389.20 goes back to the way you paid.')).toBeInTheDocument()
    expect(confirm()).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'I changed my mind' }))
    expect(cancelOrder).not.toHaveBeenCalled()
    vi.mocked(fetchOrder).mockResolvedValue(gone)
    vi.mocked(fetchCancellation).mockResolvedValue(wasCancelled)
    await user.click(confirm())
    expect(await screen.findByText('Cancelled by you on 25 Dec 2026, 1:10 am.')).toBeInTheDocument()
    expect(screen.getByText('Refund: ₹389.20 · On its way')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Cancel this order' })).not.toBeInTheDocument()
    expect(vi.mocked(cancelOrder).mock.calls).toEqual([[7, 'CHANGED_MIND']])
  })

  it('takes the reader to the news at the top', async () => {
    const user = userEvent.setup()
    host()
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    expect(screen.getByText('₹389.20 goes back to the way you paid.')).toHaveFocus()
    await user.click(screen.getByRole('radio', { name: 'Another reason' }))
    vi.mocked(fetchOrder).mockResolvedValue(gone)
    vi.mocked(fetchCancellation).mockResolvedValue(wasCancelled)
    await user.click(confirm())
    const news = (await screen.findByText('This order was cancelled.')).parentElement
    await waitFor(() => expect(news).toHaveFocus())
  })

  it('shows no failure when only the answer was lost and the order is cancelled', async () => {
    const user = userEvent.setup()
    vi.mocked(cancelOrder).mockRejectedValue(new Error('We could not reach the shop.'))
    host()
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    await user.click(screen.getByRole('radio', { name: 'Another reason' }))
    vi.mocked(fetchOrder).mockResolvedValue(gone)
    vi.mocked(fetchCancellation).mockResolvedValue(wasCancelled)
    await user.click(confirm())
    expect(await screen.findByText('Refund: ₹389.20 · On its way')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('sends one cancel for a double press', async () => {
    const user = userEvent.setup()
    vi.mocked(cancelOrder).mockReturnValue(new Promise(() => {}))
    host()
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    await user.click(screen.getByRole('radio', { name: 'Another reason' }))
    await user.dblClick(confirm())
    expect(cancelOrder).toHaveBeenCalledTimes(1)
  })

  it('promises nothing when nothing would go back', async () => {
    vi.mocked(fetchCancellation).mockResolvedValue({ ...canCancel, refund_amount: '0.00' })
    host()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Cancel order' }))
    expect(screen.getByText('There is nothing to refund.')).toBeInTheDocument()
  })

  it('keeps the order when the customer changes their mind', async () => {
    const user = userEvent.setup()
    host()
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    await user.click(screen.getByRole('button', { name: 'Keep the order' }))
    expect(screen.getByRole('button', { name: 'Cancel order' })).toHaveFocus()
    expect(cancelOrder).not.toHaveBeenCalled()
  })

  it('shows why it was refused when the mill packed it meanwhile, and how to get help', async () => {
    const user = userEvent.setup()
    vi.mocked(cancelOrder).mockRejectedValue(new Error('This order is packed, so it can no longer be cancelled.'))
    host()
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    await user.click(screen.getByRole('radio', { name: 'Another reason' }))
    vi.mocked(fetchOrder).mockResolvedValue({ ...placed, status: 'PACKED', status_display: 'Packed' })
    vi.mocked(fetchCancellation).mockResolvedValue(tooLate)
    await user.click(confirm())
    expect(await screen.findByRole('alert')).toHaveTextContent('This order is packed, so it can no longer be cancelled.')
    expect(await screen.findByText(/contact the mill and give your order number VAJ-0007/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument()
  })

  it('can be sent again after the answer was lost', async () => {
    const user = userEvent.setup()
    vi.mocked(cancelOrder).mockRejectedValueOnce(new Error('No connection.'))
    host()
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    await user.click(screen.getByRole('radio', { name: 'Another reason' }))
    await user.click(confirm())
    expect(await screen.findByRole('alert')).toHaveTextContent('No connection.')
    await waitFor(() => expect(confirm()).toBeEnabled())
  })

  it('never shows an order as live when it was cancelled but could not be read again', async () => {
    const user = userEvent.setup()
    host()
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    await user.click(screen.getByRole('radio', { name: 'Another reason' }))
    vi.mocked(fetchOrder).mockRejectedValueOnce(new Error('Could not load the order.'))
    await user.click(confirm())
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByText('To pack')).not.toBeInTheDocument()
  })

  it('says nothing about who cancelled when that was not recorded', async () => {
    vi.mocked(fetchOrder).mockResolvedValue(gone)
    vi.mocked(fetchCancellation).mockResolvedValue({
      ...tooLate, refund_state: 'NOTHING_TO_REFUND', refund_state_display: 'Nothing to refund', cancelled_text: 'Cancelled',
    })
    host()
    expect(await screen.findByText('This order was cancelled.')).toBeInTheDocument()
    expect(screen.getByText('Nothing was paid online, so there is nothing to refund.')).toBeInTheDocument()
    expect(screen.queryByText(/ on /)).not.toBeInTheDocument()
  })
})

describe('help with an order that can no longer be cancelled here', () => {
  const contacts = async () => (await card('Need to cancel?')).queryAllByRole('link')
    .map((link) => `${link.textContent} ${link.getAttribute('href')}`)
  const sentence = /cannot be cancelled here\. To get help, contact the mill and give your order number VAJ-0007\./

  it('gives the phone number and email of customer care', async () => {
    vi.mocked(fetchSeller).mockResolvedValue({
      ...noContact, customer_care_phone: '+91 00000 00000', customer_care_email: 'care@example.com',
    })
    host()
    expect(await screen.findByRole('link', { name: '+91 00000 00000' })).toBeInTheDocument()
    expect(await contacts()).toEqual([
      '+91 00000 00000 tel:+910000000000', 'care@example.com mailto:care@example.com',
    ])
    expect(screen.getByText(sentence)).toBeInTheDocument()
  })

  it.each([
    ['phone', { customer_care_phone: '+910000000000' }, 'Phone+910000000000'],
    ['email', { customer_care_email: 'care@example.com' }, 'Emailcare@example.com'],
  ])('leaves out what the shop has not filled in: only the %s', async (_name, filled, row) => {
    vi.mocked(fetchSeller).mockResolvedValue({ ...noContact, ...filled })
    host()
    const help = await card('Need to cancel?')
    expect((await help.findAllByRole('term')).map((term) => term.parentElement?.textContent)).toEqual([row])
  })

  it('names no phone or email the shop does not have', async () => {
    host()
    const help = await card('Need to cancel?')
    await waitFor(() => expect(fetchSeller).toHaveBeenCalled())
    expect(help.getByText(sentence)).toBeInTheDocument()
    expect(help.queryByText(/Phone|Email/)).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Need to cancel?' }).querySelector('dl')).toBeNull()
  })

  it('says when the phone number and email could not be loaded, and tries again', async () => {
    vi.mocked(fetchSeller)
      .mockRejectedValueOnce(new Error('We could not load the packer’s details.'))
      .mockResolvedValue({ ...noContact, customer_care_phone: '+910000000000' })
    host()
    expect(await screen.findByRole('alert')).toHaveTextContent('The phone number and email could not be loaded.')
    expect(screen.getByText(sentence)).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: '+910000000000' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('paying in cash after all', () => {
  const unpaid: OrderPayment = {
    ...online, payment_state: 'AWAITING_PAYMENT', payment_state_display: 'Not paid yet',
    paid_at: null, reference: '', cash_on_delivery_amount: '414.20',
  }

  beforeEach(() => {
    vi.mocked(fetchOrder).mockResolvedValue({ ...order, status: 'PENDING', payment_method: 'UPI' })
    vi.mocked(fetchOrderPayment).mockResolvedValue(unpaid)
  })

  it('shows the price with its fee, switches, and stops asking for a payment', async () => {
    host()
    const button = await screen.findByRole('button', { name: 'Pay cash on delivery instead · ₹414.20' })
    expect(screen.getByText('Includes the cash on delivery fee.')).toBeInTheDocument()
    vi.mocked(fetchOrderPayment).mockResolvedValue(cash)
    await userEvent.setup().click(button)
    expect(await screen.findByText('To pay in cash on delivery')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Pay/ })).not.toBeInTheDocument()
    expect(switchToCash).toHaveBeenCalledWith(7)
  })

  it('does not let a payment and a switch run at the same time', async () => {
    const user = userEvent.setup()
    vi.mocked(payForOrder).mockReturnValue(new Promise(() => {}))
    vi.mocked(fetchCancellation).mockResolvedValue(canCancel)
    host()
    await user.click(await screen.findByRole('button', { name: /Pay now/ }))
    expect(screen.getByRole('button', { name: /Pay cash on delivery/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel order' })).toBeDisabled()
  })

  it('shows no failure when only the answer was lost and it is cash now', async () => {
    vi.mocked(switchToCash).mockRejectedValue(new Error('We could not reach the shop.'))
    host()
    const button = await screen.findByRole('button', { name: /Pay cash on delivery/ })
    vi.mocked(fetchOrder).mockResolvedValue({ ...order, status: 'PENDING', payment_method: 'COD' })
    vi.mocked(fetchOrderPayment).mockResolvedValue(cash)
    await userEvent.setup().click(button)
    expect(await screen.findByText('To pay in cash on delivery')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('shows why it could not be switched', async () => {
    vi.mocked(switchToCash).mockRejectedValue(new Error('This order is already paid.'))
    host()
    await userEvent.setup().click(await screen.findByRole('button', { name: /Pay cash on delivery/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This order is already paid.')
  })

  it('is not offered when the server does not allow it', async () => {
    vi.mocked(fetchOrderPayment).mockResolvedValue({ ...unpaid, cash_on_delivery_amount: null })
    host()
    expect(await screen.findByRole('button', { name: /Pay now/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /cash on delivery/ })).not.toBeInTheDocument()
  })
})
