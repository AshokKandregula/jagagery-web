import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as client from '../api/client'
import type { Order, OrderPayment, Product } from '../api/client'
import { CartProvider } from '../cart/CartContext'
import { BagRevamp } from './BagRevamp'
import { CheckoutRevamp } from './CheckoutRevamp'
import { ConfirmationRevamp } from './ConfirmationRevamp'
import { ListingRevamp } from './ListingRevamp'
import { ProductDetailRevamp } from './ProductDetailRevamp'

// GST on the storefront: an estimate before the order exists (bag, checkout),
// the server's figure after it (confirmation), and the rate on the product page.

const lot = {
  id: 9, code: 'AJ-209', pressed_on: '2026-08-20', best_before: '2027-02-20',
  pressed_kg: '640.00', remaining_kg: '180.00', purity_note: 'Single origin',
  sulphur: null, moisture_pct: null, lab: '', mill: '', farms: '',
}

const productWith = (gst_rate?: string): Product => ({
  id: 2, name: 'Anakapalli Bellam Block', jaggery_type: 'SUGARCANE',
  jaggery_type_display: 'Sugarcane', description: 'Single-origin jaggery.',
  subtitle: 'Fresh-pressed in wooden moulds', use_cases: ['chai'], nutrition: {},
  rating: '4.9', review_count: 84, is_published: true, is_available: true,
  current_lot: lot,
  ...(gst_rate === undefined ? {} : { gst_rate }),
  variants: [{
    id: 3, sku: 'VAJ-SUG-BLK-500', form: 'BLOCK', form_display: 'Block',
    pack_size_grams: 500, price: '180.00', mrp: '210.00', unit_price_per_kg: '360.00', is_sample: false,
    is_active: true, is_available: true, available_quantity: 12, current_lot: lot,
  }],
})

const orderWith = (over: Partial<Order> = {}): Order => ({
  id: 7, code: 'VAJ-0007', status: 'PAID', status_display: 'Paid', payment_method: 'UPI',
  ship_name: 'Lakshmi', ship_phone: '+919000000001', ship_line: '1 Test Street', ship_city: 'Vizag', ship_pincode: '531001', ship_state: 'Andhra Pradesh',
  subtotal: '360.00', discount: '0.00', shipping: '49.00', tax: '18.00', total: '427.00',
  coupon_code: '', reserved_kg: '1.00', created_at: '2026-01-01T00:00:00Z',
  items: [{
    id: 1, variant: 3, variant_sku: 'VAJ-SUG-BLK-500', product_name: 'Anakapalli Bellam Block',
    form: 'BLOCK', pack_size_grams: 500, lot_code: null, quantity: 2,
    unit_price: '180.00', line_total: '360.00',
  }],
  ...over,
})

let product: Product = productWith('5.00')
let order: Order = orderWith()

vi.mock('../api/client', async () => {
  const actual = await vi.importActual<typeof import('../api/client')>('../api/client')
  return {
    ...actual,
    fetchOffers: vi.fn(async () => []),
    fetchPaymentOptions: vi.fn(async () => ({ is_online_available: true })),
    fetchProduct: vi.fn(async () => product),
    fetchProducts: vi.fn(async () => [product]),
    fetchOrder: vi.fn(async () => order),
    fetchOrderPayment: vi.fn(async (): Promise<OrderPayment> => ({
      payment_state: 'PAID', payment_state_display: 'Paid', amount: order.total, handling_fee: '0.00',
      paid_at: order.created_at, reference: 'pay_1', refunds: [],
    })),
    fetchSeller: vi.fn(async () => { throw new Error('not under test') }),
    getToken: vi.fn(() => 'signed-in'),
    createOrder: vi.fn(),
    startPayment: vi.fn(),
    confirmPayment: vi.fn(),
  }
})

const bagItem = (over: Record<string, unknown> = {}) => ({
  variantId: 3, name: 'Anakapalli Bellam Block', sku: 'VAJ-SUG-BLK-500', price: '180.00',
  packSizeGrams: 500, formDisplay: 'Block', quantity: 2, gstRate: '5.00', ...over,
})

const seedBag = (...items: Record<string, unknown>[]) =>
  localStorage.setItem('jaggery_cart', JSON.stringify(items))

const savedBag = () => JSON.parse(localStorage.getItem('jaggery_cart') ?? '[]')

function host(node: React.ReactNode, path = '/', route = '*') {
  return render(
    <CartProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path={route} element={node} /></Routes>
      </MemoryRouter>
    </CartProvider>,
  )
}

// A summary row is <div><span>label</span><span>value</span></div>.
const rowValue = (card: HTMLElement, label: string) =>
  within(card).getByText(label).parentElement!.lastElementChild!.textContent

