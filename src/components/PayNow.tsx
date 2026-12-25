import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Order } from '../api/client'
import { payForOrder } from '../payments/payForOrder'

interface PayNowProps {
  order: Pick<Order, 'id' | 'code' | 'payment_method'>
  amount: string
  /** Take away the message of an earlier try. */
  onStart: () => void
  /** Show the message and read the order again: it may be paid, held by a bank, or too late by now. */
  onFailed: (message: string) => Promise<void>
}

/** Pay an order that is still unpaid, then open its page. */
export function PayNow({ order, amount, onStart, onFailed }: PayNowProps) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function pay() {
    setBusy(true)
    onStart()
    try {
      await payForOrder(order)
      navigate(`/order/${order.id}`)
    } catch (reason) {
      await onFailed(reason instanceof Error ? reason.message : 'The payment could not start.')
      setBusy(false)
    }
  }

  return (
    <button className="btn" type="button" disabled={busy} onClick={() => void pay()}>
      {busy ? 'Waiting for the payment…' : `Pay now · ₹${amount}`}
    </button>
  )
}
