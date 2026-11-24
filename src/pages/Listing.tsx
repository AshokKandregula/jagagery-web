import { useEffect, useState } from 'react'
import { fetchProducts, type Product } from '../api/client'
import { ProductCard } from '../components/ProductCard'

// Listing — "filter by form, not by noise" (design 3a).
const FORMS = [
  { key: '', label: 'All' },
  { key: 'BLOCK', label: 'Block' },
  { key: 'CUBES', label: 'Cubes' },
  { key: 'POWDER', label: 'Powder' },
  { key: 'LIQUID', label: 'Liquid' },
]

export function Listing() {
  const [form, setForm] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    fetchProducts(form ? { form } : {})
      .then(setProducts)
      .finally(() => setLoading(false))
  }, [form])

  return (
    <section className="container" style={{ paddingTop: 40 }}>
      <span className="eyebrow">Shop the harvest</span>
      <h1 style={{ fontSize: 40, margin: '10px 0 4px' }}>Four forms, one batch</h1>
      <p className="muted">Everything here comes from the same nine-hour boil.</p>

      <div className="filters">
        {FORMS.map((f) => (
          <button
            key={f.key}
            className={`chip ${form === f.key ? 'active' : ''}`}
            onClick={() => setForm(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="loading">Loading…</div>
      ) : (
        <div className="grid">
          {products.map((p) => <ProductCard key={p.id} product={p} />)}
          {products.length === 0 && <p className="muted">No products match that form.</p>}
        </div>
      )}
    </section>
  )
}
