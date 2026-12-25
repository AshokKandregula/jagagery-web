import { type FormEvent, useEffect, useState } from 'react'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { fetchProducts } from './api/client'
import { useCart } from './cart/CartContext'
import { AccountRevamp } from './pages/AccountRevamp'
import { BagRevamp } from './pages/BagRevamp'
import { CheckoutRevamp } from './pages/CheckoutRevamp'
import { ConfirmationRevamp } from './pages/ConfirmationRevamp'
import { HomeRevamp } from './pages/HomeRevamp'
import { ListingRevamp } from './pages/ListingRevamp'
import { OrderDetails } from './pages/OrderDetails'
import { Orders } from './pages/Orders'
import { ProductDetailRevamp } from './pages/ProductDetailRevamp'
import { TrackingRevamp } from './pages/TrackingRevamp'
import { Wholesale } from './pages/Wholesale'
import { useSeller } from './useSeller'

export function AppShell() {
  const { count } = useCart()
  const navigate = useNavigate()
  const [lot, setLot] = useState<{ code: string; left: string } | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  // No number is claimed while it is unknown, whether not recorded or not loaded.
  const licence = useSeller().seller?.fssai_licence

  useEffect(() => {
    fetchProducts().then((products) => {
      const current = products.find((product) => product.current_lot)?.current_lot
      if (current) setLot({ code: current.code, left: Number(current.remaining_kg).toFixed(0) })
    }).catch(() => undefined)
  }, [])

  function search(event: FormEvent) {
    event.preventDefault()
    if (query.trim()) navigate(`/shop?search=${encodeURIComponent(query.trim())}`)
    setSearchOpen(false)
  }

  return <>
    <div className="announce"><div className="container"><span>{lot ? `Open lot ${lot.code} · ${lot.left} kg remaining` : 'Catalog open · availability shown per pack'}</span><span>Free shipping over ₹799{licence && ` · FSSAI ${licence}`}</span></div></div>
    <header className="nav">
      <div className="container">
        <Link to="/" className="brand" aria-label="Verified Anakapalli Jaggery home"><span className="brand-mark">VAJ</span><span>Verified Anakapalli Jaggery</span></Link>
        <button className="menu-toggle" aria-expanded={menuOpen} aria-label="Open menu" onClick={() => setMenuOpen(!menuOpen)}>Menu</button>
        <nav className={`nav-links ${menuOpen ? 'open' : ''}`} aria-label="Main navigation" onClick={() => setMenuOpen(false)}>
          <Link to="/shop">Shop</Link><a href="/#mill">The mill</a><a href="/#traceability">Traceability</a><Link to="/wholesale">Wholesale</Link><a href="/#journal">Journal</a>
          <button className="nav-action" onClick={() => setSearchOpen(!searchOpen)}>Search</button><Link to="/account">Account</Link><Link to="/bag" className="bag-link">Bag <span>{count}</span></Link>
        </nav>
      </div>
      {searchOpen && <form className="site-search container" onSubmit={search}><label htmlFor="site-search">Search the harvest</label><input id="site-search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Block, cubes, chai…" /><button className="btn" type="submit">Search</button></form>}
    </header>
    <main><Routes><Route path="/" element={<HomeRevamp />} /><Route path="/shop" element={<ListingRevamp />} /><Route path="/shop/:id" element={<ProductDetailRevamp />} /><Route path="/bag" element={<BagRevamp />} /><Route path="/account" element={<AccountRevamp />} /><Route path="/checkout" element={<CheckoutRevamp />} /><Route path="/orders" element={<Orders />} /><Route path="/orders/:id" element={<OrderDetails />} /><Route path="/order/:id" element={<ConfirmationRevamp />} /><Route path="/order/:id/tracking" element={<TrackingRevamp />} /><Route path="/wholesale" element={<Wholesale />} /></Routes></main>
    <footer><div className="container footer-grid"><div><strong>Verified Anakapalli Jaggery</strong><p>Sweetness with a place of birth. Every pack carries its lot home.</p></div><div><strong>Shop</strong><Link to="/shop">Current harvest</Link><Link to="/wholesale">Wholesale</Link></div><div><strong>Know</strong><a href="/#mill">The mill</a><a href="/#traceability">Traceability</a><a href="/#journal">Journal</a></div><div><strong>Help</strong><Link to="/account">Your account</Link><span>Shipping &amp; freshness</span><span>Privacy · DPDP</span></div></div><div className="container footer-base">{licence && `FSSAI ${licence} · `}Anakapalli, Andhra Pradesh · Replaced if it hardens.</div></footer>
  </>
}
