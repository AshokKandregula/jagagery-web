import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { nextAfterSignIn } from '../orders/nextAfterSignIn'
import { getToken, requestOtp, setToken, verifyOtp } from '../api/client'

export function AccountRevamp() {
  const next = nextAfterSignIn(useLocation().state)
  const [showsForm, setShowsForm] = useState(() => !getToken() || next !== undefined)
  const navigate = useNavigate(), codeRef = useRef<HTMLInputElement>(null)
  const [phase, setPhase] = useState<'phone' | 'code'>('phone'), [phone, setPhone] = useState(''), [code, setCode] = useState(''), [consent, setConsent] = useState(false), [marketing, setMarketing] = useState(false), [error, setError] = useState(''), [busy, setBusy] = useState(false), [seconds, setSeconds] = useState(0)
  useEffect(() => { if (!seconds) return; const timer = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000); return () => clearInterval(timer) }, [seconds])
  async function send(event?: FormEvent) { event?.preventDefault(); setBusy(true); setError(''); try { await requestOtp(phone); setPhase('code'); setSeconds(30); setTimeout(() => codeRef.current?.focus(), 0) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not send the code.') } finally { setBusy(false) } }
  async function verify(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { const { token } = await verifyOtp(phone, code, consent, marketing); setToken(token); navigate(next ?? '/checkout') } catch (reason) { setError(reason instanceof Error ? reason.message : 'That code did not work.') } finally { setBusy(false) } }
  if (!showsForm) return <AccountHome onSwitchNumber={() => setShowsForm(true)} />
  return <section className="signin-page"><div className="signin-story"><span className="eyebrow">Your lot, kept with you</span><h1>No password to forget.</h1><p>We use your phone only to secure orders and send fulfilment updates you explicitly consent to.</p><dl><div><dt>01</dt><dd>Six-digit code</dd></div><div><dt>02</dt><dd>Purpose-specific consent</dd></div><div><dt>03</dt><dd>Your orders &amp; certificates</dd></div></dl></div><div className="signin-form"><span className="brand-mark">VAJ</span><h2>{phase === 'phone' ? 'Sign in with your phone' : 'Check your messages'}</h2><p>{phase === 'phone' ? 'We’ll text a one-time six-digit code.' : `Code sent to ${phone}`}</p>{error && <div className="error" role="alert">{error}</div>}{phase === 'phone' ? <form onSubmit={send} className="stack"><label>Mobile number<div className="phone-input"><span>+91</span><input aria-label="Phone number" inputMode="tel" value={phone.replace(/^\+91/, '')} onChange={(e) => setPhone(`+91${e.target.value.replace(/\D/g, '').slice(0, 10)}`)} placeholder="98450 22319" /></div></label><button className="btn" disabled={busy || phone.length < 13}>{busy ? 'Sending…' : 'Send secure code'}</button></form> : <form onSubmit={verify} className="stack"><label>Six-digit code<input ref={codeRef} aria-label="Code" className="otp-input" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" /></label><button className="text-link resend" type="button" disabled={seconds > 0 || busy} onClick={() => send()}>{seconds ? `Resend in 0:${String(seconds).padStart(2, '0')}` : 'Resend code'}</button><label className="check consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>I consent to use of my phone and delivery details for order fulfilment under the DPDP notice. <strong>Required.</strong></span></label><label className="check consent optional"><input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} /><span>Send occasional harvest and recipe updates. Optional and separate.</span></label><button className="btn" disabled={busy || code.length !== 6 || !consent}>{busy ? 'Verifying…' : 'Verify & continue'}</button><button className="text-link" type="button" onClick={() => { setPhase('phone'); setCode('') }}>Use another number</button></form>}<small className="privacy-note">Purpose-limited · withdraw marketing consent anytime · no passwords stored</small></div></section>
}

function AccountHome({ onSwitchNumber }: { onSwitchNumber: () => void }) {
  return (
    <section className="container form-narrow page-top state-panel orders-page">
      <span className="eyebrow">You are signed in</span>
      <h1>Your account</h1>
      <p>Your orders, their parcels and their certificates.</p>
      <Link to="/orders" className="btn">Your orders</Link>
      <p><button className="text-link" type="button" onClick={onSwitchNumber}>Use another number</button></p>
    </section>
  )
}
