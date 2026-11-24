import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchTracking, type Tracking as TrackingData } from '../api/client'

// Order tracking (design 1d/3h): status + parcel + the journey timeline.
export function Tracking() {
  const { id } = useParams()
  const [data, setData] = useState<TrackingData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchTracking(Number(id))
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load tracking.'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) return <section className="container"><div className="loading">Loading…</div></section>
  if (error || !data) return <section className="container"><p className="muted">{error || 'Not found.'}</p></section>

  return (
    <section className="container form-narrow" style={{ paddingTop: 40 }}>
      <Link to={`/order/${id}`} className="muted">← Back to order</Link>
      <h1>Tracking {data.order}</h1>
      <p className="muted">Status: <strong>{data.status_display}</strong></p>

      {data.shipment ? (
        <>
          <p className="muted">
            {data.shipment.courier} · AWB {data.shipment.awb}
            {data.shipment.expected_delivery && ` · expected ${data.shipment.expected_delivery}`}
          </p>
          <ol className="timeline">
            {data.shipment.events.map((ev) => (
              <li key={ev.id}>
                <strong>{ev.label}</strong>
                {ev.detail && <span className="muted"> — {ev.detail}</span>}
                <div className="muted">{new Date(ev.happened_at).toLocaleString()}</div>
              </li>
            ))}
            {data.shipment.events.length === 0 && <li className="muted">No movement yet.</li>}
          </ol>
        </>
      ) : (
        <p className="muted">Not shipped yet — we’ll update this as soon as it leaves the mill.</p>
      )}
    </section>
  )
}
