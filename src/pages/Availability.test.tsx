import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CartProvider } from '../cart/CartContext'
import type { Product } from '../api/client'
import { HomeRevamp } from './HomeRevamp'
import { ListingRevamp } from './ListingRevamp'
import { ProductDetailRevamp } from './ProductDetailRevamp'

const lot = {
  id: 9,
  code: 'AJ-209',
  pressed_on: '2026-08-20',
  best_before: '2027-02-20',
  pressed_kg: '640.00',
  remaining_kg: '180.00',
  purity_note: 'Single origin',
  sulphur: null,
  moisture_pct: null,
  lab: '',
  mill: '',
  farms: '',
}

const products: Product[] = [
  {
    id: 1,
    name: 'Catalog Preview',
    jaggery_type: 'SUGARCANE',
    jaggery_type_display: 'Sugarcane',
    description: 'Published before its first stock allocation.',
    subtitle: 'Coming from the next pressing',
    use_cases: ['chai'],
    nutrition: {},
    rating: '0.0',
    review_count: 0,
    is_published: true,
    is_available: false,
    current_lot: null,
    variants: [{
      id: 1,
      sku: 'VAJ-PRE-BLK-250',
      form: 'BLOCK',
      form_display: 'Block',
      pack_size_grams: 250,
      price: '95.00',
      mrp: '110.00',
      is_sample: true,
      is_active: true,
      is_available: false,
      available_quantity: 0,
      current_lot: null,
    }],
  },
  {
    id: 2,
    name: 'Anakapalli Bellam Block',
    jaggery_type: 'SUGARCANE',
    jaggery_type_display: 'Sugarcane',
    description: 'Single-origin jaggery.',
    subtitle: 'Fresh-pressed in wooden moulds',
    use_cases: ['chai', 'payasam'],
    nutrition: { iron_mg: '11.4' },
    rating: '4.9',
    review_count: 84,
    is_published: true,
    is_available: true,
    current_lot: lot,
    variants: [
      {
        id: 2,
        sku: 'VAJ-SUG-BLK-250',
        form: 'BLOCK',
        form_display: 'Block',
        pack_size_grams: 250,
        price: '95.00',
        mrp: '110.00',
        is_sample: true,
        is_active: true,
        is_available: false,
        available_quantity: 0,
        current_lot: null,
      },
      {
        id: 3,
        sku: 'VAJ-SUG-BLK-500',
        form: 'BLOCK',
        form_display: 'Block',
        pack_size_grams: 500,
        price: '180.00',
        mrp: '210.00',
        is_sample: false,
        is_active: true,
        is_available: true,
        available_quantity: 12,
        current_lot: lot,
      },
    ],
  },
]

vi.mock('../api/client', async () => {
  const actual = await vi.importActual<typeof import('../api/client')>('../api/client')
  return {
    ...actual,
    fetchProducts: vi.fn(async () => products),
    fetchProduct: vi.fn(async () => products[1]),
    fetchSeller: vi.fn(async () => { throw new Error('not under test') }),
  }
})

function host(node: React.ReactNode, initialEntry = '/') {
  return render(
    <CartProvider>
      <MemoryRouter initialEntries={[initialEntry]}>{node}</MemoryRouter>
    </CartProvider>,
  )
}

describe('inventory-owned public availability', () => {
  beforeEach(() => localStorage.clear())

  it('keeps a published out-of-stock product listed with purchase disabled', async () => {
    host(<ListingRevamp />, '/shop')

    const name = await screen.findByText('Catalog Preview')
    const card = name.closest('article')
    expect(card).not.toBeNull()
    expect(within(card!).getByText('Out of stock')).toBeInTheDocument()
    expect(within(card!).getByRole('button', { name: 'Add to bag' })).toBeDisabled()
  })

  it('uses the first genuinely sellable lot instead of fabricating proof', async () => {
    host(<HomeRevamp />)

    expect(await screen.findAllByText('AJ-209')).not.toHaveLength(0)
    expect(screen.queryByText('AJ-114')).not.toBeInTheDocument()
    expect(screen.queryByText(/cleared before a product is published/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/laboratory checks/i)).not.toBeInTheDocument()
  })

  it('makes the selected variant control lot proof and purchase state', async () => {
    host(<ProductDetailRevamp />, '/shop/2')

    const add = await screen.findByRole('button', { name: /add to bag/i })
    expect(add).toBeEnabled()
    expect(screen.getAllByText(/AJ-209/).length).toBeGreaterThan(0)

    await userEvent.click(screen.getByRole('button', { name: /250g block/i }))

    expect(add).toBeDisabled()
    expect(screen.getByText('This pack is currently out of stock.')).toBeInTheDocument()
    expect(screen.getByText(/active pack is allocated to current stock/i)).toBeInTheDocument()
    expect(screen.queryByText(/Proof for lot AJ-209/i)).not.toBeInTheDocument()
  })
})
