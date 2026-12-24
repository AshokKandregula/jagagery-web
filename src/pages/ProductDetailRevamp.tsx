import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchProduct, fetchSeller, type Product, type Seller } from '../api/client'
import { useCart } from '../cart/CartContext'
import { LabelFacts } from '../components/LabelFacts'

type Tab = 'story' | 'nutrition' | 'traceability'

export function ProductDetailRevamp() {
  const { id } = useParams()
  const { add } = useCart()
  const [product, setProduct] = useState<Product | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  const [tab, setTab] = useState<Tab>('story')
  const [seller, setSeller] = useState<Seller | null>(null)
  const [sellerError, setSellerError] = useState('')
  const [sellerTry, setSellerTry] = useState(0)

  const load = () => {
    setLoading(true)
    setError('')
    fetchProduct(Number(id))
      .then((data) => {
        setProduct(data)
        const first = data.variants.find((item) => item.is_active && item.is_available)
          ?? data.variants.find((item) => item.is_active)
          ?? data.variants[0]
        setSelected(first?.id ?? null)
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Not found.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [id])

  useEffect(() => {
    let cancelled = false
    setSellerError('')
    fetchSeller()
      .then((facts) => { if (!cancelled) setSeller(facts) })
      .catch((err) => { if (!cancelled) setSellerError(err instanceof Error ? err.message : String(err)) })
    return () => { cancelled = true }
  }, [sellerTry])

  const variant = useMemo(
    () => product?.variants.find((item) => item.id === selected),
    [product, selected],
  )

  if (loading) return <section className="container"><div className="loading">Reading the catalog…</div></section>
  if (error || !product) return <section className="container page-top state-panel"><p>{error || 'Not found.'}</p><button className="btn ghost" onClick={load}>Try again</button></section>

  const lot = variant?.current_lot ?? null
  // Number() drops the trailing zeros of the API string: "5.00" → 5, "2.50" → 2.5.
  // No rate at all (an older backend) is unknown, not zero, so the caption then says nothing.
  const gstRate = product.gst_rate === undefined ? null : Number(product.gst_rate)
  const gstCaption = gstRate === null ? '' : gstRate > 0 ? ` · + ${gstRate}% GST` : ' · no GST'
  const canBuy = Boolean(variant?.is_active && variant.is_available)
  const saving = variant && Number(variant.mrp) > 0
    ? Math.round((1 - Number(variant.price) / Number(variant.mrp)) * 100)
    : 0

  function addToBag() {
    if (!variant || !canBuy) return
    add({
      variantId: variant.id,
      name: product!.name,
      sku: variant.sku,
      price: variant.price,
      packSizeGrams: variant.pack_size_grams,
      formDisplay: variant.form_display,
      lotCode: lot?.code,
      availableQuantity: variant.available_quantity,
      gstRate: product!.gst_rate,
    }, quantity)
    setAdded(true)
  }

  return <section className="container product-detail page-top">
    <Link to="/shop" className="text-link">← Back to the catalog</Link>
    <div className="detail-grid">
      <div className="gallery">
        <div className="gallery-main">
          <span>{lot ? `Lot ${lot.code}` : 'Not currently stocked'}</span>
          <strong>Open-pan<br />bellam</strong>
          <button aria-label="Play mill film">▶ Watch the 9-hour boil</button>
        </div>
        <div className="gallery-thumbs"><button aria-label="View jaggery block">Block</button><button aria-label="View wooden mould">Mould</button><button aria-label="View the farm">Farm</button></div>
      </div>
      <div className="product-buy">
        <span className="eyebrow">Single-origin · Anakapalli</span>
        <h1>{product.name}</h1>
        <p className="subtitle">{product.subtitle}</p>
        <div className="rating large">★ {product.rating} <a href="#reviews">{product.review_count} verified reviews</a></div>
        {variant && <>
          <div className="detail-price"><strong>₹{Number(variant.price).toFixed(0)}</strong><del>₹{Number(variant.mrp).toFixed(0)}</del>{saving > 0 && <span>Save {saving}%</span>}</div>
          <p className="per-kg">₹{Math.round(Number(variant.price) / variant.pack_size_grams * 1000)} / kg{gstCaption}</p>
        </>}
        <fieldset className="size-picker">
          <legend>Choose a pack</legend>
          {product.variants.map((item) => <button
            key={item.id}
            aria-pressed={selected === item.id}
            disabled={!item.is_active}
            onClick={() => { setSelected(item.id); setQuantity(1); setAdded(false) }}
          >
            <strong>{item.pack_size_grams >= 1000 ? `${item.pack_size_grams / 1000}kg` : `${item.pack_size_grams}g`}</strong>
            <small>{item.form_display}{item.is_available ? '' : ' · Out of stock'}</small>
          </button>)}
        </fieldset>
        {!canBuy && <p className="stock-status" role="status">This pack is currently out of stock.</p>}
        <div className="buy-row">
          <div className="stepper">
            <button aria-label="Decrease quantity" onClick={() => setQuantity(Math.max(1, quantity - 1))}>−</button>
            <span>{quantity}</span>
            <button aria-label="Increase quantity" disabled={!canBuy || quantity >= (variant?.available_quantity ?? 0)} onClick={() => setQuantity(quantity + 1)}>+</button>
          </div>
          <button className="btn" onClick={addToBag} disabled={!canBuy}>Add to bag · ₹{variant ? (Number(variant.price) * quantity).toFixed(0) : '—'}</button>
        </div>
        {added && <div className="success-note" role="status">Added to your bag. <Link to="/bag">Review bag →</Link></div>}
        <div className="delivery-note">{canBuy ? <><strong>Stock and lot checked again at checkout</strong><span>Freshness promise · replaced if it hardens</span></> : <><strong>Catalog details remain available</strong><span>Purchase opens after an active pack is allocated to current stock</span></>}</div>
      </div>
    </div>
    {variant && <LabelFacts
      product={product}
      variant={variant}
      seller={seller}
      sellerError={sellerError}
      onRetry={() => setSellerTry(sellerTry + 1)}
    />}
    <div className="proof-tabs">
      <div role="tablist" aria-label="Product proof"><button role="tab" aria-selected={tab === 'story'} onClick={() => setTab('story')}>What it is</button><button role="tab" aria-selected={tab === 'nutrition'} onClick={() => setTab('nutrition')}>Nutrition</button><button role="tab" aria-selected={tab === 'traceability'} onClick={() => setTab('traceability')}>Traceability</button></div>
      {tab === 'story' && <div className="tab-panel"><h2>Catalog description</h2><p>{product.description}</p></div>}
      {tab === 'nutrition' && <div className="tab-panel nutrition-chips">
        {Object.entries(product.nutrition).map(([key, value]) => <div key={key}><strong>{String(value)}</strong><span>{key.replace(/_/g, ' ')}</span></div>)}
        {lot?.moisture_pct && <div><strong>{lot.moisture_pct}%</strong><span>Lot moisture</span></div>}
        {Object.keys(product.nutrition).length === 0 && !lot?.moisture_pct && <p>No nutrition values have been published yet.</p>}
      </div>}
      {tab === 'traceability' && (lot ? <div className="tab-panel trace-grid" aria-label={`Proof for lot ${lot.code}`}>
        {lot.farms && <div><span>01</span><strong>Farm</strong><small>{lot.farms}</small></div>}
        {lot.mill && <div><span>02</span><strong>Mill</strong><small>{lot.mill}</small></div>}
        <div><span>03</span><strong>Pressed</strong><small>{lot.pressed_on}</small></div>
        {lot.lab && <div><span>04</span><strong>Lab report</strong><small>{lot.lab}{lot.sulphur ? ` · sulphur ${lot.sulphur}` : ''}</small></div>}
        <div><span>05</span><strong>Current allocation</strong><small>{lot.code}</small></div>
      </div> : <div className="tab-panel state-panel"><h2>No sellable lot for this pack.</h2><p>Lot provenance will appear after current stock is allocated.</p></div>)}
    </div>
    <section id="reviews" className="review-strip"><span className="eyebrow">What kitchens say</span><h2>“Clean sweetness, and I can finally see where it came from.”</h2><p>Verified buyer · Bengaluru</p></section>
  </section>
}
