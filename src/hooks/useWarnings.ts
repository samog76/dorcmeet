import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export interface Warning { id: string; reason: string; message: string; created_at: string }

/** The oldest warning from the dorcmeet team this student hasn't acknowledged yet. */
export function useWarnings(userId: string | undefined) {
  const [pending, setPending] = useState<Warning[]>([])

  const load = useCallback(() => {
    if (!userId) return
    supabase.from('warnings').select('id, reason, message, created_at').eq('user_id', userId).is('seen_at', null).order('created_at')
      .then(({ data }) => setPending((data ?? []) as Warning[]))
  }, [userId])

  useEffect(() => {
    load()
    const onVisible = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  const ack = async (id: string) => {
    setPending((p) => p.filter((w) => w.id !== id))
    await supabase.rpc('ack_warning', { p_id: id })
  }

  return { current: pending[0] ?? null, ack }
}
