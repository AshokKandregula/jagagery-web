import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchCertificate, fetchProducts, fetchSeller, type Certificate, type CurrentLot, type Order, type OrderPayment, type Product, type Tracking } from '../api/client'
import { AppShell } from '../AppShell'
import { CartProvider } from '../cart/CartContext'
import { BagRevamp } from './BagRevamp'
import { ConfirmationRevamp } from './ConfirmationRevamp'
import { HomeRevamp } from './HomeRevamp'
import { ListingRevamp } from './ListingRevamp'
import { ProductDetailRevamp } from './ProductDetailRevamp'
import { TrackingRevamp } from './TrackingRevamp'

// Nothing on a page may claim what the shop's data does not back: no review
// feature exists, and lab facts and licences belong to a lot's report.

const testedLot: CurrentLot = {
  id: 1, code: 'AJ-114', pressed_on: '2026-01-12', best_before: '2026-10-12',
  pressed_kg: '1240.00', remaining_kg: '310.00', purity_note: '',
  sulphur: 'Not detected', moisture_pct: '4.1', lab: 'Test Lab',
  mill: 'Test Mill', farms: 'Test Farm',
}
const untestedLot: CurrentLot = { ...testedLot, sulphur: null, moisture_pct: null, lab: '' }

const productWith = (over: Partial<Product> = {}, lot = testedLot): Product => ({
  id: 2, name: 'Bellam Block', jaggery_type: 'SUGARCANE', jaggery_type_display: 'Sugarcane',
  description: 'A block of jaggery.', subtitle: 'Set in wooden moulds', use_cases: ['chai'], nutrition: {},
  rating: '4.9', review_count: 84, is_published: true, is_available: true, gst_rate: '5.00',
  current_lot: lot,
  variants: [{
    id: 3, sku: 'BLK-500', form: 'BLOCK', form_display: 'Block', pack_size_grams: 500,
    price: '180.00', mrp: '210.00', is_sample: false, is_active: true, is_available: true,
    available_quantity: 12, current_lot: lot,
  }],
  ...over,
})

const order: Order = {
  id: 7, code: 'VAJ-0007', status: 'PAID', status_display: 'Paid', payment_method: 'UPI',
  ship_name: 'Test Customer', ship_phone: '+919000000001', ship_line: '1 Mill Road', ship_pincode: '531001', ship_city: 'Testpur', ship_state: 'Andhra Pradesh',
  subtotal: '360.00', discount: '0.00', shipping: '49.00', tax: '18.00', total: '427.00',
  coupon_code: '', reserved_kg: '1.00', created_at: '2026-01-01T00:00:00Z',
  items: [{
    id: 1, variant: 3, variant_sku: 'BLK-500', product_name: 'Bellam Block', form: 'BLOCK',
    pack_size_grams: 500, lot_code: 'AJ-114', quantity: 2, unit_price: '180.00', line_total: '360.00',
  }],
}

const certificate: Certificate = {
  lot: 'AJ-114', pressed_on: '2026-01-12', best_before: '2026-10-12', mill: 'Test Mill', farms: 'Test Farm',
  sulphur: 'Not detected', moisture_pct: '4.1', lab: 'Test Lab', report_date: '2026-01-13',
  fssai_licence: '11111111111111', production_log: [],
}

const tracking: Tracking = {
  order: 'VAJ-0007', status: 'SHIPPED', status_display: 'Shipped', placed_at: '2026-01-01T00:00:00Z',
  items: order.items,
  shipment: {
    courier: 'Test Courier', awb: 'TC1', status: 'IN_TRANSIT', status_display: 'In transit',
    expected_delivery: null, delivery_partner_name: '', delivery_partner_phone: '',
    map_latitude: '17.68', map_longitude: '83.21', events: [],
  },
}

let product = productWith()

vi.mock('../api/client', async () => {
  const actual = await vi.importActual<typeof import('../api/client')>('../api/client')
  return {
    ...actual,
    fetchOffers: vi.fn(async () => []),
    fetchProduct: vi.fn(async () => product),
    fetchProducts: vi.fn(async () => [product]),
    fetchOrder: vi.fn(async () => order),
    fetchOrderPayment: vi.fn(async (): Promise<OrderPayment> => ({
      payment_state: 'PAID', payment_state_display: 'Paid', amount: order.total, handling_fee: '0.00',
      paid_at: order.created_at, reference: 'pay_1', refunds: [],
    })),
    fetchCertificate: vi.fn(),
    fetchSeller: vi.fn(async () => ({
      packer_name: '', packer_address: '', customer_care_phone: '', customer_care_email: '', fssai_licence: '',
    })),
    fetchTracking: vi.fn(async () => tracking),
  }
})

