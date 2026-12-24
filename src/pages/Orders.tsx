import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchOrderHistory, getToken, SignedOutError, type OrderHistoryRow } from '../api/client'
import { OrdersSignIn } from '../components/OrdersSignIn'
import { PayNow } from '../components/PayNow'
import { formatTime, productLine } from '../orders/orderFacts'

export function Orders() {
  const [orders, setOrders] = useState<OrderHistoryRow[] | null>(null)
  const [nextBefore, setNextBefore] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [signedOut, setSignedOut] = useState(() => !getToken())

  const load = useCallback((before: number | undefined, isCurrent: () => boolean) => {
    setBusy(true)
    setError('')
    fetchOrderHistory(before)
      .then((page) => {
        if (!isCurrent()) return
        setOrders((shown) => (before === undefined || !shown ? page.results : [...shown, ...page.results]))
        setNextBefore(page.next_before)
      })
      .catch((reason: unknown) => {
        if (!isCurrent()) return
        if (reason instanceof SignedOutError) setSignedOut(true)
        else setError(reason instanceof Error ? reason.message : 'Could not load your orders.')
      })
      .finally(() => { if (isCurrent()) setBusy(false) })
  }, [])

  useEffect(() => {
    if (signedOut) return undefined
    let cancelled = false
    load(undefined, () => !cancelled)
    return () => { cancelled = true }
  }, [load, signedOut])

  if (signedOut) return <OrdersSignIn next="/orders" />
  if (!orders && error) {
    return (
      <section className="container page-top state-panel orders-page">
        <p role="alert">{error}</p>
        <button className="btn ghost" type="button" onClick={() => load(undefined, () => true)}>Try again</button>
      </section>
    )
  }
  if (!orders) {
    return <section className="container"><div className="loading" role="status">Loading your orders…</div></section>
  }
  if (orders.length === 0) {
    return (
      <section className="container empty-state page-top orders-page">
        <h1>No orders yet.</h1>
        <p>Your orders, their parcels and their certificates will be here.</p>
        <Link to="/shop" className="btn">Shop this harvest</Link>
      </section>
    )
  }
  return (
    <section className="container page-top orders-page">
      <h1>Your orders</h1>
      <div className="order-list">
        {orders.map((order) => <OrderRow key={order.id} order={order} />)}
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      {nextBefore !== null && (
        <button className="btn ghost" type="button" disabled={busy} onClick={() => load(nextBefore, () => true)}>
          {busy ? 'Loading…' : 'Show older orders'}
        </button>
      )}
    </section>
  )
}

function OrderRow({ order }: { order: OrderHistoryRow }) {
  const isUnpaid = order.payment_state === 'AWAITING_PAYMENT'
  return (
    <article className={isUnpaid ? 'order-row unpaid' : 'order-row'} aria-label={order.code}>
      <div>
        <h2>{order.code}</h2>
        <p className="muted">{formatTime(order.created_at)}</p>
        <ul>
          {order.products.map((product) => {
            const line = productLine(product)
            return <li key={line}>{line}</li>
          })}
        </ul>
        <Link className="text-link" to={`/orders/${order.id}`} aria-label={`Details of order ${order.code}`}>
          See details
        </Link>
      </div>
      <div className="order-row-side">
        <strong>₹{order.amount}</strong>
        <span>{order.status_display}</span>
        <span className="muted">{order.payment_state_display}</span>
        {isUnpaid && <PayNow order={order} amount={order.amount} />}
      </div>
    </article>
  )
}
