import { useEffect, useState } from 'react'
import { fetchOffers, type Offer } from '../api/client'

// "10% off orders over ₹500" / "₹50 off" — what one advertised code gives.
// Amounts arrive as decimal strings (₹); they are only formatted here, never
// used to work out a total. The server decides the real discount at checkout.
export function offerText(offer: Offer): string {
  const rupees = (value: string) => `₹${Number(value).toFixed(0)}`
  const gives = offer.percent_off
    ? `${offer.percent_off}% off`
    : offer.amount_off
      ? `${rupees(offer.amount_off)} off`
      : 'Discount'
  return Number(offer.min_subtotal) > 0
    ? `${gives} orders over ${rupees(offer.min_subtotal)}`
    : gives
}

// Advertised discount codes. A nice-to-have: while loading, when there are
// none, or when the request fails, it renders nothing rather than get in the
// way of the bag.
export function Offers() {
  const [offers, setOffers] = useState<Offer[]>([])

  useEffect(() => {
    let cancelled = false
    fetchOffers()
      .then((list) => { if (!cancelled) setOffers(list) })
      .catch(() => { /* stay hidden */ })
    return () => { cancelled = true }
  }, [])

  if (offers.length === 0) return null
  return (
    <section className="offers" aria-label="Offers">
      <span className="eyebrow">Offers</span>
      <ul>
        {offers.map((offer) => (
          <li key={offer.code}>
            <span className="offer-code">{offer.code}</span>
            <span>{offerText(offer)}</span>
          </li>
        ))}
      </ul>
      <small>Enter the code at checkout. The discount is confirmed when you place the order.</small>
    </section>
  )
}
