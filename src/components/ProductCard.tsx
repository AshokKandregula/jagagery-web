import { Link } from 'react-router-dom'
import type { Product } from '../api/client'
import { useCart } from '../cart/CartContext'

// One product card (design 2e "apothecary label" style): SKU, name, price, add-to-bag.
export function ProductCard({ product, index }: { product: Product; index?: number }) {
  const { add, items, setQuantity } = useCart()
  // Prefer a sellable pack, but still show catalog information when all stock is gone.
  const variant = product.variants.find((item) => item.is_active && item.is_available)
    ?? product.variants.find((item) => item.is_active)
    ?? product.variants[0]
  const canBuy = Boolean(variant?.is_active && variant.is_available)
  const lot = variant?.current_lot
  // How many of this pack the bag already holds. Once it holds any, the button
  // becomes a − / + stepper; taking it back to zero removes the pack from the bag.
  const inBag = items.find((item) => item.variantId === variant?.id)?.quantity ?? 0
  const atLimit = inBag >= (variant?.available_quantity ?? Number.POSITIVE_INFINITY)

  function addToBag() {
    if (!variant || !canBuy) return
    add({
      variantId: variant.id, name: product.name, sku: variant.sku,
      price: variant.price, packSizeGrams: variant.pack_size_grams,
      formDisplay: variant.form_display, lotCode: lot?.code,
      availableQuantity: variant.available_quantity,
      gstRate: product.gst_rate,
    })
  }

  return (
    <article className="card">
      <div className="product-media" aria-hidden="true"><span>{String(index ?? product.id).padStart(2, '0')}</span></div>
      <div className="card-meta"><span className="sku">NO. {String(index ?? product.id).padStart(2, '0')} · {variant?.sku ?? product.jaggery_type_display}</span>{lot && <span>Lot {lot.code}</span>}</div>
      <h3><Link to={`/shop/${product.id}`}>{product.name}</Link></h3>
      <p className="desc">{product.subtitle || product.description || 'Slow-set, iron-boiled, single origin.'}</p>
      <div className="rating" aria-label={`${product.rating} out of 5 from ${product.review_count} reviews`}>★ {product.rating} <span>({product.review_count})</span></div>
      {variant && (
        <div className="price">
          ₹ {Number(variant.price).toFixed(0)}
          {variant.mrp && Number(variant.mrp) > Number(variant.price) && (
            <span className="mrp">₹ {Number(variant.mrp).toFixed(0)}</span>
          )}
        </div>
      )}
      {!canBuy && <div className="stock-status" role="status">Out of stock</div>}
      <div className="card-actions"><Link className="text-link" to={`/shop/${product.id}`}>See details</Link>{variant && inBag > 0
        ? <div className="stepper" role="group" aria-label={`${product.name} in bag`}>
            <button aria-label={`Decrease ${product.name}`} onClick={() => setQuantity(variant.id, inBag - 1)}>−</button>
            <span aria-live="polite">{inBag}</span>
            <button aria-label={`Increase ${product.name}`} disabled={!canBuy || atLimit} onClick={addToBag}>+</button>
          </div>
        : <button className="btn" onClick={addToBag} disabled={!canBuy}>Add to bag</button>}</div>
    </article>
  )
}
