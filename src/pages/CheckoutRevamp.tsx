import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createOrder, fetchPaymentOptions, getToken, OrderNotPayableError, type AddressInput, type Order } from '../api/client'
import { useCart } from '../cart/CartContext'
import { codFeeFor, estimatedTax, formatRupees, shippingFor } from '../cart/cartMath'
import { payForOrder } from '../payments/payForOrder'

const PAYMENTS = [{ key: 'UPI', label: 'UPI', detail: 'Pay with any UPI app' }, { key: 'CARD', label: 'Card', detail: 'Credit or debit card' }, { key: 'NETBANKING', label: 'Net banking', detail: 'All major banks' }, { key: 'COD', label: 'Cash on delivery', detail: `₹${codFeeFor('COD')} handling fee` }]

export function CheckoutRevamp() {
  const navigate = useNavigate(), { items, subtotalValue, clear } = useCart()
  const [step, setStep] = useState(1), [chosenPayment, setPayment] = useState('UPI'), [coupon, setCoupon] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [pendingOrder, setPendingOrder] = useState<Order | null>(null)
  const [address, setAddress] = useState<AddressInput>({ name: '', phone: '', line: '', city: '', pincode: '', state: 'Andhra Pradesh' })
  const [onlineAvailable, setOnlineAvailable] = useState(true)
  useEffect(() => {
    let cancelled = false
    fetchPaymentOptions()
      .then((options) => {
        if (cancelled || options.is_online_available) return
        setOnlineAvailable(false)
        // A late answer must not turn a reviewed online order into cash on delivery unseen.
        setStep((current) => Math.min(current, 2))
      })
      .catch(() => { /* keep offering it: starting the payment gives the server's answer */ })
    return () => { cancelled = true }
  }, [])
  const alertBox = useRef<HTMLDivElement>(null)
  // The pay button was disabled while paying, so the focus is lost: move it to what went wrong.
  useEffect(() => { if (error) alertBox.current?.focus() }, [error])
  const payment = onlineAvailable ? chosenPayment : 'COD'
  const shipping = shippingFor(subtotalValue), tax = estimatedTax(items)
  // Once the order exists (a payment retry) the button and the summary show the server's
  // figures and the order's own payment method, not the estimate or the selector.
  const payMethod = pendingOrder ? pendingOrder.payment_method : payment
  const codFee = codFeeFor(payMethod)
  const payAmount = (pendingOrder ? Number(pendingOrder.total) : subtotalValue + shipping + tax) + codFee
  const codFeeRow = codFee > 0 && <div><span>Cash handling fee</span><span>₹{pendingOrder ? codFee.toFixed(2) : formatRupees(codFee)}</span></div>
  if (!getToken()) return <section className="container form-narrow page-top state-panel"><span className="eyebrow">Checkout saved</span><h1>Sign in to place your order.</h1><p>Your bag will be here when you return.</p><Link to="/account" className="btn">Sign in with phone</Link></section>
  if (items.length === 0 && !pendingOrder) return <section className="container empty-state page-top"><h1>Your bag is empty.</h1><Link to="/shop" className="btn">Shop this lot</Link></section>
  const addressReady = Object.values(address).every(Boolean) && /^\d{6}$/.test(address.pincode)
  const alert = error && <div className="error" role="alert" tabIndex={-1} ref={alertBox}>
    <strong>We kept your order details.</strong> {error}{' '}
    {pendingOrder && <Link className="text-link" to={`/order/${pendingOrder.id}`}>Open order {pendingOrder.code}</Link>}
  </div>
  async function finish(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { const order = pendingOrder || await createOrder({ items: items.map((item) => ({ variant: item.variantId, quantity: item.quantity })), address, coupon: coupon || undefined, payment_method: payment }); setPendingOrder(order); await payForOrder(order); clear(); navigate(`/order/${order.id}`) } catch (reason) { if (reason instanceof OrderNotPayableError) { setPendingOrder(null); setStep(2) } setError(reason instanceof Error ? reason.message : 'Checkout could not finish. Your bag is unchanged.') } finally { setBusy(false) } }
  return <section className="container checkout-page page-top"><div className="checkout-top"><div><span className="eyebrow">Secure by Razorpay</span><h1>Checkout</h1></div><ol className="checkout-steps"><li className={step >= 1 ? 'active' : ''}><span>1</span>Address</li><li className={step >= 2 ? 'active' : ''}><span>2</span>Payment</li><li className={step >= 3 ? 'active' : ''}><span>3</span>Review</li></ol></div><form onSubmit={finish} className="checkout-layout"><div className="checkout-main">
    {step === 1 && <section className="checkout-stage"><span className="stage-no">01</span><h2>Where should it go?</h2><div className="field-grid"><label>Full name<input value={address.name} onChange={(e) => setAddress({ ...address, name: e.target.value })} required /></label><label>Phone<input value={address.phone} onChange={(e) => setAddress({ ...address, phone: e.target.value })} required /></label><label className="wide">Address<input value={address.line} onChange={(e) => setAddress({ ...address, line: e.target.value })} required /></label><label>City<input value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} required /></label><label>Pincode<input inputMode="numeric" maxLength={6} value={address.pincode} onChange={(e) => setAddress({ ...address, pincode: e.target.value.replace(/\D/g, '') })} required /></label><label className="wide">State<input value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })} required /></label></div><button className="btn" type="button" disabled={!addressReady} onClick={() => setStep(2)}>Continue to payment</button></section>}
    {step === 2 && <section className="checkout-stage">{!pendingOrder && <button className="text-link" type="button" onClick={() => setStep(1)}>← Change address</button>}<span className="stage-no">02</span><h2>How would you like to pay?</h2>
      {!onlineAvailable && !pendingOrder && <p role="status">Online payment is not available right now. You can order with cash on delivery.</p>}
      {pendingOrder && payMethod !== 'COD' && <p role="status">Order {pendingOrder.code} is already placed. Pay it with any method in the payment window.</p>}
      {alert}
      <div className="payment-list">{PAYMENTS.map((method) => <label key={method.key} className={payMethod === method.key ? 'selected' : ''}><input type="radio" name="payment" value={method.key} checked={payMethod === method.key} disabled={pendingOrder !== null || (!onlineAvailable && method.key !== 'COD')} onChange={() => setPayment(method.key)} /><span><strong>{method.label}</strong><small>{method.detail}</small></span></label>)}</div><label className="coupon-field">Harvest code<div><input value={coupon} disabled={pendingOrder !== null} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="HARVEST10" /><span>Applied by the mill at review</span></div></label><button className="btn" type="button" onClick={() => setStep(3)}>Review order</button></section>}
    {step === 3 && <section className="checkout-stage"><button className="text-link" type="button" disabled={busy} onClick={() => setStep(2)}>← Change payment</button><span className="stage-no">03</span><h2>Review before stock is allocated.</h2><div className="review-address"><strong>{address.name}</strong><span>{address.line}, {address.city} · {address.pincode}</span><span>{address.phone}</span></div><div className="review-lines">{items.map((item) => <div key={item.variantId}><span>{item.name} · {item.packSizeGrams}g × {item.quantity}<small>{item.lotCode ? `Current allocation ${item.lotCode}` : 'Lot confirmed by the server'}</small></span><strong>₹{(Number(item.price) * item.quantity).toFixed(0)}</strong></div>)}</div><p className="dpdp-line">By placing this order, you agree to use of your delivery details for fulfilment under our DPDP privacy notice.</p>
      {alert}
      <button className="btn pay-button" type="submit" disabled={busy}>{busy ? (pendingOrder && payMethod !== 'COD' ? 'Waiting for the payment…' : 'Checking stock…') : payMethod === 'COD' ? `Place COD order · ₹${formatRupees(payAmount)}` : `Pay securely · ₹${formatRupees(payAmount)}`}</button></section>}
    </div><aside className="order-card checkout-summary"><h2>Your order</h2>{items.map((item) => <div key={item.variantId}><span>{item.name} × {item.quantity}</span><span>₹{(Number(item.price) * item.quantity).toFixed(0)}</span></div>)}{pendingOrder
      ? <><div><span>Subtotal</span><span>₹{pendingOrder.subtotal}</span></div>{Number(pendingOrder.discount) > 0 && <div><span>Discount</span><span>−₹{pendingOrder.discount}</span></div>}<div><span>Shipping</span><span>₹{pendingOrder.shipping}</span></div><div><span>GST</span><span>₹{pendingOrder.tax ?? '0.00'}</span></div>{codFeeRow}<div className="grand"><span>Order total</span><span>₹{payAmount.toFixed(2)}</span></div></>
      : <><div><span>Subtotal</span><span>₹{formatRupees(subtotalValue)}</span></div><div><span>Shipping</span><span>{shipping ? `₹${shipping}` : 'Free'}</span></div><div><span>GST (estimated)</span><span>₹{formatRupees(tax)}</span></div>{codFeeRow}<div className="grand"><span>Preview total</span><span>₹{formatRupees(payAmount)}</span></div></>}<small>Final price, GST, discount, COD fee, stock, and lot are checked by the server.</small><div className="summary-proof">Lot details follow confirmed stock<br />Lab proof appears when available · Ships within 24 hours</div></aside></form></section>
}
