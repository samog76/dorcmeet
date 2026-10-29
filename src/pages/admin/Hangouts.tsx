import { AnimatePresence, motion } from 'framer-motion'
import { Clock, MapPin, Trash } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Hangout, Profile } from '../../lib/types'
import { HANGOUT_CATEGORIES } from '../../lib/campus'
import { useToast } from '../../context/ToastContext'
import { Spinner } from '../../components/Spinner'
import { Empty } from '../../components/Empty'

interface Row extends Hangout { host?: Profile; members: number }

export default function AdminHangouts() {
  const toast = useToast()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [past, setPast] = useState(false)

  const load = useCallback(async () => {
    const now = new Date().toISOString()
    const q = supabase.from('hangouts').select('*').order('starts_at', { ascending: !past }).limit(100)
    const { data } = await (past ? q.lt('starts_at', now) : q.gte('starts_at', now))
    const list = (data ?? []) as Hangout[]
    const hostIds = [...new Set(list.map((h) => h.host_id))]
    const [{ data: hosts }, { data: mem }] = await Promise.all([
      hostIds.length ? supabase.from('profiles').select('*').in('id', hostIds) : Promise.resolve({ data: [] }),
      list.length ? supabase.from('hangout_members').select('hangout_id').in('hangout_id', list.map((h) => h.id)) : Promise.resolve({ data: [] }),
    ])
    const byId = new Map(((hosts ?? []) as Profile[]).map((p) => [p.id, p]))
    setRows(list.map((h) => ({ ...h, host: byId.get(h.host_id), members: ((mem ?? []) as { hangout_id: string }[]).filter((m) => m.hangout_id === h.id).length })))
  }, [past])

  useEffect(() => {
    setRows(null)
    load()
  }, [load])

  const remove = async (h: Row) => {
    if (!confirm(`Remove “${h.title}”? Everyone who joined will lose it.`)) return
    const { error } = await supabase.from('hangouts').delete().eq('id', h.id)
    if (error) return toast(error.message, 'error')
    await supabase.rpc('admin_log_hangout_removal', { hangout_title: h.title, host: h.host_id })
    toast('Hangout removed', 'success')
    setRows((r) => r?.filter((x) => x.id !== h.id) ?? null)
  }

  return (
    <div>
      <h1 className="h-display text-4xl sm:text-5xl">Hangouts</h1>
      <p className="text-sm text-mist">Take down anything inappropriate or unsafe.</p>
      <div className="glass mt-6 inline-flex rounded-2xl p-1">
        {[false, true].map((v) => (
          <button key={String(v)} onClick={() => setPast(v)} className="relative rounded-xl px-4 py-2 text-sm font-semibold">
            {past === v && <motion.span layoutId="hang-tab" className="absolute inset-0 rounded-xl bg-cream/10" />}
            <span className={`relative ${past === v ? 'text-cream' : 'text-mist'}`}>{v ? 'Past' : 'Upcoming'}</span>
          </button>
        ))}
      </div>
      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty emoji="🪩" title="No hangouts" body={past ? 'Nothing in the past yet.' : 'Nothing planned right now.'} />
      ) : (
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <AnimatePresence>
            {rows.map((h) => (
              <motion.div key={h.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} className="card flex gap-4 p-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-cream/[0.05] text-2xl">{HANGOUT_CATEGORIES.find((c) => c.id === h.category)?.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{h.title}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm text-mist"><MapPin size={13} /> {h.spot}</p>
                  <p className="flex items-center gap-1.5 text-sm text-mist"><Clock size={13} /> {new Date(h.starts_at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>
                  {h.description && <p className="mt-2 text-sm text-cream/80">{h.description}</p>}
                  <p className="mt-2 text-xs text-mist">Host: {h.host?.first_name || 'Unknown'} · {h.members}/{h.capacity} going</p>
                </div>
                <button onClick={() => remove(h)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-mist hover:bg-ember/10 hover:text-ember" aria-label={`Remove ${h.title}`}>
                  <Trash size={18} />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
