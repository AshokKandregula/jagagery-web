import { useEffect, useRef, useState } from 'react'
import { cancelOrder, type OrderCancellation } from '../api/client'

interface CancelOrderProps {
  orderId: number
  cancellation: OrderCancellation
  /** Another change of this order is under way. */
  locked: boolean
  /** Take away the message of an earlier try. */
  onStart: () => void
  /** Read the order again. The message says why it failed; it is empty when the order is cancelled. */
  onDone: (message: string) => Promise<void>
}

/** Cancel the whole order: what goes back and a reason first, then the button that does it. */
export function CancelOrder({ orderId, cancellation, locked, onStart, onDone }: CancelOrderProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const wasOpen = useRef(false)
  const refund = useRef<HTMLParagraphElement>(null)
  const openButton = useRef<HTMLButtonElement>(null)
  const comesBack = /[1-9]/.test(cancellation.refund_amount)

  // What goes back is read first; closing returns to the button that opened this.
  useEffect(() => {
    if (isOpen) refund.current?.focus()
    else if (wasOpen.current) openButton.current?.focus()
    wasOpen.current = isOpen
  }, [isOpen])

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
        <button ref={openButton} className="btn ghost" type="button" disabled={locked} onClick={() => setIsOpen(true)}>
          Cancel order
        </button>
      </>
    )
  }
  return (
    <>
      <p ref={refund} tabIndex={-1}>
        {comesBack
          ? `₹${cancellation.refund_amount} goes back to the way you paid.`
          : 'There is nothing to refund.'}
      </p>
      <fieldset className="cancel-reasons" disabled={busy}>
        <legend>Why do you want to cancel?</legend>
        {cancellation.reasons.map(({ code, label }) => (
          <label key={code}>
            <input
              type="radio" name="cancel-reason" value={code} checked={reason === code}
              onChange={() => setReason(code)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="order-actions">
        <button className="btn" type="button" disabled={busy || locked || !reason} onClick={() => void cancel()}>
          {busy ? 'Cancelling…' : 'Yes, cancel the order'}
        </button>
        <button className="btn ghost" type="button" disabled={busy} onClick={() => setIsOpen(false)}>Keep the order</button>
      </div>
    </>
  )
}
