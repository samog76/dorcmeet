import { supabase } from './supabase'

/** How genuine a profile looks (worked out on the server: photos, profile details, reports, warnings). */
export interface Meter {
  id: string
  score: number
  level: 'low' | 'medium' | 'high'
  /** '+…' counts in their favour, '-…' against them */
  reasons: string[]
  /** warnings from the dorcmeet team (missing before migration 0022, so treat as 0) */
  warnings?: number
}

const cache = new Map<string, Promise<Meter | null>>()
let queue: { id: string; resolve: (m: Meter | null) => void }[] = []
let timer: ReturnType<typeof setTimeout> | null = null

// every card asking at once becomes one request
function flush() {
  const batch = queue
  queue = []
  timer = null
  supabase.rpc('catfish_meter', { ids: batch.map((b) => b.id) }).then(({ data }) => {
    const byId = new Map(((data ?? []) as Meter[]).map((m) => [m.id, m]))
    for (const b of batch) b.resolve(byId.get(b.id) ?? null)
  })
}

export function meterFor(id: string, fresh = false) {
  if (!fresh && cache.has(id)) return cache.get(id)!
  const p = new Promise<Meter | null>((resolve) => {
    queue.push({ id, resolve })
    timer ??= setTimeout(flush, 30)
  })
  cache.set(id, p)
  return p
}

export const LEVEL = {
  low: { label: 'Low catfish risk', short: 'Low', tone: 'text-mint', bar: 'bg-mint', ring: 'shadow-[inset_0_0_0_1px_rgba(79,227,193,.45)]', bg: 'bg-mint/10' },
  medium: { label: 'Some details missing', short: 'Medium', tone: 'text-gold', bar: 'bg-gold', ring: 'shadow-[inset_0_0_0_1px_rgba(255,181,71,.45)]', bg: 'bg-gold/10' },
  high: { label: 'High catfish risk', short: 'High', tone: 'text-ember', bar: 'bg-ember', ring: 'shadow-[inset_0_0_0_1px_rgba(255,107,91,.5)]', bg: 'bg-ember/10' },
} as const
