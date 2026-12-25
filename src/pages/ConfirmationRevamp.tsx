import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchCertificate, fetchOrder, fetchOrderPayment, type Certificate, type Order, type OrderPayment } from '../api/client'
import { isBagOfOrder } from '../cart/bagOrder'
import { useCart } from '../cart/CartContext'
import { payForOrder } from '../payments/payForOrder'

export function ConfirmationRevamp() {
  const { id } = useParams(); const [order, setOrder] = useState<Order | null>(null), [certificate, setCertificate] = useState<Certificate | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState('')
  const { items, clear } = useCart()
  // However the payment became known, the bag this order was made from must not be bought twice.
  function show(value: Order) {
    setOrder(value)
    if (!value.payment_due_at && value.status !== 'CANCELLED' && isBagOfOrder(items, value)) clear()
  }
  const load = () => { setLoading(true); setError(''); fetchOrder(Number(id)).then(async (value) => { show(value); const lot = value.items.find((item) => item.lot_code)?.lot_code; if (lot) try { setCertificate(await fetchCertificate(lot)) } catch { setCertificate(null) } }).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load order.')).finally(() => setLoading(false)) }
  useEffect(load, [id])
  if (loading) return <section className="container"><div className="loading">Opening your order…</div></section>
  if (error || !order) return <section className="container page-top state-panel"><p>{error || 'Order not found.'}</p><button className="btn ghost" onClick={load}>Try again</button></section>
  if (order.payment_due_at) return <UnpaidOrder order={order} onPaid={load} onUpdate={show} />
  if (order.status === 'CANCELLED') return <CancelledOrder code={order.code} />
  return <section className="confirmation"><header className="confirmed-hero"><div className="container"><span className="confirm-mark">✓</span><span className="eyebrow">Order confirmed</span><h1>{order.code}</h1><p>It leaves the mill tomorrow. We reserved <strong>{order.reserved_kg} kg</strong> from lot {order.items[0]?.lot_code || 'current'}.</p></div></header><div className="container confirmation-grid"><div><section className="certificate" id="certificate"><div className="certificate-head"><span>Certificate of origin</span><strong>{certificate?.lot || order.items[0]?.lot_code || 'Pending'}</strong></div>{certificate ? <><div className="certificate-seal">VAJ<br /><small>Verified lot</small></div><CertificateFacts certificate={certificate} /></> : <div className="state-panel"><p>A certificate shows here only if this lot has a cleared lab report.</p></div>}</section><div className="download-row"><button className="btn ghost" onClick={() => window.print()}>Print / save order</button>{certificate && <a className="btn ghost" href="#certificate">View lab proof</a>}</div></div><aside className="order-card confirmed-summary"><h2>In your order</h2>{order.items.map((item) => <div key={item.id}><span>{item.product_name} × {item.quantity}<small>{item.pack_size_grams}g · {item.lot_code}</small></span><strong>₹{item.line_total}</strong></div>)}<div><span>Discount</span><span>−₹{order.discount}</span></div><div><span>Shipping</span><span>₹{order.shipping}</span></div><div><span>GST</span><span>₹{order.tax ?? '0.00'}</span></div><Amount orderId={order.id} /><Link className="btn" to={`/order/${order.id}/tracking`}>Track the parcel</Link></aside></div><section className="container while-wait"><span className="eyebrow">While you wait</span><h2>Meet the people behind this lot.</h2><div><a href="/#mill">The nine-hour boil <span>3 min read →</span></a><a href="/#journal">Three ways to use bellam <span>Recipe →</span></a><Link to="/shop">Send a harvest box <span>Shop →</span></Link></div></section></section>
}

/** What the customer pays. `order.total` leaves out the cash on delivery fee, so it never stands in for this. */
function Amount({ orderId }: { orderId: number }) {
  const [payment, setPayment] = useState<OrderPayment | null>(null)
  const [hasFailed, setHasFailed] = useState(false)
  const [tries, setTries] = useState(1)

  useEffect(() => {
    let cancelled = false
    setHasFailed(false)
    fetchOrderPayment(orderId)
      .then((loaded) => { if (!cancelled) setPayment(loaded) })
      .catch(() => { if (!cancelled) setHasFailed(true) })
    return () => { cancelled = true }
  }, [orderId, tries])

  if (hasFailed) {
    return (
      <div className="error" role="alert">
        <span>The amount could not be loaded.</span>
        <button className="btn ghost" type="button" onClick={() => setTries(tries + 1)}>Try again</button>
      </div>
    )
  }
  if (!payment) return <div role="status">Loading the amount…</div>
  const hasFee = Number(payment.handling_fee) > 0
  const isPaid = payment.payment_state === 'PAID' || payment.payment_state === 'PAID_ON_DELIVERY'
  return (
    <>
      {hasFee && <div><span>Cash on delivery fee</span><span>₹{payment.handling_fee}</span></div>}
      <div className="grand"><span>{isPaid ? 'Total paid' : 'Total'}</span><span>₹{payment.amount}</span></div>
    </>
  )
}

/** What the lot's report and origin record say. */
function CertificateFacts({ certificate }: { certificate: Certificate }) {
  const facts = [
    ['Pressed', certificate.pressed_on],
    ['Mill', certificate.mill],
    ['Farms', certificate.farms],
    ['Sulphur', certificate.sulphur],
    ['Moisture', certificate.moisture_pct && `${certificate.moisture_pct}%`],
    ['Lab', certificate.lab],
  ].filter(([, value]) => value)
  const footer = [
    certificate.fssai_licence && `FSSAI ${certificate.fssai_licence}`,
    certificate.best_before && `Best before ${certificate.best_before}`,
  ].filter(Boolean).join(' · ')

  return (
    <>
      <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {footer && <p>{footer}</p>}
    </>
  )
}

interface UnpaidOrderProps {
  order: Order
  onPaid: () => void
  onUpdate: (order: Order) => void
}

function UnpaidOrder({ order, onPaid, onUpdate }: UnpaidOrderProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function pay() {
    setBusy(true)
    setError('')
    try {
      await payForOrder(order)
      onPaid()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The payment could not start.')
      setBusy(false)
      // Its time may have run out meanwhile: then this page must say so.
      fetchOrder(order.id).then(onUpdate).catch(() => { /* the message above already stands */ })
    }
  }

  return (
    <section className="container form-narrow page-top">
      <div className="state-panel">
        <span className="eyebrow muted">Payment not finished</span>
        <h1>{order.code}</h1>
        <p>The mill starts packing once the payment arrives.</p>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn" type="button" disabled={busy} onClick={() => void pay()}>
          {busy ? 'Waiting for the payment…' : `Pay now · ₹${order.total}`}
        </button>
        <p><Link className="text-link" to="/shop">Shop this harvest</Link></p>
      </div>
    </section>
  )
}

function CancelledOrder({ code }: { code: string }) {
  return (
    <section className="container form-narrow page-top">
      <div className="state-panel">
        <span className="eyebrow muted">Order cancelled</span>
        <h1>{code}</h1>
        <p>This order will not be packed. If money left your account for it, the mill will refund it.</p>
        <Link className="btn" to="/shop">Shop this harvest</Link>
      </div>
    </section>
  )
}
