import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as client from '../api/client'
import { Offers, offerText } from './Offers'

const offer = (over: Partial<client.Offer> = {}): client.Offer => ({
  code: 'HARVEST10', percent_off: 10, amount_off: null, min_subtotal: '500.00', ...over,
})

describe('offerText', () => {
  it('describes a percentage offer with a minimum', () => {
    expect(offerText(offer())).toBe('10% off orders over ₹500')
  })

  it('describes a flat offer with a minimum', () => {
    expect(offerText(offer({ percent_off: null, amount_off: '50.00', min_subtotal: '799.00' })))
      .toBe('₹50 off orders over ₹799')
  })

  it('leaves out the minimum when there is none', () => {
    expect(offerText(offer({ min_subtotal: '0.00' }))).toBe('10% off')
  })
})

describe('<Offers>', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('lists each advertised code with what it gives', async () => {
    vi.spyOn(client, 'fetchOffers').mockResolvedValue([
      offer(),
      offer({ code: 'FLAT50', percent_off: null, amount_off: '50.00', min_subtotal: '799.00' }),
    ])

    render(<Offers />)

    expect(await screen.findByText('HARVEST10')).toBeInTheDocument()
    expect(screen.getByText('10% off orders over ₹500')).toBeInTheDocument()
    expect(screen.getByText('FLAT50')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Offers' })).toBeInTheDocument()
  })

  it('renders nothing when there are no offers', async () => {
    const spy = vi.spyOn(client, 'fetchOffers').mockResolvedValue([])
    const { container } = render(<Offers />)
    await waitFor(() => expect(spy).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing when offers cannot be loaded', async () => {
    // Offers are a nice-to-have: a failure must never break the bag.
    const spy = vi.spyOn(client, 'fetchOffers').mockRejectedValue(new Error('offline'))
    const { container } = render(<Offers />)
    await waitFor(() => expect(spy).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })
})
