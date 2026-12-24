import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from './api/client'
import { AppShell } from './AppShell'
import { CartProvider } from './cart/CartContext'

vi.mock('./api/client', async (actual) => ({
  ...(await actual<typeof api>()),
  fetchProducts: vi.fn(),
  fetchSeller: vi.fn(),
}))

const seller: api.Seller = {
  packer_name: '', packer_address: '', customer_care_phone: '', customer_care_email: '', fssai_licence: '',
}

function open() {
  render(<MemoryRouter><CartProvider><AppShell /></CartProvider></MemoryRouter>)
}

describe('<AppShell>', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.mocked(api.fetchProducts).mockResolvedValue([])
  })

  it('shows the licence number the shop has recorded', async () => {
    vi.mocked(api.fetchSeller).mockResolvedValue({ ...seller, fssai_licence: 'TEST-LICENCE' })
    open()
    expect(await screen.findAllByText(/FSSAI TEST-LICENCE/)).toHaveLength(2)
  })

  it('claims no licence when none is recorded', async () => {
    vi.mocked(api.fetchSeller).mockResolvedValue(seller)
    open()
    await screen.findByText('The catalog is being prepared.')
    expect(screen.queryByText(/FSSAI/)).toBeNull()
  })
})
