import { AnimatePresence, motion } from 'framer-motion'
import { Check, Clock, MapPin, Plus, Trash } from '@phosphor-icons/react'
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
import { PageHeader } from '../components/PageHeader'
import { Glyph } from '../components/Glyph'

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
    // hosts and members are mostly people you aren't matched with: fetch their public cards, not full profiles
    const { data: ps } = pids.length ? await supabase.rpc('profile_cards', { ids: pids }) : { data: [] }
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
      toast('You’re in! See you there.', 'success')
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
    <div className="page max-w-[720px]">
      <PageHeader
        title="Hangouts"
        sub="Group meetups in public spots. The easiest way to meet new people."
        action={
          <motion.button whileTap={{ scale: 0.92 }} className="btn-primary h-[38px] shrink-0 px-3.5" onClick={() => setCreating(true)} aria-label="Host a hangout">
            <Plus size={16} /> Host
          </motion.button>
        }
      />

      <div className="scrollbar-none -mx-4 mt-3.5 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {[{ id: null, label: 'All', emoji: '✦' }, ...HANGOUT_CATEGORIES].map((c) => (
          <button key={String(c.id)} onClick={() => setCat(c.id)} className={`relative h-8 shrink-0 rounded-2xl px-3 text-[13px] font-medium transition-colors duration-300 active:scale-95 ${cat === c.id ? 'text-cocoa' : 'bg-cream/[0.04] text-dusk-300 shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)]'}`}>
            {cat === c.id && <motion.span layoutId="cat-pill" className="absolute inset-0 rounded-2xl bg-ember-grad" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
            <span className="relative inline-flex items-center gap-1.5"><Glyph e={c.emoji} size={14} /> {c.label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <Spinner />
      ) : shown.length === 0 ? (
        <Empty emoji="🪩" title="Nothing planned yet" body="Host a study jam at the library or a food run to the cafeteria — people love an easy yes." action={<button className="btn-primary" onClick={() => setCreating(true)}>Host a hangout</button>} />
      ) : (
        Object.entries(groups).map(([day, list]) => (
          <section key={day}>
            <p className="mb-2.5 mt-6 text-[10px] uppercase tracking-[0.12em] text-dusk-500">{day}</p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-2.5">
              <AnimatePresence>
                {list.map((h, i) => {
                  const c = HANGOUT_CATEGORIES.find((x) => x.id === h.category)
                  const joined = h.members.some((m) => m.id === me)
                  const full = h.members.length >= h.capacity
                  return (
                    <motion.article
                      key={h.id}
                      layout
                      initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ delay: 0.1 + i * 0.06, duration: 0.5, ease: [0.2, 0.9, 0.2, 1] }}
                      className={`relative overflow-hidden rounded-card bg-surface p-4 transition-shadow duration-[400ms] ${joined ? 'shadow-[inset_0_0_0_1px_rgba(255,107,91,.6)]' : 'shadow-[inset_0_0_0_1px_rgba(255,236,220,.06)]'}`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-dusk-900 text-ember-300"><Glyph e={c?.emoji ?? '🎉'} size={20} /></span>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display text-2xl font-normal leading-[1.1]">{h.title}</h3>
                          <p className="mt-[3px] flex flex-wrap gap-x-2.5 text-[12.5px] text-dusk-500">
                            <span className="flex items-center gap-1"><MapPin size={13} /> {h.spot}</span>
                            <span className="flex items-center gap-1"><Clock size={13} /> {new Date(h.starts_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
                          </p>
                        </div>
                        {h.host_id === me && (
                          <button onClick={() => remove(h)} className="grid h-9 w-9 place-items-center rounded-full text-dusk-500 transition hover:bg-ember/10 hover:text-ember" aria-label="Cancel hangout">
                            <Trash size={16} />
                          </button>
                        )}
                      </div>
                      {h.description && <p className="mt-2.5 text-[13.5px] text-dusk-300">{h.description}</p>}
                      <div className="mt-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <div className="flex -space-x-[7px]">
                            {h.members.slice(0, 3).map((m) => (
                              <Avatar key={m.id} profile={m} size={24} className="rounded-full ring-2 ring-surface" />
                            ))}
                          </div>
                          <span className="ml-1.5 text-xs tabular-nums text-dusk-500">{h.members.length}/{h.capacity}</span>
                        </div>
                        <motion.button whileTap={{ scale: 0.92 }} disabled={!joined && full} onClick={() => join(h)} className={`h-8 px-3.5 text-sm ${joined ? 'btn-ghost' : 'btn-primary'}`}>
                          {joined ? <><Check size={14} /> Going</> : full ? 'Full' : 'Join'}
                        </motion.button>
                      </div>
                      <div className="mt-3 h-0.5 overflow-hidden rounded-sm bg-dusk-800">
                        <motion.div className="h-full bg-ember-grad shadow-[0_0_8px_#FF6B5B]" initial={{ width: 0 }} animate={{ width: `${(h.members.length / h.capacity) * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 14, delay: 0.2 + i * 0.06 }} />
                      </div>
                      <p className="mt-2 text-xs text-dusk-500">Hosted by {displayName(h.host)}</p>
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
    if (!at || isNaN(+new Date(at))) return toast('Pick when it starts', 'error')
    setBusy(true)
    const { data, error } = await supabase
      .from('hangouts')
      .insert({ host_id: session.user.id, title: title.trim(), category, spot: spot === '__custom' ? custom.trim() : spot, starts_at: new Date(at).toISOString(), capacity, description: description.trim() })
      .select('id')
      .single()
    if (!error && data) await supabase.from('hangout_members').insert({ hangout_id: data.id, user_id: session.user.id })
    setBusy(false)
    if (error) return toast(error.message, 'error')
    toast('Hangout posted.', 'success')
    setTitle('')
    setDescription('')
    onCreated()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Host a hangout">
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <div>
          <label className="label" htmlFor="ht">What’s the plan?</label>
          <input id="ht" className="input h-11" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="GST 112 revision jam" minLength={3} maxLength={80} required />
        </div>
        <div>
          <span className="label">Type</span>
          <div className="flex flex-wrap gap-1.5">
            {HANGOUT_CATEGORIES.map((c) => (
              <button type="button" key={c.id} onClick={() => setCategory(c.id)} className={`chip h-8 transition active:scale-95 ${category === c.id ? 'chip-on' : ''}`}>
                <Glyph e={c.emoji} size={14} /> {c.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="hs">Where</label>
          <select id="hs" className="input h-11" value={spot} onChange={(e) => setSpot(e.target.value)}>
            {SPOTS.map((s) => (
              <option key={s.id} value={s.name} className="bg-night">{s.name}</option>
            ))}
            <option value="__custom" className="bg-night">Somewhere else…</option>
          </select>
          {spot === '__custom' && <input className="input mt-2" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. BBS lecture theatre" required maxLength={60} />}
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div>
            <label className="label" htmlFor="ha">When</label>
            <input id="ha" type="datetime-local" className="input h-11" value={at} onChange={(e) => setAt(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="hc">Spots</label>
            <input id="hc" type="number" min={2} max={50} className="input h-11 w-24" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="hd">Details (optional)</label>
          <textarea id="hd" className="input min-h-[80px] resize-none" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="Bring past questions. We’ll grab food after." />
        </div>
        <button className="btn-primary mt-1 h-12 w-full text-[15px]" disabled={busy}>{busy ? 'Posting…' : 'Post hangout'}</button>
      </form>
    </Sheet>
  )
}
