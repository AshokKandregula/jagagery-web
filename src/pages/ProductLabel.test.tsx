import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api/client'
import { CartProvider } from '../cart/CartContext'
import { ProductDetailRevamp } from './ProductDetailRevamp'

vi.mock('../api/client', async (actual) => ({
  ...(await actual<typeof api>()),
  fetchProduct: vi.fn(),
  fetchSeller: vi.fn(),
}))

const pack = (id: number, grams: number, mrp: string, perKg: string): api.Variant => ({
  id, sku: `BLK-${grams}`, form: 'BLOCK', form_display: 'Block', pack_size_grams: grams,
  price: '100.00', mrp, unit_price_per_kg: perKg, is_sample: false, is_active: true,
  is_available: true, available_quantity: 4, current_lot: null,
})
const product: api.Product = {
  id: 1, name: 'Test Block', jaggery_type: 'SUGARCANE', jaggery_type_display: 'Sugarcane', description: '',
  subtitle: '', use_cases: [], nutrition: {}, rating: '0.0', review_count: 0, is_published: true,
  is_available: true, current_lot: null, country_of_origin: 'India', organic_certificate: null,
  variants: [pack(1, 500, '110.00', '200.00'), pack(2, 1000, '210.00', '100.00')],
}
const seller: api.Seller = {
  packer_name: 'Test Packer', packer_address: '1 Test Road', customer_care_phone: '',
  customer_care_email: '', fssai_licence: 'TEST-LICENCE',
}

function open() {
  render(
    <MemoryRouter initialEntries={['/shop/1']}>
      <CartProvider>
        <Routes><Route path="/shop/:id" element={<ProductDetailRevamp />} /></Routes>
      </CartProvider>
    </MemoryRouter>,
  )
  return screen.findByRole('region', { name: 'What the label says' })
}

const rowValue = (label: HTMLElement, term: string) => (
  within(label).getByText(term).nextElementSibling?.textContent
)

describe('label facts on <ProductDetailRevamp>', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.mocked(api.fetchProduct).mockResolvedValue(product)
    vi.mocked(api.fetchSeller).mockResolvedValue(seller)
  })

  it('shows the facts of the product and the shop, and names a missing one', async () => {
    const label = await open()

    await within(label).findByText('Test Packer')
    expect(rowValue(label, 'Net quantity')).toBe('500 g')
    expect(rowValue(label, 'Country of origin')).toBe('India')
    expect(rowValue(label, 'FSSAI licence number')).toBe('TEST-LICENCE')
    expect(rowValue(label, 'Customer care')).toBe('Not given yet')
  })

  it('follows the chosen pack', async () => {
    const user = userEvent.setup()
    const label = await open()

    await user.click(screen.getByRole('button', { name: /1kg/ }))

    expect(rowValue(label, 'Net quantity')).toBe('1 kg')
    expect(rowValue(label, 'MRP (including all taxes)')).toBe('₹210.00')
    expect(rowValue(label, 'Unit price')).toBe('₹100.00 per kg')
  })

  it('says the shop details did not load instead of calling them missing, and tries again', async () => {
    vi.mocked(api.fetchSeller).mockRejectedValueOnce(new Error('We could not load the packer’s details.'))
    const user = userEvent.setup()
    const label = await open()

    expect(await within(label).findByRole('alert')).toHaveTextContent('We could not load the packer’s details.')
    expect(within(label).queryByText('Packed by')).toBeNull()

    await user.click(within(label).getByRole('button', { name: 'Try again' }))

    expect(await within(label).findByText('Test Packer')).toBeInTheDocument()
    expect(within(label).queryByRole('alert')).toBeNull()
  })
})
