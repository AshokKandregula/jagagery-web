import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchProducts, type Product } from '../api/client'
import { ProductCard } from '../components/ProductCard'

const FORMS = [['', 'All'], ['BLOCK', 'Block'], ['CUBES', 'Cubes'], ['POWDER', 'Powder'], ['LIQUID', 'Liquid']]
const PACKS = [400, 500, 1000, 1400]
const USES = ['chai', 'baking', 'payasam', 'daily']

export function ListingRevamp() {
  const [params] = useSearchParams()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true), [error, setError] = useState('')
  const [form, setForm] = useState(''), [pack, setPack] = useState<number | null>(null), [useCase, setUseCase] = useState(''), [sort, setSort] = useState('featured')
  const load = () => { setLoading(true); setError(''); fetchProducts().then(setProducts).catch(() => setError('We could not read the harvest right now.')).finally(() => setLoading(false)) }
  useEffect(load, [])
  const query = params.get('search')?.toLowerCase() || ''
  const visible = useMemo(() => products.filter((product) => {
    const matchesQuery = !query || `${product.name} ${product.description} ${product.subtitle}`.toLowerCase().includes(query)
    return matchesQuery && (!form || product.variants.some((variant) => variant.form === form)) && (!pack || product.variants.some((variant) => variant.pack_size_grams === pack)) && (!useCase || product.use_cases.includes(useCase))
  }).sort((a, b) => {
    const pa = Number(a.variants[0]?.price ?? 0), pb = Number(b.variants[0]?.price ?? 0)
    if (sort === 'price-asc') return pa - pb
    if (sort === 'price-desc') return pb - pa
    if (sort === 'rating') return Number(b.rating) - Number(a.rating)
    return a.id - b.id
  }), [products, query, form, pack, useCase, sort])

  const countFor = (kind: string) => products.filter((product) => !kind || product.variants.some((variant) => variant.form === kind)).length
  return <section className="container listing page-top"><div className="listing-head"><div><span className="eyebrow">Shop the catalog</span><h1>Every useful form.</h1><p className="muted">Published products stay visible; each pack shows its live stock state.</p></div><label className="sort">Sort<select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">Featured</option><option value="price-asc">Price · low to high</option><option value="price-desc">Price · high to low</option><option value="rating">Top rated</option></select></label></div>
    <div className="catalog-layout"><aside className="filter-panel" aria-label="Product filters"><fieldset><legend>Form</legend>{FORMS.map(([key, label]) => <button key={key} className={form === key ? 'filter-active' : ''} onClick={() => setForm(key)}><span>{label}</span><small>{countFor(key)}</small></button>)}</fieldset><fieldset><legend>Pack size</legend><div className="filter-chips">{PACKS.map((grams) => <button key={grams} aria-pressed={pack === grams} onClick={() => setPack(pack === grams ? null : grams)}>{grams === 1000 ? '1kg' : grams === 1400 ? '1.4kg' : `${grams}g`}</button>)}</div></fieldset><fieldset><legend>Use it for</legend><div className="filter-chips">{USES.map((value) => <button key={value} aria-pressed={useCase === value} onClick={() => setUseCase(useCase === value ? '' : value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}</div></fieldset><button className="text-link clear-filters" onClick={() => { setForm(''); setPack(null); setUseCase('') }}>Clear filters</button></aside>
      <div className="catalog-results"><div className="result-count">{visible.length} products{query && ` for “${query}”`}</div>{loading && <div className="loading">Reading the mill shelf…</div>}{error && <div className="state-panel" role="alert"><p>{error}</p><button className="btn ghost" onClick={load}>Try again</button></div>}{!loading && !error && <div className="grid">{visible.map((product, index) => <ProductCard key={product.id} product={product} index={index + 1} />)}</div>}{!loading && !error && visible.length === 0 && <div className="state-panel"><h2>No catalog match.</h2><p>Try clearing a filter to see all published products.</p><button className="btn ghost" onClick={() => { setForm(''); setPack(null); setUseCase('') }}>Show all</button></div>}</div></div>
  </section>
}
