import { Link } from 'react-router-dom'

/** Shown instead of orders to someone who is signed out. Signing in leads back to `next`. */
export function OrdersSignIn({ next }: { next: string }) {
  return (
    <section className="container form-narrow page-top orders-page">
      <div className="state-panel">
        <h1>Sign in to see your orders.</h1>
        <p>Use the phone number you ordered with.</p>
        <Link to="/account" state={{ next }} className="btn">Sign in with phone</Link>
      </div>
    </section>
  )
}
