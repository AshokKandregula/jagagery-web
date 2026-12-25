import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  fetchCancellation, fetchOrder, fetchOrderPayment, fetchTracking, getToken, SignedOutError,
  type Order, type OrderCancellation, type OrderItemRead, type OrderPayment, type Tracking,
} from '../api/client'
import { CancelOrder } from '../components/CancelOrder'
import { LotCertificate } from '../components/LotCertificate'
import { OrdersSignIn } from '../components/OrdersSignIn'
import { PayInCash } from '../components/PayInCash'
import { PayNow } from '../components/PayNow'
import { formatDay, formatTime, formName, orderSteps, paymentMethodName } from '../orders/orderFacts'
import { useSeller } from '../useSeller'

interface Facts {
  order: Order
  payment: OrderPayment
  tracking: Tracking
  cancellation: OrderCancellation
}

async function fetchFacts(orderId: number): Promise<Facts> {
  const [order, payment, tracking, cancellation] = await Promise.all([
    fetchOrder(orderId), fetchOrderPayment(orderId), fetchTracking(orderId), fetchCancellation(orderId),
  ])
  return { order, payment, tracking, cancellation }
}

export function OrderDetails() {
  const { id } = useParams()
  const [facts, setFacts] = useState<Facts | null>(null)
  const [error, setError] = useState('')
  const [signedOut, setSignedOut] = useState(() => !getToken())
  const [attempt, setAttempt] = useState(0)
  const [changeError, setChangeError] = useState('')
  const [changing, setChanging] = useState(false)
  const [changes, setChanges] = useState(0)
  const news = useRef<HTMLDivElement>(null)   // where a change is reported: the top of the page

  useEffect(() => {
    if (signedOut) return undefined
    let cancelled = false
    setFacts(null)
    setError('')
    setChangeError('')
    fetchFacts(Number(id))
      .then((loaded) => { if (!cancelled) setFacts(loaded) })
      .catch((reason: unknown) => {
        if (cancelled) return
        if (reason instanceof SignedOutError) setSignedOut(true)
        else setError(reason instanceof Error ? reason.message : 'Could not load this order.')
      })
    return () => { cancelled = true }
  }, [id, attempt, signedOut])

  useEffect(() => { if (changes > 0) news.current?.focus() }, [changes])

  /** One change at a time: paying, switching and cancelling lock each other. */
  function startChange() {
    setChangeError('')
    setChanging(true)
  }

  /**
   * Read the order again after a change or a try. `message` is why it failed; it is dropped when
   * `isDone` shows that the change was made and only its answer was lost.
   */
  async function readAgain(message: string, isDone: (order: Order) => boolean = () => false) {
    setChangeError(message)
    try {
      const fresh = await fetchFacts(Number(id))
      setFacts(fresh)
      if (isDone(fresh.order)) setChangeError('')
    } catch (reason) {
      if (reason instanceof SignedOutError) setSignedOut(true)
      // After a failure its message already stands; after a success the page would be out of date.
      else if (!message) setError(reason instanceof Error ? reason.message : 'Could not load this order.')
    }
    setChanging(false)
    setChanges((count) => count + 1)
  }

  if (signedOut) return <OrdersSignIn next={`/orders/${id}`} />
  if (error) {
    return (
      <section className="container page-top orders-page">
        <Link className="text-link" to="/orders">← Your orders</Link>
        <div className="state-panel">
          <p role="alert">{error}</p>
          <button className="btn ghost" type="button" onClick={() => setAttempt(attempt + 1)}>Try again</button>
        </div>
      </section>
    )
  }
  if (!facts) {
    return <section className="container"><div className="loading" role="status">Loading your order…</div></section>
  }
  const { order, payment, tracking, cancellation } = facts
  return (
    <section className="container page-top orders-page">
      <Link className="text-link" to="/orders">← Your orders</Link>
      <h1>{order.code}</h1>
      <p className="muted">Placed {formatTime(order.created_at)}</p>
      <div ref={news} tabIndex={-1} className="order-news">
        <p><strong>{order.status_display}</strong></p>
        {changeError && <div className="error" role="alert">{changeError}</div>}
        {order.status === 'CANCELLED' && <CancelFacts cancellation={cancellation} />}
      </div>
      {payment.payment_state === 'AWAITING_PAYMENT' && (
        <div className="order-row unpaid">
          <p>The mill starts packing once the payment arrives.</p>
          <PayNow order={order} amount={payment.amount} locked={changing} onStart={startChange} onFailed={readAgain} />
          {payment.cash_on_delivery_amount && (
            <PayInCash
              orderId={order.id} amount={payment.cash_on_delivery_amount} locked={changing} onStart={startChange}
              onDone={(message) => readAgain(message, (fresh) => fresh.payment_method === 'COD')}
            />
          )}
        </div>
      )}
      {order.status !== 'CANCELLED' && <Steps order={order} />}
      <div className="order-cards">
        <Card title="Products">
          {order.items.map((item) => <ProductLine key={item.id} item={item} />)}
        </Card>
        <Card title="Price"><Price order={order} payment={payment} /></Card>
        <Card title="Payment"><PaymentFacts order={order} payment={payment} /></Card>
        <Card title="Delivery">
          <p><strong>{order.ship_name}</strong></p>
          <p>{order.ship_phone}</p>
          <p>{`${order.ship_line}, ${order.ship_city}, ${order.ship_state} ${order.ship_pincode}`}</p>
        </Card>
        {(tracking.shipment || order.status !== 'CANCELLED') && (
          <Card title="Tracking"><Parcel shipment={tracking.shipment} /></Card>
        )}
        {cancellation.can_cancel && (
          <Card title="Cancel this order">
            <CancelOrder
              orderId={order.id} cancellation={cancellation} locked={changing} onStart={startChange}
              onDone={(message) => readAgain(message, (fresh) => fresh.status === 'CANCELLED')}
            />
          </Card>
        )}
        {(order.status === 'PACKED' || order.status === 'SHIPPED') && (
          <Card title="Need to cancel?"><CancelHelp order={order} /></Card>
        )}
      </div>
    </section>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="parcel-card" aria-label={title}>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

function Steps({ order }: { order: Order }) {
  return (
    <ol className="journey order-steps" aria-label="Steps of this order">
      {orderSteps(order.status).map(({ label, state }, index) => (
        <li key={label} className={state} aria-current={state === 'current' ? 'step' : undefined}>
          <span>{index + 1}</span>
          <div><strong>{label}</strong>{state === 'current' && <small>Now</small>}</div>
        </li>
      ))}
    </ol>
  )
}

function CancelFacts({ cancellation }: { cancellation: OrderCancellation }) {
  const { cancelled_text: who, cancelled_at: when, refund_state: state } = cancellation
  return (
    <>
      <p>This order was cancelled.</p>
      {when && <p>{`${who} on ${formatTime(when)}.`}</p>}
      <p>
        {state === 'NOTHING_TO_REFUND'
          ? 'Nothing was paid online, so there is nothing to refund.'
          : `Refund: ₹${cancellation.refund_amount} · ${cancellation.refund_state_display}`}
      </p>
    </>
  )
}

function CancelHelp({ order }: { order: Order }) {
  const { seller, error, retry } = useSeller()
  const phone = seller?.customer_care_phone
  const email = seller?.customer_care_email
  return (
    <>
      <p>
        {`This order is ${order.status_display.toLowerCase()}, so it cannot be cancelled here. `}
        {`To get help, contact the mill and give your order number ${order.code}.`}
      </p>
      {(phone || email) && (
        <dl className="order-facts">
          {phone && (
            <Fact label="Phone"><a className="text-link" href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a></Fact>
          )}
          {email && <Fact label="Email"><a className="text-link" href={`mailto:${email}`}>{email}</a></Fact>}
        </dl>
      )}
      {error && (
        <>
          <p role="alert">The phone number and email could not be loaded.</p>
          <button className="btn ghost" type="button" onClick={retry}>Try again</button>
        </>
      )}
    </>
  )
}

function ProductLine({ item }: { item: OrderItemRead }) {
  return (
    <section className="order-product" aria-label={item.product_name}>
      <div>
        <strong>{item.product_name}</strong>
        <strong>₹{item.line_total}</strong>
      </div>
      <small>{`${formName(item.form)} ${item.pack_size_grams}g · ${item.quantity} × ₹${item.unit_price}`}</small>
      <small>{`GST ${item.tax_rate ?? '0.00'}%: ₹${item.tax_amount ?? '0.00'}`}</small>
      {item.lot_code && <LotCertificate lot={item.lot_code} />}
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>
}

function Price({ order, payment }: { order: Order; payment: OrderPayment }) {
  const hasDiscount = Number(order.discount) > 0
  const hasFee = Number(payment.handling_fee) > 0
  return (
    <dl className="order-facts">
      <Fact label="Subtotal">₹{order.subtotal}</Fact>
      {hasDiscount && (
        <Fact label={order.coupon_code ? `Discount (${order.coupon_code})` : 'Discount'}>−₹{order.discount}</Fact>
      )}
      <Fact label="Shipping">₹{order.shipping}</Fact>
      <Fact label="GST">₹{order.tax ?? '0.00'}</Fact>
      {hasFee && <Fact label="Cash on delivery fee">₹{payment.handling_fee}</Fact>}
      <Fact label="Total"><strong>₹{payment.amount}</strong></Fact>
    </dl>
  )
}

function PaymentFacts({ order, payment }: { order: Order; payment: OrderPayment }) {
  return (
    <dl className="order-facts">
      <Fact label="Method">{paymentMethodName(order.payment_method)}</Fact>
      <Fact label="Status">{payment.payment_state_display}</Fact>
      {payment.paid_at && <Fact label="Paid on">{formatTime(payment.paid_at)}</Fact>}
      {payment.reference && <Fact label="Reference">{payment.reference}</Fact>}
      {payment.refunds.map((refund, index) => (
        // A refund has no id for the customer, and the list never reorders.
        <Fact key={index} label="Refund">{`₹${refund.amount} · ${refund.status_display}`}</Fact>
      ))}
    </dl>
  )
}

function Parcel({ shipment }: { shipment: Tracking['shipment'] }) {
  if (!shipment) return <p>Not shipped yet. Tracking begins after packing.</p>
  return (
    <>
      <dl className="order-facts">
        <Fact label="Courier">{shipment.courier}</Fact>
        {shipment.awb && <Fact label="Tracking number">{shipment.awb}</Fact>}
        <Fact label="Status">{shipment.status_display}</Fact>
        {shipment.expected_delivery && <Fact label="Expected">{formatDay(shipment.expected_delivery)}</Fact>}
      </dl>
      <ul className="order-updates" aria-label="Parcel updates">
        {shipment.events.map((event) => (
          <li key={event.id}>
            <strong>{event.label}</strong>
            {event.detail && <span>{event.detail}</span>}
            <small>{formatTime(event.happened_at)}</small>
          </li>
        ))}
      </ul>
    </>
  )
}