function host(node: React.ReactNode, path = '/', route = '*') {
  return render(
    <CartProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path={route} element={node} /></Routes>
      </MemoryRouter>
    </CartProvider>,
  )
}

const pageText = () => document.body.textContent

beforeEach(() => {
  localStorage.clear()
  product = productWith()
  vi.mocked(fetchCertificate).mockReset().mockResolvedValue(certificate)
})

describe('ratings and reviews stay hidden while the shop collects none', () => {
  const cases = [
    ['a sample rating', { rating: '4.9', review_count: 84 }],
    ['no reviews', { rating: '0.0', review_count: 0 }],
  ] as const

  it.each(cases)('the product card with %s shows no rating', async (_name, over) => {
    product = productWith(over)
    host(<ListingRevamp />)

    const card = (await screen.findByRole('link', { name: 'Bellam Block' })).closest('article')!
    expect(card).not.toHaveTextContent('★')
    expect(card).not.toHaveTextContent(`(${over.review_count})`)
    expect(within(card).queryByLabelText(/out of 5|reviews/i)).not.toBeInTheDocument()
  })

  it.each(cases)('the product page with %s shows no rating, review or testimonial', async (_name, over) => {
    product = productWith(over)
    host(<ProductDetailRevamp />, '/shop/2', '/shop/:id')

    await screen.findByRole('heading', { name: 'Bellam Block' })
    expect(pageText()).not.toContain('★')
    expect(pageText()).not.toMatch(/reviews|verified buyer|what kitchens say/i)
  })

  it('the shop cannot be sorted by rating', async () => {
    host(<ListingRevamp />)

    const sort = await screen.findByLabelText('Sort products')
    expect(within(sort).getAllByRole('option').map((option) => option.textContent))
      .toEqual(['Featured', 'Price · low to high', 'Price · high to low'])
  })
})

