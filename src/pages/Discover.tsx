import { AnimatePresence, motion } from 'framer-motion'
import { Crown, Heart, Lock, RotateCcw, SlidersHorizontal, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Intent, Profile } from '../lib/types'
import { ALL_HALLS, INTENTS, INTERESTS, LEVELS, SCHOOLS } from '../lib/campus'
import { FREE_CRUSHES, FREE_DAILY_SWIPES, PLUS_CRUSHES, isPlus } from '../lib/plus'
import { isSabbath } from '../lib/sabbath'
import { useAuth } from '../context/AuthContext'
import { useInbox } from '../context/InboxContext'
import { useToast } from '../context/ToastContext'
import { SwipeCard, type SwipeCardHandle, type SwipeDir } from '../components/SwipeCard'
import { Sheet } from '../components/Sheet'
import { ProfileDetails } from '../components/ProfileDetails'
import { MatchCelebration } from '../components/MatchCelebration'
import { Empty } from '../components/Empty'
import { Spinner } from '../components/Spinner'
import { PageHeader } from '../components/PageHeader'

interface Filters { level: number | null; faculty: string | null; hall: string | null; interest: string | null }
const NO_FILTERS: Filters = { level: null, faculty: null, hall: null, interest: null }

export default function Discover() {
  const { profile } = useAuth()
  const { refresh, ownMatches } = useInbox()
  const toast = useToast()
  const navigate = useNavigate()
  const [intent, setIntent] = useState<Intent | null>(null)
  const [deck, setDeck] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [viewing, setViewing] = useState<Profile | null>(null)
  const [celebrate, setCelebrate] = useState<{ peer: Profile; matchId: string; crush: boolean } | null>(null)
  const [browseSabbath, setBrowseSabbath] = useState(false)
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [filterOpen, setFilterOpen] = useState(false)
  const [limitHit, setLimitHit] = useState(false)
  const [likesCount, setLikesCount] = useState(0)
  const [lastPass, setLastPass] = useState<Profile | null>(null)
  // ids mid-fling: still rendered while they fly off, but no longer counted in the stack
  const [leaving, setLeaving] = useState<string[]>([])
  const plus = isPlus(profile)
  const activeFilters = plus ? Object.values(filters).filter((v) => v !== null).length : 0
  const top = useRef<SwipeCardHandle>(null)
  const seen = useRef(new Set<string>())
  const fetching = useRef(false)

  const resting = !!profile?.sabbath_mode && isSabbath() && !browseSabbath

  const load = useCallback(
    async (reset = false) => {
      if (fetching.current) return
      fetching.current = true
      if (reset) {
        seen.current.clear()
        setLoading(true)
      }
      const f = plus ? filters : NO_FILTERS
      const { data, error } = await supabase.rpc('discover_v2', {
        p_intent: intent,
        p_limit: 20,
        p_level: f.level,
        p_faculty: f.faculty,
        p_hall: f.hall,
        p_interest: f.interest,
      })
      fetching.current = false
      if (error) {
        toast(error.message, 'error')
        setLoading(false)
        return
      }
      const fresh = ((data ?? []) as Profile[]).filter((p) => !seen.current.has(p.id))
      fresh.forEach((p) => seen.current.add(p.id))
      setDeck((d) => (reset ? fresh : [...d, ...fresh]))
      setLoading(false)
    },
    [intent, toast, plus, filters],
  )

  useEffect(() => {
    load(true)
  }, [load])

  useEffect(() => {
    supabase.rpc('likes_received_count').then(({ data }) => setLikesCount(typeof data === 'number' ? data : 0))
    supabase.rpc('swipes_left_today').then(({ data }) => setLimitHit(data === 0))
  }, [])

  useEffect(() => {
    if (!loading && deck.length > 0 && deck.length < 3) load()
  }, [deck.length, loading, load])

  const swiped = async (p: Profile, dir: SwipeDir) => {
    setDeck((d) => d.filter((x) => x.id !== p.id))
    setLeaving((l) => l.filter((id) => id !== p.id))
    const { data, error } = await supabase.rpc('swipe', { target: p.id, act: dir })
    if (error) {
      setDeck((d) => [p, ...d])
      if (error.message.includes('daily_limit')) setLimitHit(true)
      else if (error.message.includes('crush_limit'))
        toast(plus ? `You’re holding ${PLUS_CRUSHES} secret crushes — the most at once.` : `You’ve used your ${FREE_CRUSHES} secret crushes. Plus gives you ${PLUS_CRUSHES}.`, 'error', plus ? undefined : () => navigate('/app/plus'))
      else toast(error.message, 'error')
      return
    }
    setLastPass(dir === 'pass' ? p : null)
    if (dir === 'crush' && !data?.matched) toast('Crush saved. They’ll never know — unless it’s mutual 🤫', 'success')
    if (data?.matched) {
      ownMatches.current.add(data.match_id)
      setCelebrate({ peer: p, matchId: data.match_id, crush: !!data.crush })
      refresh()
    }
  }

  const undo = async () => {
    if (!plus) return navigate('/app/plus')
    if (!lastPass || !profile) return
    const p = lastPass
    setLastPass(null)
    const { error } = await supabase.from('swipes').delete().eq('swiper', profile.id).eq('swiped', p.id).eq('action', 'pass')
    if (error) return toast('Couldn’t undo that one.', 'error')
    seen.current.add(p.id)
    setDeck((d) => [p, ...d.filter((x) => x.id !== p.id)])
  }

  // keyboard: ← pass, → connect, ↑ crush
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (viewing || celebrate || (e.target as HTMLElement).closest('input,textarea,select')) return
      if (e.key === 'ArrowLeft') top.current?.fling('pass')
      if (e.key === 'ArrowRight') top.current?.fling('like')
      if (e.key === 'ArrowUp') top.current?.fling('crush')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewing, celebrate])

  const shared = useMemo(() => {
    const mine = new Set(profile?.interests ?? [])
    return (p: Profile) => p.interests.filter((i) => mine.has(i))
  }, [profile?.interests])

  const intentChips = INTENTS.filter((i) => i.id !== 'something_more' || profile?.intents.includes('something_more'))
  const staying = deck.filter((p) => !leaving.includes(p.id))
  const visible = [...deck.filter((p) => leaving.includes(p.id)), ...staying.slice(0, 3)]

  return (
    <div className="mx-auto flex h-[calc(100dvh-var(--safe-top)-180px)] min-h-[520px] max-w-md flex-col px-4 pt-5 sm:px-6 lg:h-[calc(100dvh-24px)] lg:pt-12">
      <PageHeader
        title="Discover"
        sub={<><span className="lg:hidden">Swipe right to connect, up for a secret crush</span><span className="hidden lg:inline">Swipe, or use ← → ↑</span></>}
        action={
          <>
            {likesCount > 0 && (
              <Link to="/app/likes" className="chip border-ember/40 bg-ember/10 py-1.5 text-ember">💌 {likesCount}</Link>
            )}
            <button onClick={() => setFilterOpen(true)} className="relative grid h-11 w-11 place-items-center rounded-full border border-line bg-white/[0.04] transition hover:bg-white/[0.08] active:scale-95" aria-label="Filters">
              <SlidersHorizontal size={18} />
              {activeFilters > 0 && <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-gold text-[11px] font-bold text-ink">{activeFilters}</span>}
            </button>
          </>
        }
      />

      <div className="scrollbar-none -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {[{ id: null, emoji: '✦', short: 'Everyone' }, ...intentChips].map((f) => (
          <button key={String(f.id)} onClick={() => setIntent(f.id as Intent | null)} className={`chip relative shrink-0 ${intent === f.id ? 'text-ink' : ''}`}>
            {intent === f.id && <motion.span layoutId="intent-pill" className="absolute inset-0 rounded-full bg-gold" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
            <span className="relative">{f.emoji} {f.short}</span>
          </button>
        ))}
      </div>

      <div className="relative mt-4 flex-1">
        {resting ? (
          <Empty
            emoji="🕯️"
            title="Happy Sabbath"
            body="Discover is resting until sunset on Saturday. Your chats still work — and so does rest."
            action={<button className="btn-ghost" onClick={() => setBrowseSabbath(true)}>Browse anyway</button>}
          />
        ) : limitHit && !plus ? (
          <Empty
            emoji="⏳"
            title="That’s today’s 30"
            body={`Free accounts meet ${FREE_DAILY_SWIPES} people a day — fresh faces at midnight. Plus removes the limit.`}
            action={
              <div className="flex gap-2">
                <Link className="btn-ghost" to="/app/hangouts">Hangouts</Link>
                <Link className="btn-primary" to="/app/plus"><Crown size={16} /> Get Plus</Link>
              </div>
            }
          />
        ) : loading ? (
          <Spinner label="Finding Babcockians…" />
        ) : visible.length === 0 ? (
          <Empty
            emoji="🌙"
            title="That’s everyone for now"
            body={intent ? 'Try another filter, or check back later — new people join every day.' : 'New people join every day. Meanwhile, host a hangout and meet people the classic way.'}
            action={
              <div className="flex gap-2">
                <button className="btn-ghost" onClick={() => load(true)}><RotateCcw size={16} /> Refresh</button>
                <button className="btn-primary" onClick={() => navigate('/app/hangouts')}>Hangouts</button>
              </div>
            }
          />
        ) : (
          <AnimatePresence>
            {visible
              .map((p) => {
                const depth = Math.max(0, staying.indexOf(p))
                return (
                  <SwipeCard
                    key={p.id}
                    ref={staying[0] === p ? top : undefined}
                    profile={p}
                    shared={shared(p)}
                    active={staying[0] === p}
                    depth={depth}
                    onFling={() => setLeaving((l) => [...l, p.id])}
                    onSwiped={(dir) => swiped(p, dir)}
                    onOpen={() => setViewing(p)}
                  />
                )
              })
              .reverse()}
          </AnimatePresence>
        )}
      </div>

      {!resting && !loading && !(limitHit && !plus) && visible.length > 0 && (
        <div className="relative z-20 flex items-center justify-center gap-4 py-4">
          <ActionButton label={plus ? 'Undo' : 'Undo (Plus)'} onClick={undo} className={`h-11 w-11 ${plus && lastPass ? 'text-gold' : 'text-mist/50'}`}>
            <Undo2 size={18} />
          </ActionButton>
          <ActionButton label="Not now" onClick={() => top.current?.fling('pass')} className="h-16 w-16 text-mist">
            <X size={28} />
          </ActionButton>
          <ActionButton label="Secret crush" onClick={() => top.current?.fling('crush')} className="h-12 w-12 text-xl">
            🤫
          </ActionButton>
          <ActionButton label="Connect" onClick={() => top.current?.fling('like')} className="h-16 w-16 bg-ember-grad text-ink shadow-glow">
            <Heart size={28} fill="currentColor" />
          </ActionButton>
        </div>
      )}

      <Sheet open={!!viewing} onClose={() => setViewing(null)} wide>
        {viewing && (
          <div className="space-y-5">
            {viewing.photos.length > 0 && (
              <div className="scrollbar-none -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5">
                {viewing.photos.map((src) => (
                  <img key={src} src={src} alt="" className={`aspect-[3/4] w-[70%] shrink-0 snap-center rounded-3xl object-cover sm:w-[45%] ${viewing.blur_photos ? 'blur-2xl' : ''}`} />
                ))}
              </div>
            )}
            <ProfileDetails profile={viewing} shared={shared(viewing)} />
            <div className="grid grid-cols-3 gap-2 pt-2">
              <button className="btn-ghost" onClick={() => { setViewing(null); setTimeout(() => top.current?.fling('pass'), 250) }}>Not now</button>
              <button className="btn-ghost" onClick={() => { setViewing(null); setTimeout(() => top.current?.fling('crush'), 250) }}>🤫 Crush</button>
              <button className="btn-primary" onClick={() => { setViewing(null); setTimeout(() => top.current?.fling('like'), 250) }}>Connect</button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filters">
        {!plus && (
          <Link to="/app/plus" className="mb-4 flex items-center gap-3 rounded-2xl border border-gold/30 bg-gold/10 p-4 text-sm">
            <Lock size={18} className="shrink-0 text-gold" />
            <span><span className="font-semibold text-gold">Filters are a Plus feature.</span> Narrow Discover by level, school, hall and interests.</span>
          </Link>
        )}
        <fieldset disabled={!plus} className={`space-y-4 ${plus ? '' : 'opacity-50'}`}>
          <FilterSelect label="Level" value={filters.level?.toString() ?? ''} options={LEVELS.map((l) => [String(l), `${l}L`])} onChange={(v) => setFilters({ ...filters, level: v ? Number(v) : null })} />
          <FilterSelect label="School" value={filters.faculty ?? ''} options={SCHOOLS.map((x) => [x, x])} onChange={(v) => setFilters({ ...filters, faculty: v || null })} />
          <FilterSelect label="Hall" value={filters.hall ?? ''} options={ALL_HALLS.map((x) => [x, x])} onChange={(v) => setFilters({ ...filters, hall: v || null })} />
          <FilterSelect label="Into" value={filters.interest ?? ''} options={INTERESTS.map((x) => [x, x])} onChange={(v) => setFilters({ ...filters, interest: v || null })} />
        </fieldset>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <button className="btn-ghost" disabled={!plus || activeFilters === 0} onClick={() => setFilters(NO_FILTERS)}>Clear</button>
          <button className="btn-primary" onClick={() => setFilterOpen(false)}>Done</button>
        </div>
      </Sheet>

      <MatchCelebration
        me={profile}
        peer={celebrate?.peer ?? null}
        crush={!!celebrate?.crush}
        onClose={() => setCelebrate(null)}
        onChat={() => {
          const id = celebrate?.matchId
          setCelebrate(null)
          if (id) navigate(`/app/chat/${id}`)
        }}
      />
    </div>
  )
}

function ActionButton({ children, label, onClick, className }: { children: React.ReactNode; label: string; onClick: () => void; className: string }) {
  return (
    <motion.button
      whileHover={{ scale: 1.08, y: -2 }}
      whileTap={{ scale: 0.88 }}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid place-items-center rounded-full border border-line bg-surface/90 backdrop-blur ${className}`}
    >
      {children}
    </motion.button>
  )
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: string[][]; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="" className="bg-night">Any</option>
        {options.map(([v, l]) => (
          <option key={v} value={v} className="bg-night">{l}</option>
        ))}
      </select>
    </label>
  )
}
