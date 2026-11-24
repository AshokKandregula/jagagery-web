import { Link, Route, Routes } from 'react-router-dom'
import { useCart } from './cart/CartContext'
import { Home } from './pages/Home'
import { Listing } from './pages/Listing'
import { ProductDetail } from './pages/ProductDetail'
import { Bag } from './pages/Bag'
import { Account } from './pages/Account'
import { Checkout } from './pages/Checkout'
import { Confirmation } from './pages/Confirmation'
import { Tracking } from './pages/Tracking'

export function App() {
  const { count } = useCart()

  return (
    <>
      <div className="announce">
        <div className="container">
          <span>Catalog open · availability shown per pack</span>
          <span>Free shipping over ₹799 · FSSAI 10021003000456</span>
        </div>
      </div>

      <header className="nav">
        <div className="container">
          <Link to="/" className="brand">ANAKAPALLI</Link>
          <nav className="nav-links">
            <Link to="/shop">Shop</Link>
            <a href="#">The mill</a>
            <a href="#">Traceability</a>
            <a href="#">Wholesale</a>
            <Link to="/bag">Bag{count > 0 ? ` (${count})` : ''}</Link>
          </nav>
        </div>
      </header>

      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Listing />} />
          <Route path="/shop/:id" element={<ProductDetail />} />
          <Route path="/bag" element={<Bag />} />
          <Route path="/account" element={<Account />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/order/:id" element={<Confirmation />} />
          <Route path="/order/:id/tracking" element={<Tracking />} />
        </Routes>
      </main>

      <footer>
        <div className="container">
          Verified Anakapalli Jaggery · natural jaggery from the Godavari delta ·
          shipped within 24 hours of order, across India.
        </div>
      </footer>
    </>
  )
}
