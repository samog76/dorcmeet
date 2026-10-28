import { AnimatePresence, motion } from 'framer-motion'
import { Clock, MapPin, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Hangout, Profile } from '../lib/types'
import { HANGOUT_CATEGORIES, SPOTS } from '../lib/campus'
import { displayName } from '../lib/util'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Avatar } from '../components/Avatar'
import { Sheet } from '../components/Sheet'
import { Empty } from '../components/Empty'
import { Spinner } from '../components/Spinner'

interface Row extends Hangout { members: Profile[]; host: Profile | undefined }

function dayKey(iso: string) {
  const d = new Date(iso)
  const t = new Date()
  const tm = new Date()
  tm.setDate(t.getDate() + 1)
  if (d.toDateString() === t.toDateString()) return 'Today'
  if (d.toDateString() === tm.toDateString()) return 'Tomorrow'
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
}

export default function Hangouts() {
  const { session } = useAuth()
  const me = session?.user.id ?? ''
  const toast = useToast()
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [cat, setCat] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 2 * 3600 * 1000).toISOString()
    const { data: hs } = await supabase.from('hangouts').select('*').gte('starts_at', since).order('starts_at').limit(100)
    const list = (hs ?? []) as Hangout[]
    const ids = list.map((h) => h.id)
    const { data: mem } = ids.length ? await supabase.from('hangout_members').select('*').in('hangout_id', ids) : { data: [] }
    const members = (mem ?? []) as { hangout_id: string; user_id: string }[]
    const pids = [...new Set([...members.map((m) => m.user_id), ...list.map((h) => h.host_id)])]
    const { data: ps } = pids.length ? await supabase.from('profiles').select('*').in('id', pids) : { data: [] }
    const byId = new Map(((ps ?? []) as Profile[]).map((p) => [p.id, p]))
    setRows(
      list.map((h) => ({
        ...h,
        host: byId.get(h.host_id),
        members: members.filter((m) => m.hangout_id === h.id).map((m) => byId.get(m.user_id)).filter(Boolean) as Profile[],
      })),
    )
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const join = async (h: Row) => {
    const joined = h.members.some((m) => m.id === me)
    if (joined) await supabase.from('hangout_members').delete().eq('hangout_id', h.id).eq('user_id', me)
    else {
      if (h.members.length >= h.capacity) return toast('This hangout is full', 'error')
      const { error } = await supabase.from('hangout_members').insert({ hangout_id: h.id, user_id: me })
      if (error) return toast(error.message, 'error')
      toast('You’re in! See you there ✨', 'success')
    }
    load()
  }

  const remove = async (h: Row) => {
    if (!confirm('Cancel this hangout?')) return
    await supabase.from('hangouts').delete().eq('id', h.id)
    load()
  }

  const shown = rows.filter((r) => !cat || r.category === cat)
  const groups = shown.reduce<Record<string, Row[]>>((acc, r) => {
    ;(acc[dayKey(r.starts_at)] ||= []).push(r)
    return acc
  }, {})

  return (
    <div className="mx-auto max-w-3xl px-4 pt-4 lg:pt-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="h-display text-4xl">Hangouts</h1>
          <p className="text-sm text-mist">Group meetups in public spots. The easiest way to meet new people.</p>
        </div>
        <motion.button whileTap={{ scale: 0.92 }} className="btn-primary shrink-0 px-4" onClick={() => setCreating(true)}>
          <Plus size={18} /> <span className="hidden sm:inline">Host</span>
        </motion.button>
      </div>

      <div className="scrollbar-none -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1">
        {[{ id: null, label: 'All', emoji: '✦' }, ...HANGOUT_CATEGORIES].map((c) => (
          <button key={String(c.id)} onClick={() => setCat(c.id)} className={`chip relative shrink-0 ${cat === c.id ? 'text-ink' : ''}`}>
            {cat === c.id && <motion.span layoutId="cat-pill" className="absolute inset-0 rounded-full bg-gold" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
            <span className="relative">{c.emoji} {c.label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <Spinner />
      ) : shown.length === 0 ? (
        <Empty emoji="🪩" title="Nothing planned yet" body="Host a study jam at the library or a food run to the cafeteria — people love an easy yes." action={<button className="btn-primary" onClick={() => setCreating(true)}>Host a hangout</button>} />
      ) : (
        Object.entries(groups).map(([day, list]) => (
          <section key={day} className="mt-7">
            <p className="label">{day}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <AnimatePresence>
                {list.map((h, i) => {
                  const c = HANGOUT_CATEGORIES.find((x) => x.id === h.category)
                  const joined = h.members.some((m) => m.id === me)
                  const full = h.members.length >= h.capacity
                  return (
                    <motion.article
                      key={h.id}
                      layout
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ delay: i * 0.04 }}
                      whileHover={{ y: -3 }}
                      className={`card relative overflow-hidden p-5 ${joined ? 'border-gold/40' : ''}`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/[0.05] text-2xl">{c?.emoji}</span>
                        <div className="min-w-0 flex-1">
                          <h3 className="h-display text-2xl leading-tight">{h.title}</h3>
                          <p className="mt-1 flex items-center gap-1.5 text-sm text-mist"><MapPin size={14} /> {h.spot}</p>
                          <p className="flex items-center gap-1.5 text-sm text-mist"><Clock size={14} /> {new Date(h.starts_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</p>
                        </div>
                        {h.host_id === me && (
                          <button onClick={() => remove(h)} className="grid h-9 w-9 place-items-center rounded-full text-mist hover:bg-ember/10 hover:text-ember" aria-label="Cancel hangout">
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                      {h.description && <p className="mt-3 text-sm text-white/80">{h.description}</p>}
                      <div className="mt-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <div className="flex -space-x-2">
                            {h.members.slice(0, 5).map((m) => (
                              <Avatar key={m.id} profile={m} size={30} className="rounded-full ring-2 ring-surface" />
                            ))}
                          </div>
                          <span className="text-xs text-mist">{h.members.length}/{h.capacity}</span>
                        </div>
                        <motion.button whileTap={{ scale: 0.92 }} disabled={!joined && full} onClick={() => join(h)} className={joined ? 'btn-ghost px-4 py-2 text-sm' : 'btn-primary px-4 py-2 text-sm'}>
                          {joined ? 'Going ✓' : full ? 'Full' : 'Join'}
                        </motion.button>
                      </div>
                      <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/5">
                        <motion.div className="h-full bg-ember-grad" initial={{ width: 0 }} animate={{ width: `${(h.members.length / h.capacity) * 100}%` }} transition={{ duration: 0.6 }} />
                      </div>
                      <p className="mt-2 text-xs text-mist">Hosted by {displayName(h.host)}</p>
                    </motion.article>
                  )
                })}
              </AnimatePresence>
            </div>
          </section>
        ))
      )}

      <CreateHangout
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false)
          load()
        }}
      />
    </div>
  )
}

function CreateHangout({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const { session } = useAuth()
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<Hangout['category']>('study')
  const [spot, setSpot] = useState(SPOTS[0].name)
  const [custom, setCustom] = useState('')
  const [at, setAt] = useState(() => {
    const d = new Date(Date.now() + 3 * 3600 * 1000)
    d.setMinutes(0, 0, 0)
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  })
  const [capacity, setCapacity] = useState(6)
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return
    setBusy(true)
    const { data, error } = await supabase
      .from('hangouts')
      .insert({ host_id: session.user.id, title: title.trim(), category, spot: spot === '__custom' ? custom.trim() : spot, starts_at: new Date(at).toISOString(), capacity, description: description.trim() })
      .select('id')
      .single()
    if (!error && data) await supabase.from('hangout_members').insert({ hangout_id: data.id, user_id: session.user.id })
    setBusy(false)
    if (error) return toast(error.message, 'error')
    toast('Hangout posted 🎉', 'success')
    setTitle('')
    setDescription('')
    onCreated()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Host a hangout">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="ht">What’s the plan?</label>
          <input id="ht" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="GST 112 revision jam" minLength={3} maxLength={80} required />
        </div>
        <div>
          <span className="label">Type</span>
          <div className="flex flex-wrap gap-2">
            {HANGOUT_CATEGORIES.map((c) => (
              <button type="button" key={c.id} onClick={() => setCategory(c.id)} className={`chip ${category === c.id ? 'chip-on' : ''}`}>
                {c.emoji} {c.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="hs">Where</label>
          <select id="hs" className="input" value={spot} onChange={(e) => setSpot(e.target.value)}>
            {SPOTS.map((s) => (
              <option key={s.id} value={s.name} className="bg-night">{s.emoji} {s.name}</option>
            ))}
            <option value="__custom" className="bg-night">Somewhere else…</option>
          </select>
          {spot === '__custom' && <input className="input mt-2" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. BBS lecture theatre" required maxLength={60} />}
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div>
            <label className="label" htmlFor="ha">When</label>
            <input id="ha" type="datetime-local" className="input" value={at} onChange={(e) => setAt(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="hc">Spots</label>
            <input id="hc" type="number" min={2} max={50} className="input w-24" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="hd">Details (optional)</label>
          <textarea id="hd" className="input min-h-[80px] resize-none" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="Bring past questions. We’ll grab food after." />
        </div>
        <button className="btn-primary w-full py-4" disabled={busy}>{busy ? 'Posting…' : 'Post hangout'}</button>
      </form>
    </Sheet>
  )
}
