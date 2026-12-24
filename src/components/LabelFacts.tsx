import type { Product, Seller, Variant } from '../api/client'
import { packFacts, shopFacts } from '../label/labelFacts'

interface LabelFactsProps {
  product: Product
  variant: Variant
  /** null while it loads. */
  seller: Seller | null
  sellerError: string
  onRetry: () => void
}

/** The facts of the packet's label, for the chosen pack. */
export function LabelFacts({ product, variant, seller, sellerError, onRetry }: LabelFactsProps) {
  const facts = [...packFacts(product, variant), ...(seller ? shopFacts(seller) : [])]
  return (
    <section className="label-facts" aria-labelledby="label-facts-title">
      <h2 id="label-facts-title">What the label says</h2>
      <dl>
        {facts.map((fact) => (
          <div key={fact.label} className={fact.isMissing ? 'missing' : ''}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      {sellerError && (
        <div role="alert">
          <p>{sellerError}</p>
          <button className="btn ghost" type="button" onClick={onRetry}>Try again</button>
        </div>
      )}
      {!seller && !sellerError && <p role="status">Loading the packer’s details…</p>}
    </section>
  )
}
