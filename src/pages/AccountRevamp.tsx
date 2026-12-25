import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { indianMobile, PHONE_MESSAGE } from '../account/phone'
import {
  clearToken, fetchMe, getToken, requestOtp, setToken, SignedOutError, SignInLimitError, signOut, verifyOtp,
  type Customer,
} from '../api/client'
import { nextAfterSignIn } from '../orders/nextAfterSignIn'

export function AccountRevamp() {
  const [isSignedIn, setIsSignedIn] = useState(() => getToken() !== null)
  const [notice, setNotice] = useState('')

  const showSignIn = useCallback((reason: string) => {
    setNotice(reason)
    setIsSignedIn(false)
  }, [])

  return isSignedIn ? <SignedIn onSignedOut={showSignIn} /> : <SignIn notice={notice} />
}

const wordsOf = (reason: unknown, fallback: string) => (reason instanceof Error ? reason.message : fallback)

/** 75 -> "1:15" */
const waitLabel = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** Seconds left, read from the clock each time: a sleeping tab must not stop the count. */
function useSecondsLeft(): [number, (seconds: number) => void] {
  const [until, setUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const left = Math.max(0, Math.ceil((until - now) / 1000))
  const isWaiting = left > 0
  useEffect(() => {
    if (!isWaiting) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [isWaiting])
  const start = useCallback((seconds: number) => {
    setNow(Date.now())
    setUntil(Date.now() + seconds * 1000)
  }, [])
  return [left, start]
}

function SignIn({ notice }: { notice: string }) {
  const navigate = useNavigate()
  const next = nextAfterSignIn(useLocation().state)
  const codeRef = useRef<HTMLInputElement>(null)
  const [phase, setPhase] = useState<'phone' | 'code'>('phone')
  const [typedPhone, setTypedPhone] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [code, setCode] = useState('')
  const [consent, setConsent] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const [error, setError] = useState(notice)
  const [busy, setBusy] = useState(false)
  const [secondsLeft, waitFor] = useSecondsLeft()

  // After every message, not only the first: the field was emptied and the button is disabled.
  useEffect(() => {
    if (phase === 'code' && !busy) codeRef.current?.focus()
  }, [phase, busy])

  function changePhone(typed: string) {
    setTypedPhone(typed)
    setError('')
    waitFor(0)
  }

  async function send(event?: FormEvent) {
    event?.preventDefault()
    const phone = phase === 'code' ? sentTo : indianMobile(typedPhone)
    if (!phone) {
      setError(PHONE_MESSAGE)
      return
    }
    setBusy(true)
    setError('')
    try {
      waitFor(await requestOtp(phone))
      setSentTo(phone)
      setCode('')
      setPhase('code')
    } catch (reason) {
      if (reason instanceof SignInLimitError) {
        waitFor(reason.retryAfter)
        // The code that was sent before the limit may still work.
        if (phone === sentTo) setPhase('code')
      }
      setError(wordsOf(reason, 'Could not send the code.'))
    } finally {
      setBusy(false)
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { token } = await verifyOtp(sentTo, code, consent, marketing)
      setToken(token)
      navigate(next ?? '/checkout')
    } catch (reason) {
      setError(wordsOf(reason, 'That code did not work.'))
    } finally {
      setBusy(false)
    }
  }

  function changeNumber() {
    setPhase('phone')
    setCode('')
    setError('')
    waitFor(0)
  }

  const sendLabel = secondsLeft ? `New code in ${waitLabel(secondsLeft)}` : 'Send secure code'
  return (
    <section className="signin-page">
      <div className="signin-story">
        <span className="eyebrow">Your lot, kept with you</span>
        <h1>No password to forget.</h1>
        <p>We use your phone only to secure orders and send fulfilment updates you explicitly consent to.</p>
        <dl>
          <div><dt>01</dt><dd>Six-digit code</dd></div>
          <div><dt>02</dt><dd>Purpose-specific consent</dd></div>
          <div><dt>03</dt><dd>Your orders and tracking</dd></div>
        </dl>
      </div>
      <div className="signin-form">
        <span className="brand-mark">VAJ</span>
        <h2>{phase === 'phone' ? 'Sign in with your phone' : 'Check your messages'}</h2>
        <p>{phase === 'phone' ? 'We’ll text a one-time six-digit code.' : `Code sent to ${sentTo}`}</p>
        {error && <div className="error" role="alert">{error}</div>}
        {phase === 'phone' ? (
          <form onSubmit={send} className="stack">
            <label>
              Mobile number
              <div className="phone-input">
                <span>+91</span>
                <input
                  aria-label="Phone number" inputMode="tel" autoComplete="tel-national" placeholder="98450 22319"
                  value={typedPhone} onChange={(e) => changePhone(e.target.value)}
                />
              </div>
            </label>
            <button className="btn" disabled={busy || typedPhone.trim().length < 10 || secondsLeft > 0}>
              {busy ? 'Sending…' : sendLabel}
            </button>
          </form>
        ) : (
          <form onSubmit={verify} className="stack">
            <label>
              Six-digit code
              <input
                ref={codeRef} aria-label="Code" className="otp-input" inputMode="numeric" autoComplete="one-time-code"
                value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </label>
            <button
              className="text-link resend" type="button" disabled={secondsLeft > 0 || busy} onClick={() => send()}
            >
              {secondsLeft ? `Resend in ${waitLabel(secondsLeft)}` : 'Resend code'}
            </button>
            <label className="check consent">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>
                I consent to use of my phone and delivery details for order fulfilment under the DPDP notice.{' '}
                <strong>Required.</strong>
              </span>
            </label>
            <label className="check consent optional">
              <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
              <span>Send occasional harvest and recipe updates. Optional and separate.</span>
            </label>
            <button className="btn" disabled={busy || code.length !== 6 || !consent}>
              {busy ? 'Verifying…' : 'Verify & continue'}
            </button>
            <button className="text-link" type="button" disabled={busy} onClick={changeNumber}>
              Use another number
            </button>
          </form>
        )}
        <small className="privacy-note">
          Purpose-limited · withdraw marketing consent anytime · no passwords stored
        </small>
      </div>
    </section>
  )
}

function SignedIn({ onSignedOut }: { onSignedOut: (reason: string) => void }) {
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    setError('')
    fetchMe()
      .then((me) => { if (!cancelled) setCustomer(me) })
      .catch((reason: unknown) => {
        if (cancelled) return
        if (reason instanceof SignedOutError) {
          clearToken()
          onSignedOut(reason.message)
        } else setError(wordsOf(reason, 'Could not load your account.'))
      })
    return () => { cancelled = true }
  }, [attempt, onSignedOut])

  async function leave() {
    setBusy(true)
    try {
      await signOut()
      onSignedOut('')
    } catch {
      onSignedOut('You are signed out on this device, but the shop did not confirm that the session has ended.')
    }
  }

  return (
    <section className="container form-narrow page-top account-page">
      <span className="eyebrow">Your account</span>
      <h1>You are signed in</h1>
      {error ? (
        <div className="error" role="alert">{error}</div>
      ) : (
        <p>{customer ? customer.phone : 'Loading your account…'}</p>
      )}
      <div className="button-row">
        <Link to="/orders" className="btn">Your orders</Link>
        {error && (
          <button className="btn" type="button" onClick={() => setAttempt(attempt + 1)}>Try again</button>
        )}
        <button className="btn ghost" type="button" disabled={busy} onClick={leave}>
          {busy ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </section>
  )
}
