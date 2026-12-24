import { useState } from 'react'
import { cancelOrder, type OrderCancellation } from '../api/client'

interface CancelOrderProps {
  orderId: number
  cancellation: OrderCancellation
  /** Take away the message of an earlier try. */
  onStart: () => void
  /** Read the order again. The message says why it failed; it is empty when the order is cancelled. */
  onDone: (message: string) => Promise<void>
}

/** Cancel the whole order: what goes back and a reason first, then the button that does it. */
export function CancelOrder({ orderId, cancellation, onStart, onDone }: CancelOrderProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const comesBack = /[1-9]/.test(cancellation.refund_amount)

  async function cancel() {
    setBusy(true)
    onStart()
    let message = ''
    try {
      await cancelOrder(orderId, reason)
    } catch (failure) {
      message = failure instanceof Error ? failure.message : 'Could not cancel this order.'
    }
    await onDone(message)
    setBusy(false)
  }

  if (!isOpen) {
    return (
      <>
        <p>You can cancel until the mill packs your order.</p>
        <button className="btn ghost" type="button" onClick={() => setIsOpen(true)}>Cancel order</button>
      </>
    )
  }
  return (
    <>
      <p>
        {comesBack
          ? `₹${cancellation.refund_amount} goes back to the way you paid.`
          : 'Nothing was paid online, so there is nothing to refund.'}
      </p>
      <fieldset className="cancel-reasons" disabled={busy}>
        <legend>Why do you want to cancel?</legend>
        {cancellation.reasons.map(({ code, label }, index) => (
          <label key={code}>
            <input
              type="radio" name="cancel-reason" value={code} checked={reason === code}
              autoFocus={index === 0} onChange={() => setReason(code)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="order-actions">
        <button className="btn" type="button" disabled={busy || !reason} onClick={() => void cancel()}>
          {busy ? 'Cancelling…' : 'Yes, cancel the order'}
        </button>
        <button className="btn ghost" type="button" disabled={busy} onClick={() => setIsOpen(false)}>Keep the order</button>
      </div>
    </>
  )
}
