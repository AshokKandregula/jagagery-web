import { useEffect, useState } from 'react'
import { fetchSeller, type Seller } from './api/client'

/** The shop's own facts. `seller` is null until they arrive; `retry` asks again after an error. */
export function useSeller() {
  const [seller, setSeller] = useState<Seller | null>(null)
  const [error, setError] = useState('')
  const [tries, setTries] = useState(1)

  useEffect(() => {
    let cancelled = false
    setError('')
    fetchSeller()
      .then((facts) => { if (!cancelled) setSeller(facts) })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : String(err)) })
    return () => { cancelled = true }
  }, [tries])

  return { seller, error, retry: () => setTries(tries + 1) }
}
