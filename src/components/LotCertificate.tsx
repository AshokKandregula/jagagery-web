import { useState } from 'react'
import { fetchCertificate, type Certificate } from '../api/client'
import { formatDay } from '../orders/orderFacts'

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
          <div><dt>Pressed</dt><dd>{formatDay(certificate.pressed_on)}</dd></div>
          <div><dt>Best before</dt><dd>{formatDay(certificate.best_before)}</dd></div>
          <div><dt>Mill</dt><dd>{certificate.mill}</dd></div>
          <div><dt>Farms</dt><dd>{certificate.farms}</dd></div>
          <div><dt>Sulphur</dt><dd>{certificate.sulphur}</dd></div>
          <div><dt>Moisture</dt><dd>{certificate.moisture_pct}%</dd></div>
          <div><dt>Lab</dt><dd>{certificate.lab}</dd></div>
        </dl>
      )}
    </div>
  )
}