const rowLabels = (card: HTMLElement) =>
  Array.from(card.querySelectorAll(':scope > div'))
    .filter((row) => row.firstElementChild?.tagName === 'SPAN')   // skips non-row blocks in the card
    .map((row) => row.firstElementChild!.textContent)

const summary = (heading: string) => screen.getByRole('heading', { name: heading }).closest('aside')!

beforeEach(() => {
  localStorage.clear()
  vi.mocked(client.createOrder).mockReset()
  vi.mocked(client.startPayment).mockReset()
  vi.mocked(client.confirmPayment).mockReset()
  product = productWith('5.00')
  order = orderWith()
})

describe('bag: GST estimate', () => {
  it('shows the GST (estimated) row directly above a total that includes it', () => {
    seedBag(bagItem())
    host(<BagRevamp />)

    const card = summary('Order summary')
    expect(rowLabels(card)).toEqual(['Subtotal', 'Harvest discount', 'Shipping', 'GST (estimated)', 'Total'])
    expect(rowValue(card, 'GST (estimated)')).toBe('₹18')   // 360 × 5%
    expect(rowValue(card, 'Total')).toBe('₹427')            // 360 + 49 + 18
    expect(screen.getByText('Secure checkout · GST and final price confirmed by the server')).toBeInTheDocument()
  })

  it('updates the row and the total when a quantity changes', async () => {
    seedBag(bagItem())
    host(<BagRevamp />)

    await userEvent.click(screen.getByRole('button', { name: 'Increase Anakapalli Bellam Block' }))

    const card = summary('Order summary')
    expect(rowValue(card, 'GST (estimated)')).toBe('₹27')   // 540 × 5%
    expect(rowValue(card, 'Total')).toBe('₹616')            // 540 + 49 + 27
  })

  it('counts an item saved before this feature (no rate) as zero', () => {
    seedBag(bagItem({ quantity: 1, gstRate: undefined }))
    host(<BagRevamp />)

    const card = summary('Order summary')
    expect(rowValue(card, 'GST (estimated)')).toBe('₹0')
    expect(rowValue(card, 'Total')).toBe('₹229')            // 180 + 49
  })

  it('shows paise when the estimate is not a whole rupee, and the rows add up', () => {
    seedBag(bagItem({ price: '185.00', quantity: 1 }))
    host(<BagRevamp />)

    const card = summary('Order summary')
    expect(rowValue(card, 'Subtotal')).toBe('₹185')
    expect(rowValue(card, 'GST (estimated)')).toBe('₹9.25')   // 185 × 5%
    expect(rowValue(card, 'Total')).toBe('₹243.25')           // 185 + 49 + 9.25
  })
})

// Walks the checkout form to the review step, where the pay button is.
async function goToReview({ cod = false } = {}) {
  await userEvent.type(screen.getByLabelText('Full name'), 'Lakshmi')
  await userEvent.type(screen.getByLabelText('Phone'), '9000000000')
  await userEvent.type(screen.getByLabelText('Address'), '1 Mill Road')
  await userEvent.type(screen.getByLabelText('City'), 'Vizag')
  await userEvent.type(screen.getByLabelText('Pincode'), '530001')
  await userEvent.click(screen.getByRole('button', { name: 'Continue to payment' }))
  if (cod) await userEvent.click(screen.getByRole('radio', { name: /cash on delivery/i }))
  await userEvent.click(screen.getByRole('button', { name: 'Review order' }))
}