describe("the shop's FSSAI licence", () => {
  const recorded = (fssai_licence: string) => vi.mocked(fetchSeller).mockResolvedValue({
    packer_name: '', packer_address: '', customer_care_phone: '', customer_care_email: '', fssai_licence,
  })

  it('is not mentioned while the shop has none on record', async () => {
    recorded('')
    host(<AppShell />)

    expect(await screen.findByText('Free shipping over ₹799')).toBeInTheDocument()
    expect(pageText()).not.toMatch(/FSSAI/i)
    expect(screen.getByText('Anakapalli, Andhra Pradesh · Replaced if it hardens.')).toBeInTheDocument()
  })

  it('shows in the top bar and the footer when the shop has it on record', async () => {
    recorded('22222222222222')
    host(<AppShell />)

    expect(await screen.findByText('Free shipping over ₹799 · FSSAI 22222222222222')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toHaveTextContent('FSSAI 22222222222222 · Anakapalli, Andhra Pradesh')
  })
})

describe("a lot's lab facts show only when it has a report", () => {
  it('home shows the lab and sulphur result of a lot with a report', async () => {
    host(<HomeRevamp />)

    expect(await screen.findByText('Test Lab')).toBeInTheDocument()
    expect(screen.getByText('Not detected')).toBeInTheDocument()
  })

  it('home shows only the dates of a lot without a report, and no fixed nutrition figures', async () => {
    product = productWith({}, untestedLot)
    host(<HomeRevamp />)

    expect(await screen.findByText('2026-01-12')).toBeInTheDocument()
    expect(screen.queryByText('Laboratory')).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(pageText()).not.toMatch(/\d mg|sulphur/i)
  })

  it('home does not say that no lot is open when the catalog could not be read', async () => {
    vi.mocked(fetchProducts).mockRejectedValueOnce(new Error('offline'))
    host(<HomeRevamp />)

    expect(screen.getByText('Reading the open lot…')).toBeInTheDocument()
    expect(await screen.findByText('The open lot could not be read.')).toBeInTheDocument()
    expect(screen.queryByText('No sellable lot is open.')).not.toBeInTheDocument()

    const record = screen.getByText('The open lot could not be read.').parentElement!
    await userEvent.click(within(record).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Test Lab')).toBeInTheDocument()
  })

  it.each([
    ['with a report', testedLot, ['iron mg', 'Lot moisture']],
    ['without a report', untestedLot, ['iron mg']],
  ])('the nutrition tab takes lab results only from a lot %s', async (_name, lot, facts) => {
    product = productWith({ nutrition: { iron_mg: '11.4', sulphur: 'None', Sulfur_ppm: '0', moisture_pct: '4.1' } }, lot)
    host(<ProductDetailRevamp />, '/shop/2', '/shop/:id')
    await userEvent.click(await screen.findByRole('tab', { name: 'Nutrition' }))

    expect(screen.getByText('11.4')).toBeInTheDocument()
    expect(screen.queryAllByText(/^(iron|sul|moisture|lot moisture)/i).map((fact) => fact.textContent)).toEqual(facts)
  })

  it('the nutrition tab says so when the record holds only lab results and the lot has no report', async () => {
    product = productWith({ nutrition: { sulphur: 'None' } }, untestedLot)
    host(<ProductDetailRevamp />, '/shop/2', '/shop/:id')
    await userEvent.click(await screen.findByRole('tab', { name: 'Nutrition' }))

    expect(screen.getByText('No nutrition values have been published yet.')).toBeInTheDocument()
  })

  it.each([
    ['with a report', testedLot, true],
    ['without a report', untestedLot, false],
  ])('the traceability tab of a lot %s', async (_name, lot, hasReport) => {
    product = productWith({}, lot)
    host(<ProductDetailRevamp />, '/shop/2', '/shop/:id')
    await userEvent.click(await screen.findByRole('tab', { name: 'Traceability' }))

    const steps = within(screen.getByLabelText('Proof for lot AJ-114'))
    expect(steps.queryAllByText('Lab report')).toHaveLength(hasReport ? 1 : 0)
    expect(steps.queryAllByText('Test Lab · sulphur Not detected')).toHaveLength(hasReport ? 1 : 0)
    // The numbers run on without a gap.
    expect(steps.getAllByText(/^\d\d$/).map((number) => number.textContent))
      .toEqual(['01', '02', '03', '04', '05'].slice(0, hasReport ? 5 : 4))
  })
})

describe('order confirmation claims', () => {
  const open = async () => {
    host(<ConfirmationRevamp />, '/order/7', '/order/:id')
    await screen.findByRole('heading', { name: 'VAJ-0007' })
  }

  it('promises no certificate while the order is loading', async () => {
    host(<ConfirmationRevamp />, '/order/7', '/order/:id')

    expect(screen.getByText('Opening your order…')).toBeInTheDocument()
    expect(pageText()).not.toMatch(/certificate/i)
    await screen.findByRole('heading', { name: 'VAJ-0007' })
  })

  it('does not claim a message was sent', async () => {
    await open()

    expect(pageText()).not.toMatch(/email|whatsapp/i)
  })

  it("shows the lot's certificate, with the licence on its report, when there is one", async () => {
    await open()

    expect(screen.getByText('Test Lab')).toBeInTheDocument()
    expect(screen.getByText('FSSAI 11111111111111 · Best before 2026-10-12')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View lab proof' })).toBeInTheDocument()
  })

  it('offers no lab proof and promises no certificate for a lot without a cleared report', async () => {
    vi.mocked(fetchCertificate).mockRejectedValue(new Error('This lot has no cleared certificate.'))
    await open()

    expect(screen.getByText('A certificate shows here only if this lot has a cleared lab report.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'View lab proof' })).not.toBeInTheDocument()
    expect(pageText()).not.toMatch(/FSSAI|verified lot/i)
  })

  it('leaves out every fact the report and origin record do not have', async () => {
    vi.mocked(fetchCertificate).mockResolvedValue({
      ...certificate, fssai_licence: '', moisture_pct: '', best_before: '', mill: '', farms: '',
    })
    await open()

    const card = screen.getByText('Test Lab').closest('section')!
    expect(within(card).getAllByRole('term').map((term) => term.textContent)).toEqual(['Pressed', 'Sulphur', 'Lab'])
    expect(card).not.toHaveTextContent(/FSSAI|best before/i)
  })

  it('keeps the best-before date when only the licence is missing', async () => {
    vi.mocked(fetchCertificate).mockResolvedValue({ ...certificate, fssai_licence: '' })
    await open()

    expect(screen.getByText('Best before 2026-10-12')).toBeInTheDocument()
  })
})

it('tracking does not claim to know where the parcel is', async () => {
  host(<TrackingRevamp />, '/order/7/tracking', '/order/:id/tracking')

  expect(await screen.findByText('In this parcel')).toBeInTheDocument()
  expect(pageText()).not.toMatch(/live courier|live location|17\.68|your parcel/i)
})

it('the bag claims no fixed saving on the 1 kg block and no check of the lot', async () => {
  localStorage.setItem('jaggery_cart', JSON.stringify([{
    variantId: 3, name: 'Bellam Block', sku: 'BLK-500', price: '180.00',
    packSizeGrams: 500, formDisplay: 'Block', quantity: 1, gstRate: '5.00',
  }]))
  host(<BagRevamp />)

  expect(await screen.findByRole('link', { name: 'See the 1 kg block' })).toBeInTheDocument()
  expect(pageText()).not.toMatch(/saves|\d%|lot checked/i)
})
