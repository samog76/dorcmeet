import { useEffect, useState } from 'react'
import { meterFor, type Meter } from '../lib/catfish'

/** The catfish meter for one profile (shared, batched requests). */
export function useCatfish(id: string | undefined, fresh = false) {
  const [meter, setMeter] = useState<Meter | null>(null)
  useEffect(() => {
    if (!id) return
    let alive = true
    meterFor(id, fresh).then((m) => alive && setMeter(m))
    return () => {
      alive = false
    }
  }, [id, fresh])
  return meter
}
