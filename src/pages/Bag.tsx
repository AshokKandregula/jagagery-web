import { Link } from 'react-router-dom'
import { useCart } from '../cart/CartContext'
import { shippingFor } from '../cart/cartMath'

// The bag (design 3b). Adjust quantities, remove lines, see the money — then checkout.
export function Bag() {
  const { items, setQuantity, remove, subtotalValue } = useCart()

  if (items.length === 0) {
    return (
      <section className="container" style={{ paddingTop: 40 }}>
        <h1>Your bag is empty</h1>
        <p className="muted">Nothing here yet.</p>
        <Link to="/shop" className="btn">Shop the harvest</Link>
      </section>
    )
  }

  const shipping = shippingFor(subtotalValue)
  const total = subtotalValue + shipping

  return (
    <section className="container" style={{ paddingTop: 40 }}>
      <h1>Your bag</h1>
      <table className="bag-table">
        <thead>
          <tr><th>Item</th><th>Price</th><th>Qty</th><th>Line</th><th></th></tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.variantId}>
              <td>{i.name}<div className="muted">{i.packSizeGrams}g · {i.formDisplay}</div></td>
              <td>₹{Number(i.price).toFixed(0)}</td>
              <td>
                <div className="stepper">
                  <button aria-label={`Decrease ${i.name}`} onClick={() => setQuantity(i.variantId, i.quantity - 1)}>−</button>
                  <span>{i.quantity}</span>
                  <button aria-label={`Increase ${i.name}`} onClick={() => setQuantity(i.variantId, i.quantity + 1)}>+</button>
                </div>
              </td>
              <td>₹{(Number(i.price) * i.quantity).toFixed(0)}</td>
              <td><button className="link-btn" onClick={() => remove(i.variantId)}>Remove</button></td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="summary">
        <div><span>Subtotal</span><span>₹{subtotalValue.toFixed(0)}</span></div>
        <div><span>Shipping</span><span>{shipping === 0 ? 'Free' : `₹${shipping}`}</span></div>
        <div className="grand"><span>Total</span><span>₹{total.toFixed(0)}</span></div>
        <Link to="/checkout" className="btn">Checkout</Link>
      </div>
    </section>
  )
}