describe('checkout: GST estimate', () => {
  it('shows the row, and includes it in the preview total', () => {
    seedBag(bagItem())
    host(<CheckoutRevamp />)

    const card = summary('Your order')
    expect(rowLabels(card).slice(-3)).toEqual(['Shipping', 'GST (estimated)', 'Preview total'])
    expect(rowValue(card, 'GST (estimated)')).toBe('₹18')
    expect(rowValue(card, 'Preview total')).toBe('₹427')
    expect(screen.getByText('Final price, GST, discount, COD fee, stock, and lot are checked by the server.')).toBeInTheDocument()
  })

  it('includes it in the pay button amount', async () => {
    seedBag(bagItem())
    host(<CheckoutRevamp />)

    await goToReview()

    expect(screen.getByRole('button', { name: 'Pay securely · ₹427' })).toBeInTheDocument()
  })

  it('includes it, and the COD handling fee, in the COD button amount', async () => {
    seedBag(bagItem())
    host(<CheckoutRevamp />)

    await goToReview({ cod: true })

    expect(screen.getByRole('button', { name: 'Place COD order · ₹452' })).toBeInTheDocument()   // 427 + 25
    const card = summary('Your order')
    expect(rowLabels(card).slice(-3)).toEqual(['GST (estimated)', 'Cash handling fee', 'Preview total'])
    expect(rowValue(card, 'Cash handling fee')).toBe('₹25')
    expect(rowValue(card, 'Preview total')).toBe('₹452')

    await userEvent.click(screen.getByRole('button', { name: '← Change payment' }))
    await userEvent.click(screen.getByRole('radio', { name: /UPI/ }))
    expect(within(card).queryByText('Cash handling fee')).not.toBeInTheDocument()
    expect(rowValue(card, 'Preview total')).toBe('₹427')
  })

  it('shows paise in the summary and on the pay button when the estimate is not a whole rupee', async () => {
    seedBag(bagItem({ price: '185.00', quantity: 1 }))
    host(<CheckoutRevamp />)

    const card = summary('Your order')
    expect(rowValue(card, 'Subtotal')).toBe('₹185')
    expect(rowValue(card, 'GST (estimated)')).toBe('₹9.25')
    expect(rowValue(card, 'Preview total')).toBe('₹243.25')

    await goToReview()

    expect(screen.getByRole('button', { name: 'Pay securely · ₹243.25' })).toBeInTheDocument()
  })

  it('shows the server figures, not the estimate, when retrying after a failed payment', async () => {
    vi.mocked(client.createOrder).mockResolvedValue(orderWith({
      payment_method: 'UPI', subtotal: '360.00', discount: '36.00', shipping: '49.00', tax: '16.20', total: '389.20',
    }))
    vi.mocked(client.startPayment).mockRejectedValue(new Error('Payment could not start.'))
    seedBag(bagItem())
    host(<CheckoutRevamp />)

    await goToReview()
    await userEvent.click(screen.getByRole('button', { name: 'Pay securely · ₹427' }))   // the estimate

    // The order now exists, so the button and the card show what the server will charge.
    expect(await screen.findByRole('button', { name: 'Pay securely · ₹389.20' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Payment could not start.')

    const card = summary('Your order')
    expect(rowLabels(card).slice(-5)).toEqual(['Subtotal', 'Discount', 'Shipping', 'GST', 'Order total'])
    expect(rowValue(card, 'Subtotal')).toBe('₹360.00')
    expect(rowValue(card, 'Discount')).toBe('−₹36.00')
    expect(rowValue(card, 'Shipping')).toBe('₹49.00')
    expect(rowValue(card, 'GST')).toBe('₹16.20')
    expect(rowValue(card, 'Order total')).toBe('₹389.20')
    expect(within(card).queryByText('GST (estimated)')).not.toBeInTheDocument()
    expect(within(card).queryByText('Preview total')).not.toBeInTheDocument()
  })

  it('leaves out the Discount row on a retry when the order has no discount', async () => {
    vi.mocked(client.createOrder).mockResolvedValue(orderWith())
    vi.mocked(client.startPayment).mockRejectedValue(new Error('Payment could not start.'))
    seedBag(bagItem())
    host(<CheckoutRevamp />)

    await goToReview()
    await userEvent.click(screen.getByRole('button', { name: 'Pay securely · ₹427' }))

    await screen.findByRole('alert')
    expect(rowLabels(summary('Your order')).slice(-4)).toEqual(['Subtotal', 'Shipping', 'GST', 'Order total'])
  })

  it('keeps the pay button on the payment method of the order when retrying', async () => {
    vi.mocked(client.createOrder).mockResolvedValue(orderWith({ payment_method: 'COD', total: '400.50' }))
    vi.mocked(client.startPayment).mockRejectedValue(new Error('Payment could not start.'))
    seedBag(bagItem())
    host(<CheckoutRevamp />)

    await goToReview({ cod: true })
    await userEvent.click(screen.getByRole('button', { name: 'Place COD order · ₹452' }))
    await screen.findByRole('alert')

    // The customer flips the selector, but the order was created as COD.
    await userEvent.click(screen.getByRole('button', { name: '← Change payment' }))
    await userEvent.click(screen.getByRole('radio', { name: /UPI/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Review order' }))

    expect(screen.getByRole('button', { name: 'Place COD order · ₹425.50' })).toBeInTheDocument()   // 400.50 + 25
    const card = summary('Your order')
    expect(rowValue(card, 'Cash handling fee')).toBe('₹25.00')
    expect(rowValue(card, 'Order total')).toBe('₹425.50')
  })
})

describe('confirmation: GST from the server', () => {
  it('shows order.tax as returned, above Total paid', async () => {
    host(<ConfirmationRevamp />, '/order/7', '/order/:id')

    const card = (await screen.findByText('Total paid')).closest('aside')!
    expect(rowLabels(card).slice(-3)).toEqual(['Shipping', 'GST', 'Total paid'])
    expect(rowValue(card, 'GST')).toBe('₹18.00')
    expect(rowValue(card, 'Total paid')).toBe('₹427.00')
  })

  it('shows ₹0.00 when the order has no tax field', async () => {
    const { tax: _tax, ...older } = orderWith({ total: '409.00' })
    order = older
    host(<ConfirmationRevamp />, '/order/7', '/order/:id')

    const card = (await screen.findByText('Total paid')).closest('aside')!
    expect(rowValue(card, 'GST')).toBe('₹0.00')
    expect(rowValue(card, 'Total paid')).toBe('₹409.00')
  })
})

describe('product page: GST caption', () => {
  it.each([
    ['5.00', '₹360.00 per kg · + 5% GST'],
    ['2.50', '₹360.00 per kg · + 2.5% GST'],
    ['12.00', '₹360.00 per kg · + 12% GST'],
    ['0.00', '₹360.00 per kg · no GST'],
  ])('rate %s reads "%s"', async (rate, caption) => {
    product = productWith(rate)
    host(<ProductDetailRevamp />, '/shop/2', '/shop/:id')

    expect(await screen.findAllByText(caption)).toHaveLength(2) // under the price and on the label
    expect(screen.queryByText(/taxes included/i)).not.toBeInTheDocument()
  })

  it('says nothing about GST when the API sends no rate (older backend)', async () => {
    product = productWith(undefined)
    host(<ProductDetailRevamp />, '/shop/2', '/shop/:id')

    expect(await screen.findAllByText('₹360.00 per kg')).toHaveLength(2)
    expect(screen.queryByText(/GST/)).not.toBeInTheDocument()
  })

  it('stores the product GST rate on the bag item when added', async () => {
    host(<ProductDetailRevamp />, '/shop/2', '/shop/:id')

    await userEvent.click(await screen.findByRole('button', { name: /add to bag/i }))

    expect(savedBag()).toMatchObject([{ variantId: 3, gstRate: '5.00' }])
  })
})

describe('product card: add to bag', () => {
  it('stores the product GST rate on the bag item', async () => {
    product = productWith('12.00')
    host(<ListingRevamp />, '/shop')

    await userEvent.click(await screen.findByRole('button', { name: 'Add to bag' }))

    expect(savedBag()).toMatchObject([{ variantId: 3, gstRate: '12.00' }])
  })
})

describe('product card: quantity stepper', () => {
  const inBag = (quantity: number) => localStorage.setItem('jaggery_cart', JSON.stringify([{
    variantId: 3, name: 'Anakapalli Bellam Block', sku: 'VAJ-SUG-BLK-500', price: '180.00',
    packSizeGrams: 500, formDisplay: 'Block', availableQuantity: 12, quantity,
  }]))
  const stepper = () => screen.findByRole('group', { name: 'Anakapalli Bellam Block in bag' })

  it('turns Add to bag into a − 1 + stepper after the first click', async () => {
    host(<ListingRevamp />, '/shop')

    await userEvent.click(await screen.findByRole('button', { name: 'Add to bag' }))

    expect(within(await stepper()).getByText('1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add to bag' })).not.toBeInTheDocument()
  })

  it('+ and − change the quantity in the bag', async () => {
    inBag(2)
    host(<ListingRevamp />, '/shop')
    const group = await stepper()

    await userEvent.click(within(group).getByRole('button', { name: /increase/i }))
    expect(within(group).getByText('3')).toBeInTheDocument()
    expect(savedBag()).toMatchObject([{ variantId: 3, quantity: 3 }])

    await userEvent.click(within(group).getByRole('button', { name: /decrease/i }))
    await userEvent.click(within(group).getByRole('button', { name: /decrease/i }))
    expect(within(group).getByText('1')).toBeInTheDocument()
    expect(savedBag()).toMatchObject([{ variantId: 3, quantity: 1 }])
  })

  it('− at 1 removes the pack and brings Add to bag back', async () => {
    inBag(1)
    host(<ListingRevamp />, '/shop')

    await userEvent.click(within(await stepper()).getByRole('button', { name: /decrease/i }))

    expect(await screen.findByRole('button', { name: 'Add to bag' })).toBeInTheDocument()
    expect(savedBag()).toEqual([])
  })

  it('+ is disabled at the available stock', async () => {
    inBag(12)
    host(<ListingRevamp />, '/shop')

    expect(within(await stepper()).getByRole('button', { name: /increase/i })).toBeDisabled()
  })
})
