import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { requestOtp, setToken, verifyOtp } from '../api/client'

// Phone-OTP sign-in (design 3d/3j): request a code, then verify it with DPDP consent.
// Fulfilment consent is required (you can't ship without it); marketing is a separate opt-in.
export function Account() {
  const navigate = useNavigate()
  const [phase, setPhase] = useState<'phone' | 'code'>('phone')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [consent, setConsent] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function send(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      await requestOtp(phone)
      setPhase('code')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the code.')
    } finally { setBusy(false) }
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const { token } = await verifyOtp(phone, code, consent, marketing)
      setToken(token)
      navigate('/checkout')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That code did not work.')
    } finally { setBusy(false) }
  }

  return (
    <section className="container form-narrow" style={{ paddingTop: 40 }}>
      <h1>Sign in</h1>
      <p className="muted">We’ll text a six-digit code. No password to forget.</p>
      {error && <div className="error" role="alert">{error}</div>}

      {phase === 'phone' ? (
        <form onSubmit={send} className="stack">
          <label>Phone number
            <input aria-label="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+9198…" />
          </label>
          <button className="btn" type="submit" disabled={busy || !phone}>Send code</button>
        </form>
      ) : (
        <form onSubmit={verify} className="stack">
          <label>Six-digit code
            <input aria-label="Code" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" />
          </label>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            I agree to my details being used to fulfil my order (required).
          </label>
          <label className="check">
            <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
            Send me occasional harvest updates (optional).
          </label>
          <button className="btn" type="submit" disabled={busy || !code || !consent}>Verify &amp; continue</button>
        </form>
      )}
    </section>
  )
}
