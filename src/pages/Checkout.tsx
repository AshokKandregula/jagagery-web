import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createOrder, getToken } from '../api/client'
import { useCart } from '../cart/CartContext'
import { shippingFor } from '../cart/cartMath'

// Checkout (design 1c/3c): delivery address + coupon + payment method. The server
// recomputes all money, so we only send items + address; totals here are a preview.
const PAYMENTS = [
  { key: 'UPI', label: 'UPI' },
  { key: 'CARD', label: 'Card' },
  { key: 'NETBANKING', label: 'Net banking' },
  { key: 'COD', label: 'Cash on delivery' },
]

export function Checkout() {
  const navigate = useNavigate()
  const { items, subtotalValue, clear } = useCart()

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [line, setLine] = useState('')
  const [city, setCity] = useState('')
  const [pincode, setPincode] = useState('')
  const [state, setState] = useState('')
  const [coupon, setCoupon] = useState('')
  const [payment, setPayment] = useState('UPI')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!getToken()) {
    return (
      <section className="container form-narrow" style={{ paddingTop: 40 }}>
        <h1>Almost there</h1>
        <p className="muted">Please sign in to place your order.</p>
        <Link to="/account" className="btn">Sign in</Link>
      </section>
    )
  }
  if (items.length === 0) {
    return (
      <section className="container" style={{ paddingTop: 40 }}>
        <h1>Your bag is empty</h1>
        <Link to="/shop" className="btn">Shop the harvest</Link>
      </section>
    )
  }

  async function place(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const order = await createOrder({
        items: items.map((i) => ({ variant: i.variantId, quantity: i.quantity })),
        address: { name, phone, line, city, pincode, state },
        coupon: coupon || undefined,
        payment_method: payment,
      })
      clear()
      navigate(`/order/${order.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.')
    } finally { setBusy(false) }
  }

  const shipping = shippingFor(subtotalValue)

  return (
    <section className="container checkout" style={{ paddingTop: 40 }}>
      <h1>Checkout</h1>
      {error && <div className="error" role="alert">{error}</div>}
      <form onSubmit={place} className="checkout-grid">
        <div className="stack">
          <h2>Where should it go?</h2>
          <label>Full name<input aria-label="Full name" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label>Phone<input aria-label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <label>Address<input aria-label="Address" value={line} onChange={(e) => setLine(e.target.value)} /></label>
          <label>City<input aria-label="City" value={city} onChange={(e) => setCity(e.target.value)} /></label>
          <label>Pincode<input aria-label="Pincode" value={pincode} onChange={(e) => setPincode(e.target.value)} /></label>
          <label>State<input aria-label="State" value={state} onChange={(e) => setState(e.target.value)} /></label>

          <h2>Payment</h2>
          <select aria-label="Payment method" value={payment} onChange={(e) => setPayment(e.target.value)}>
            {PAYMENTS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </div>

        <aside className="summary">
          <h2>Order</h2>
          {items.map((i) => (
            <div key={i.variantId} className="line"><span>{i.name} × {i.quantity}</span><span>₹{(Number(i.price) * i.quantity).toFixed(0)}</span></div>
          ))}
          <label>Coupon<input aria-label="Coupon" value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="HARVEST10" /></label>
          <div><span>Subtotal</span><span>₹{subtotalValue.toFixed(0)}</span></div>
          <div><span>Shipping</span><span>{shipping === 0 ? 'Free' : `₹${shipping}`}</span></div>
          <button className="btn" type="submit" disabled={busy || !name || !line || !city || !pincode || !state}>
            {busy ? 'Placing…' : 'Place order'}
          </button>
        </aside>
      </form>
    </section>
  )
}
