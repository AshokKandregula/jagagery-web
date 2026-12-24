import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Order } from '../api/client'
import { payForOrder } from '../payments/payForOrder'

interface PayNowProps {
  order: Pick<Order, 'id' | 'code' | 'payment_method'>
  amount: string
}

/** Pay an order that is still unpaid, then open its page. */
export function PayNow({ order, amount }: PayNowProps) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function pay() {
    setBusy(true)
    setError('')
    try {
      await payForOrder(order)
      navigate(`/order/${order.id}`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The payment could not start.')
      setBusy(false)
    }
  }

  return (
    <div className="pay-now">
      {error && <div className="error" role="alert">{error}</div>}
      <button className="btn" type="button" disabled={busy} onClick={() => void pay()}>
        {busy ? 'Waiting for the payment…' : `Pay now · ₹${amount}`}
      </button>
    </div>
  )
}
