import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchProduct, type Product } from '../api/client'
import { useCart } from '../cart/CartContext'

// One product: pick a pack (variant) and add it to the bag (design 2e/1b).
export function ProductDetail() {
  const { id } = useParams()
  const { add } = useCart()
  const [product, setProduct] = useState<Product | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const [added, setAdded] = useState(false)

  useEffect(() => {
    setLoading(true)
    fetchProduct(Number(id))
      .then((p) => {
        setProduct(p)
        setSelected(p.variants[0]?.id ?? null)
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Not found.'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) return <section className="container"><div className="loading">Loading…</div></section>
  if (error || !product) return <section className="container"><p className="muted">{error || 'Not found.'}</p></section>

  const variant = product.variants.find((v) => v.id === selected)

  function addToBag() {
    if (!product || !variant) return
    add({
      variantId: variant.id, name: product.name, sku: variant.sku,
      price: variant.price, packSizeGrams: variant.pack_size_grams,
      formDisplay: variant.form_display,
      gstRate: product.gst_rate,
    })
    setAdded(true)
  }

  return (
    <section className="container detail">
      <Link to="/shop" className="muted">← Back to shop</Link>
      <h1 style={{ fontSize: 38, margin: '10px 0 6px' }}>{product.name}</h1>
      <p className="muted">{product.description || 'Slow-set, iron-boiled, single origin.'}</p>

      <div className="variant-picker">
        {product.variants.map((v) => (
          <button
            key={v.id}
            className={`chip ${selected === v.id ? 'active' : ''}`}
            onClick={() => { setSelected(v.id); setAdded(false) }}
          >
            {v.pack_size_grams}g · {v.form_display}
          </button>
        ))}
      </div>

      {variant && (
        <div className="price" style={{ fontSize: 26 }}>
          ₹ {Number(variant.price).toFixed(0)}
          {Number(variant.mrp) > Number(variant.price) && (
            <span className="mrp">₹ {Number(variant.mrp).toFixed(0)}</span>
          )}
        </div>
      )}

      <div className="detail-actions">
        <button className="btn" onClick={addToBag} disabled={!variant}>Add to bag</button>
        {added && <Link to="/bag" className="muted">In your bag — view →</Link>}
      </div>
    </section>
  )
}
