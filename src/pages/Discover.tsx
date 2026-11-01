import { AnimatePresence, motion, useMotionValue } from 'framer-motion'
import { ArrowCounterClockwise, ArrowUUpLeft, CrownSimple, EnvelopeSimpleOpen, Heart, LockSimple, Question, SlidersHorizontal, StarFour, X } from '@phosphor-icons/react'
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
import { ProfileOverlay } from '../components/ProfileOverlay'
import { Empty } from '../components/Empty'
import { HowMatchingSheet, YesSentPill, type Sent } from '../components/YesSent'
import { firstYes } from '../lib/howMatching'
import { Spinner } from '../components/Spinner'
import { PageHeader } from '../components/PageHeader'
import { Glyph } from '../components/Glyph'

interface Filters { level: number | null; faculty: string | null; hall: string | null; interest: string | null }
const NO_FILTERS: Filters = { level: null, faculty: null, hall: null, interest: null }

export default function Discover() {
  const { profile } = useAuth()
  const { refresh, ownMatches, celebrate, celebration } = useInbox()
  const toast = useToast()
  const navigate = useNavigate()
  const [intent, setIntent] = useState<Intent | null>(null)
  const [deck, setDeck] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [viewing, setViewing] = useState<Profile | null>(null)
  const [sent, setSent] = useState<Sent | null>(null)
  const sentTimer = useRef<ReturnType<typeof setTimeout>>()
  const [how, setHow] = useState<{ name?: string; crush?: boolean } | null>(null)
  useEffect(() => () => clearTimeout(sentTimer.current), [])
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
  const pull = useMotionValue(0)
  const seen = useRef(new Set<string>())
  const fetching = useRef(false)
  const request = useRef(0)

  const resting = !!profile?.sabbath_mode && isSabbath() && !browseSabbath

  const load = useCallback(
    async (reset = false) => {
      // a top-up waits for the fetch in flight; a reset (new intent or filters) always wins
      if (fetching.current && !reset) return
      fetching.current = true
      const req = ++request.current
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
      if (req !== request.current) return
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
    if (dir !== 'pass' && !data?.matched) {
      const name = p.first_name || p.alias
      // first yes on this device: explain that the other person has to say yes too
      if (firstYes()) setHow({ name, crush: dir === 'crush' })
      else {
        setSent({ name, crush: dir === 'crush', key: Date.now() })
        clearTimeout(sentTimer.current)
        sentTimer.current = setTimeout(() => setSent(null), 2600)
      }
    }
    if (data?.matched) {
      ownMatches.current.add(data.match_id)
      celebrate({ peer: p, matchId: data.match_id, crush: !!data.crush })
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
      if (viewing || celebration || how || (e.target as HTMLElement).closest('input,textarea,select')) return
      if (e.key === 'ArrowLeft') top.current?.fling('pass')
      if (e.key === 'ArrowRight') top.current?.fling('like')
      if (e.key === 'ArrowUp') top.current?.fling('crush')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewing, celebration, how])

  const shared = useMemo(() => {
    const mine = new Set(profile?.interests ?? [])
    return (p: Profile) => p.interests.filter((i) => mine.has(i))
  }, [profile?.interests])

  const closeViewing = useCallback(() => setViewing(null), [])
  const intentChips = INTENTS.filter((i) => i.id !== 'something_more' || profile?.intents.includes('something_more'))
  const staying = deck.filter((p) => !leaving.includes(p.id))
  const visible = [...deck.filter((p) => leaving.includes(p.id)), ...staying.slice(0, 3)]

  return (
    <div className="mx-auto flex h-[calc(100dvh-var(--safe-top)-180px)] min-h-[520px] max-w-[460px] flex-col px-4 pt-3.5 lg:h-[calc(100dvh-24px)] lg:pt-12">
      <PageHeader
        title="Discover"
        sub={<><span className="lg:hidden">Swipe right to connect, up for a secret crush</span><span className="hidden lg:inline">Swipe, or use ← → ↑</span></>}
        action={
          <>
            {likesCount > 0 && (
              <Link to="/app/likes" className="tag-outline text-[11px] transition hover:bg-gold/10" aria-label={`${likesCount} people like you`}><EnvelopeSimpleOpen size={13} /> {likesCount}</Link>
            )}
            <button onClick={() => setHow({})} className="btn-icon" aria-label="How matching works">
              <Question size={17} />
            </button>
            <button onClick={() => setFilterOpen(true)} className="btn-icon relative" aria-label="Filters">
              <SlidersHorizontal size={17} />
              {activeFilters > 0 && <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-gold text-[11px] font-bold text-cocoa">{activeFilters}</span>}
            </button>
          </>
        }
      />

      <div className="scrollbar-none -mx-4 mt-3 flex shrink-0 gap-1.5 overflow-x-auto px-4 pb-1">
        {[{ id: null, emoji: '✦', short: 'Everyone' }, ...intentChips].map((f) => (
          <button key={String(f.id)} onClick={() => setIntent(f.id as Intent | null)} className={`relative h-8 shrink-0 rounded-2xl px-[13px] text-[13px] font-medium transition-colors duration-300 active:scale-95 ${intent === f.id ? 'text-cocoa' : 'bg-cream/[0.04] text-dusk-200 shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)]'}`}>
            {intent === f.id && <motion.span layoutId="intent-pill" className="absolute inset-0 rounded-2xl bg-ember-grad" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
            <span className="relative inline-flex items-center gap-1.5"><Glyph e={f.emoji} size={14} /> {f.short}</span>
          </button>
        ))}
      </div>

      <div className="relative mt-3.5 min-h-0 flex-1">
        <YesSentPill sent={sent} />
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
                <Link className="btn-primary" to="/app/plus"><CrownSimple size={16} /> Get Plus</Link>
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
                <button className="btn-ghost" onClick={() => load(true)}><ArrowCounterClockwise size={16} /> Refresh</button>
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
                    pull={pull}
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
        <div className="relative z-20 flex shrink-0 items-center justify-center gap-3.5 pb-3 pt-4">
          <ActionButton label={plus ? 'Undo' : 'Undo (Plus)'} onClick={undo} className={`h-[42px] w-[42px] bg-surface shadow-[inset_0_0_0_1px_#433632] hover:text-dusk-300 ${plus && lastPass ? 'text-gold' : 'text-dusk-600'}`}>
            <ArrowUUpLeft size={17} />
          </ActionButton>
          <ActionButton label="Not now" onClick={() => top.current?.fling('pass')} className="h-[60px] w-[60px] bg-surface text-dusk-300 shadow-[inset_0_0_0_1px_#5C4D46]">
            <X size={24} />
          </ActionButton>
          <ActionButton label="Secret crush" onClick={() => top.current?.fling('crush')} className="h-12 w-12 bg-surface text-ember-300 shadow-[inset_0_0_0_1px_#A8402F]">
            <StarFour size={19} weight="fill" />
          </ActionButton>
          <ActionButton label="Connect" onClick={() => top.current?.fling('like')} className="h-[60px] w-[60px] bg-ember-grad text-cocoa shadow-[0_12px_34px_-8px_rgba(255,107,91,.75)]">
            <Heart size={24} weight="fill" />
          </ActionButton>
        </div>
      )}

      <HowMatchingSheet open={!!how} onClose={() => setHow(null)} name={how?.name} crush={how?.crush} />

      <ProfileOverlay
        profile={viewing}
        shared={viewing ? shared(viewing) : []}
        onClose={closeViewing}
        onPass={() => { setViewing(null); setTimeout(() => top.current?.fling('pass'), 300) }}
        onCrush={() => { setViewing(null); setTimeout(() => top.current?.fling('crush'), 300) }}
        onLike={() => { setViewing(null); setTimeout(() => top.current?.fling('like'), 300) }}
      />

      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filters">
        {!plus && (
          <Link to="/app/plus" className="mb-3.5 flex items-start gap-2.5 rounded-[14px] bg-ember/10 p-3 text-[13px] shadow-[inset_0_0_0_1px_#A8402F]">
            <LockSimple size={18} className="shrink-0 text-ember" />
            <span><span className="font-medium text-ember-200">Filters are a Plus feature.</span> Narrow Discover by level, school, hall and interests.</span>
          </Link>
        )}
        <fieldset disabled={!plus} className={`flex flex-col gap-3 ${plus ? '' : 'opacity-45'}`}>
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
    </div>
  )
}

function ActionButton({ children, label, onClick, className }: { children: React.ReactNode; label: string; onClick: () => void; className: string }) {
  return (
    <motion.button
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.88 }}
      transition={{ type: 'spring', stiffness: 400, damping: 15 }}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid place-items-center rounded-full ${className}`}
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
