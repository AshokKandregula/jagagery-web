import { useState } from 'react'
import { fetchCertificate, type Certificate } from '../api/client'
import { formatDay } from '../orders/orderFacts'

/** What the lot's report and origin record say. A fact they do not have is left out. */
function factsOf(certificate: Certificate) {
  return [
    ['Pressed', certificate.pressed_on && formatDay(certificate.pressed_on)],
    ['Best before', certificate.best_before && formatDay(certificate.best_before)],
    ['Mill', certificate.mill],
    ['Farms', certificate.farms],
    ['Sulphur', certificate.sulphur],
    ['Moisture', certificate.moisture_pct && `${certificate.moisture_pct}%`],
    ['Lab', certificate.lab],
  ].filter(([, value]) => value)
}

/** A lot, and its certificate when the customer asks for it. */
export function LotCertificate({ lot }: { lot: string }) {
  const [certificate, setCertificate] = useState<Certificate | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function toggle() {
    if (certificate) {
      setIsOpen(!isOpen)
      return
    }
    setBusy(true)
    setError('')
    try {
      setCertificate(await fetchCertificate(lot))
      setIsOpen(true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The certificate could not be loaded.')
    } finally {
      setBusy(false)
    }
  }

  const action = isOpen ? 'Hide' : 'See'
  return (
    <div className="lot-certificate">
      <span>Lot {lot}</span>
      <button
        className="text-link" type="button" aria-expanded={isOpen} aria-busy={busy}
        aria-label={`${action} certificate of lot ${lot}`} onClick={() => { if (!busy) void toggle() }}
      >
        {action} certificate
      </button>
      {error && <div className="error" role="alert">{error}</div>}
      {certificate && isOpen && (
        <dl className="order-facts" aria-label={`Lot ${lot}`}>
          {factsOf(certificate).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      )}
    </div>
  )
}
