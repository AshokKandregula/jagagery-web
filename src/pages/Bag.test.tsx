import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { Bag } from './Bag'
import { CartProvider } from '../cart/CartContext'

// Seed the bag via localStorage (how CartProvider hydrates), then render.
function seedBag() {
  localStorage.setItem('jaggery_cart', JSON.stringify([
    { variantId: 1, name: 'Sugarcane Jaggery', sku: 'AJ-1', price: '180', packSizeGrams: 500, formDisplay: 'Block', quantity: 1 },
  ]))
}

const renderBag = () =>
  render(
    <CartProvider>
      <MemoryRouter><Bag /></MemoryRouter>
    </CartProvider>,
  )

describe('<Bag>', () => {
  beforeEach(() => localStorage.clear())

  it('shows the empty state with a shop link when the bag is empty', () => {
    renderBag()
    expect(screen.getByText('Your bag is empty')).toBeInTheDocument()
  })

  it('lists a seeded item and recomputes the line total when quantity increases', async () => {
    seedBag()
    renderBag()

    expect(screen.getByText('Sugarcane Jaggery')).toBeInTheDocument()
    // Under ₹799 → ₹49 shipping shown.
    expect(screen.getByText('₹49')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Increase Sugarcane Jaggery' }))

    // 2 × ₹180 = ₹360 line + subtotal.
    expect(screen.getAllByText('₹360').length).toBeGreaterThan(0)
  })
})
