import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchProducts, type Product } from '../api/client'
import { ProductCard } from '../components/ProductCard'

// Home — provenance-led, one batch in focus (design 1a).
export function Home() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchProducts()
      .then(setProducts)
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false))
  }, [])

  return (
    <>
      <section className="hero">
        <div className="container">
          <span className="eyebrow">Harvest 2026 · Anakapalli</span>
          <h1>Jaggery, exactly as it left the kadhai.</h1>
          <p>
            One mill, four farms, nine hours over a wood fire. Nothing blended in,
            nothing bleached out — and a lot number on every block so you can read it
            back to the field.
          </p>
          <div style={{ marginTop: 24, display: 'flex', gap: 12 }}>
            <Link to="/shop" className="btn">Shop this batch</Link>
            <a className="btn ghost" href="#trace">Trace a lot number</a>
          </div>
        </div>
      </section>

      <section className="container" id="shop">
        <div className="section-head">
          <h2>This batch · all four forms</h2>
          <Link className="muted" to="/shop">See all →</Link>
        </div>
        {loading && <div className="loading">Loading the mill's current lot…</div>}
        {error && <div className="loading">Couldn't reach the catalog API. Is the backend running on :8000?</div>}
        {!loading && !error && (
          <div className="grid">
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
            {products.length === 0 && <p className="muted">No published products yet.</p>}
          </div>
        )}
      </section>
    </>
  )
}
