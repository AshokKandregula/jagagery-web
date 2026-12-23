import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchProducts, type CurrentLot, type Product } from '../api/client'
import { ProductCard } from '../components/ProductCard'

const PROCESS = [['01', 'Cane cut', 'First light, on four cooperative farms.'], ['02', 'Crushed', 'Within four hours while the cane is alive.'], ['03', 'Nine-hour boil', 'Open iron kadhai, skimmed by hand.'], ['04', 'Set & sealed', 'Wooden moulds, then the lot mark.']]

export function HomeRevamp() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = () => { setLoading(true); setError(''); fetchProducts().then(setProducts).catch(() => setError('The mill catalogue is taking longer than usual.')).finally(() => setLoading(false)) }
  useEffect(load, [])
  const lot = products.find((product) => product.is_available && product.current_lot)?.current_lot

  return <>
    <section className="hero"><div className="container hero-grid"><div className="hero-copy"><span className="eyebrow">Harvest 2026 · Anakapalli</span><h1>Jaggery, exactly as it left the kadhai.</h1><p>One mill, four farms, nine hours over a wood fire. Nothing blended in, nothing bleached out — and a lot number on every sold block.</p><div className="button-row"><Link to="/shop" className="btn">Shop the catalog</Link><a className="text-link" href="#traceability">Trace how it was made ↓</a></div></div><div className="hero-media" role="img" aria-label="Fresh jaggery blocks cooling on wooden moulds"><span>{lot ? 'Fresh off the pan' : 'Catalog ready'}</span><strong>{lot?.code || 'Stock update pending'}</strong><small>{lot ? `${Number(lot.remaining_kg).toFixed(0)} kg left` : 'Products remain available to browse'}</small></div></div></section>
    <section className="container process" id="mill"><div className="section-kicker"><span className="eyebrow">One mill. Nothing hidden.</span><h2>From cane to block</h2></div><div className="process-grid">{PROCESS.map(([no, title, copy]) => <article key={no}><span>{no}</span><h3>{title}</h3><p>{copy}</p></article>)}</div></section>
    <section className="harvest-section"><div className="container"><div className="section-head"><div><span className="eyebrow">The catalog</span><h2>Published once, stocked by lot</h2></div><Link className="text-link" to="/shop">Shop all forms →</Link></div>{loading && <div className="loading" aria-live="polite">Reading the catalog…</div>}{error && <div className="state-panel" role="alert"><p>{error}</p><button className="btn ghost" onClick={load}>Try again</button></div>}{!loading && !error && <div className="product-row">{products.slice(0, 4).map((product, index) => <ProductCard key={product.id} product={product} index={index + 1} />)}{products.length === 0 && <p className="muted">The catalog is being prepared.</p>}</div>}</div></section>
    <section className="container proof-grid" id="traceability"><div><span className="eyebrow">Proof over adjectives</span><h2>Read the lot record.</h2><p>Stock is offered after its product, pack, quantity, lot status, manufacture date, and expiry checks pass. Lab evidence appears when recorded.</p></div><OpenLot lot={lot} loading={loading} failed={Boolean(error)} onRetry={load} /></section>
    <section className="founder" id="journal"><div className="container"><blockquote>“If I cannot tell you which field the cane came from, it does not leave our mill. Nothing gets blended into anonymity.”</blockquote><p>— The mill team, Anakapalli</p></div></section>
  </>
}

interface OpenLotProps {
  lot: CurrentLot | null | undefined
  loading: boolean
  failed: boolean
  onRetry: () => void
}

function OpenLot({ lot, loading, failed, onRetry }: OpenLotProps) {
  if (lot) {
    return (
      <dl className="lot-facts">
        <div><dt>Open lot</dt><dd>{lot.code}</dd></div>
        <div><dt>Pressed</dt><dd>{lot.pressed_on}</dd></div>
        {lot.lab && <div><dt>Laboratory</dt><dd>{lot.lab}</dd></div>}
        {lot.sulphur && <div><dt>Sulphur</dt><dd>{lot.sulphur}</dd></div>}
      </dl>
    )
  }
  if (loading) return <div className="loading">Reading the open lot…</div>
  if (failed) {
    return (
      <div className="state-panel">
        <p>The open lot could not be read.</p>
        <button className="btn ghost" onClick={onRetry}>Try again</button>
      </div>
    )
  }
  return (
    <div className="state-panel">
      <h3>No sellable lot is open.</h3>
      <p>Published product details remain available while the mill prepares current stock.</p>
    </div>
  )
}
