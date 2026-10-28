import { AnimatePresence, motion } from 'framer-motion'
import { Heart, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Intent, Profile } from '../lib/types'
import { INTENTS } from '../lib/campus'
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
      const { data, error } = await supabase.rpc('discover', { p_intent: intent, p_limit: 20 })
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
    [intent, toast],
  )

  useEffect(() => {
    load(true)
  }, [load])

  useEffect(() => {
    if (!loading && deck.length > 0 && deck.length < 3) load()
  }, [deck.length, loading, load])

  const swiped = async (p: Profile, dir: SwipeDir) => {
    setDeck((d) => d.filter((x) => x.id !== p.id))
    const { data, error } = await supabase.rpc('swipe', { target: p.id, act: dir })
    if (error) {
      toast(error.message, 'error')
      setDeck((d) => [p, ...d])
      return
    }
    if (dir === 'crush' && !data?.matched) toast('Crush saved. They’ll never know — unless it’s mutual 🤫', 'success')
    if (data?.matched) {
      ownMatches.current.add(data.match_id)
      setCelebrate({ peer: p, matchId: data.match_id, crush: !!data.crush })
      refresh()
    }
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

  const filters = INTENTS.filter((i) => i.id !== 'something_more' || profile?.intents.includes('something_more'))
  const visible = deck.slice(0, 3)

  return (
    <div className="mx-auto flex h-[calc(100dvh-var(--safe-top)-180px)] min-h-[520px] max-w-md flex-col px-4 pt-4 lg:h-[calc(100dvh-48px)] lg:pt-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="h-display text-4xl">Discover</h1>
          <p className="text-sm text-mist">Swipe, or use ← → ↑</p>
        </div>
      </div>

      <div className="scrollbar-none -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {[{ id: null, emoji: '✦', short: 'Everyone' }, ...filters].map((f) => (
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
              .map((p, i) => (
                <SwipeCard
                  key={p.id}
                  ref={i === 0 ? top : undefined}
                  profile={p}
                  shared={shared(p)}
                  active={i === 0}
                  depth={i}
                  onSwiped={(dir) => swiped(p, dir)}
                  onOpen={() => setViewing(p)}
                />
              ))
              .reverse()}
          </AnimatePresence>
        )}
      </div>

      {!resting && !loading && visible.length > 0 && (
        <div className="relative z-20 flex items-center justify-center gap-5 py-4">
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
