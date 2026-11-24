import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchOrder, type Order } from '../api/client'

// Order placed — the receipt (design 1c). Shows the order code + totals and a link to
// live tracking.
export function Confirmation() {
  const { id } = useParams()
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchOrder(Number(id))
      .then(setOrder)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load order.'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) return <section className="container"><div className="loading">Loading…</div></section>
  if (error || !order) return <section className="container"><p className="muted">{error || 'Not found.'}</p></section>

  return (
    <section className="container form-narrow" style={{ paddingTop: 40 }}>
      <span className="eyebrow">Thank you</span>
      <h1>Order {order.code} placed</h1>
      <p className="muted">A confirmation is on its way. We ship within 24 hours.</p>

      <table className="bag-table">
        <thead><tr><th>Item</th><th>Qty</th><th>Line</th></tr></thead>
        <tbody>
          {order.items.map((it) => (
            <tr key={it.id}><td>{it.product_name}</td><td>{it.quantity}</td><td>₹{it.line_total}</td></tr>
          ))}
        </tbody>
      </table>

      <div className="summary">
        <div><span>Subtotal</span><span>₹{order.subtotal}</span></div>
        <div><span>Discount</span><span>−₹{order.discount}</span></div>
        <div><span>Shipping</span><span>₹{order.shipping}</span></div>
        <div className="grand"><span>Total paid</span><span>₹{order.total}</span></div>
      </div>

      <Link to={`/order/${order.id}/tracking`} className="btn">Track this order</Link>
    </section>
  )
}
