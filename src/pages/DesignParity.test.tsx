import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CartProvider } from '../cart/CartContext'
import type { Product } from '../api/client'
import { HomeRevamp } from './HomeRevamp'
import { ListingRevamp } from './ListingRevamp'

const products: Product[] = [
  {
    id: 1,
    name: 'Anakapalli Bellam Block',
    subtitle: 'Fresh-pressed in wooden moulds',
    description: 'Single-origin.',
    jaggery_type: 'SUGARCANE',
    jaggery_type_display: 'Sugarcane',
    use_cases: ['chai', 'payasam'],
    nutrition: { iron_mg: '11.4', sucrose_g: '72', sulphur: 'None' },
    rating: '4.9', review_count: 84, is_published: true, is_available: true,
    current_lot: {
      id: 1, code: 'AJ-114', pressed_on: '2026-01-12', best_before: '2026-10-12',
      pressed_kg: '1240.00', remaining_kg: '310.00', purity_note: 'Single origin',
      sulphur: 'Not detected', moisture_pct: '4.1', lab: 'Envirocare Labs',
      mill: 'Anakapalli, Andhra Pradesh', farms: 'Sattiraju Cooperative',
    },
    variants: [{ id: 1, sku: 'VAJ-SUG-BLK-500', form: 'BLOCK', form_display: 'Block', pack_size_grams: 500, price: '180.00', mrp: '210.00', is_sample: false, is_active: true, is_available: true, available_quantity: 20, current_lot: {
      id: 1, code: 'AJ-114', pressed_on: '2026-01-12', best_before: '2026-10-12',
      pressed_kg: '1240.00', remaining_kg: '310.00', purity_note: 'Single origin',
      sulphur: 'Not detected', moisture_pct: '4.1', lab: 'Envirocare Labs',
      mill: 'Anakapalli, Andhra Pradesh', farms: 'Sattiraju Cooperative',
    } }],
  },
]

vi.mock('../api/client', async () => {
  const actual = await vi.importActual<typeof import('../api/client')>('../api/client')
  return { ...actual, fetchProducts: vi.fn(async () => products) }
})

function renderPage(node: React.ReactNode) {
  return render(<CartProvider><MemoryRouter>{node}</MemoryRouter></CartProvider>)
}

describe('customer design parity', () => {
  beforeEach(() => localStorage.clear())

  it('renders the provenance process, the current lot with its lab record and founder note on home', async () => {
    renderPage(<HomeRevamp />)
    expect(await screen.findByText('From cane to block')).toBeInTheDocument()
    expect(screen.getAllByText('AJ-114').length).toBeGreaterThan(0)
    expect(screen.getByText('Envirocare Labs')).toBeInTheDocument()
    expect(screen.getByText(/nothing gets blended/i)).toBeInTheDocument()
  })

  it('offers form, pack-size, use-case and sort controls on listing', async () => {
    renderPage(<ListingRevamp />)
    expect(await screen.findByText('Anakapalli Bellam Block')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '500g' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chai' })).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Sort products'), 'price-asc')
    expect(screen.getByLabelText('Sort products')).toHaveValue('price-asc')
  })
})
