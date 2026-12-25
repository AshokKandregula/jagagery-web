import { useState } from 'react'
import { switchToCash } from '../api/client'

interface PayInCashProps {
  orderId: number
  /** The server's price in cash, its fee included. */
  amount: string
  /** Another change of this order is under way. */
  locked: boolean
  onStart: () => void
  /** Read the order again. The message says why it failed; it is empty when it was switched. */
  onDone: (message: string) => Promise<void>
}

/** Change an unpaid online order to cash on delivery. */
export function PayInCash({ orderId, amount, locked, onStart, onDone }: PayInCashProps) {
  const [busy, setBusy] = useState(false)

  async function change() {
    setBusy(true)
    onStart()
    let message = ''
    try {
      await switchToCash(orderId)
    } catch (failure) {
      message = failure instanceof Error ? failure.message : 'Could not change how this order is paid.'
    }
    await onDone(message)
    setBusy(false)
  }

  return (
    <div>
      <button className="btn ghost" type="button" disabled={busy || locked} onClick={() => void change()}>
        {busy ? 'Changing…' : `Pay cash on delivery instead · ₹${amount}`}
      </button>
      <p><small>Includes the cash on delivery fee.</small></p>
    </div>
  )
}
