import { AnimatePresence, motion } from 'framer-motion'
import { Box, Crosshair, Info, LocateFixed, MapPin, MessageCircle, Navigation, Sparkles, Square } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { KIND_STYLE, placeById, placeFor, placeLabel, type Place } from '../lib/places'
import { friendSpots, onSharingChange, setSharingSpot, sharingSpot, type FriendSpot } from '../lib/presence'
import { HANGOUT_CATEGORIES } from '../lib/campus'
import { ago, displayName } from '../lib/util'
import type { MatchWithPeer } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useInbox } from '../context/InboxContext'
import { useDiscreet } from '../context/DiscreetContext'
import { useToast } from '../context/ToastContext'
import { useGeo } from '../hooks/useGeo'
import { CampusMap3D, type CampusMapHandle, type MapMarker } from '../components/CampusMap3D'
import { Avatar } from '../components/Avatar'
import { Sheet } from '../components/Sheet'
import { Switch } from '../components/Switch'
import { spring } from '../lib/motion'

interface Friend { match: MatchWithPeer; spot: FriendSpot }
interface Hangout { id: string; title: string; category: string; spot: string; starts_at: string }

const POLL_MS = 45_000

export default function CampusMap() {
  const { session } = useAuth()
  const me = session?.user.id ?? ''
  const { matches } = useInbox()
  const { discreet } = useDiscreet()
  const toast = useToast()
  const navigate = useNavigate()
  const map = useRef<CampusMapHandle>(null)

  const [spots, setSpots] = useState<FriendSpot[]>([])
  const [hangouts, setHangouts] = useState<Hangout[]>([])
  const [sharing, setSharing] = useState(sharingSpot)
  const [three, setThree] = useState(true)
  const [locating, setLocating] = useState(false)
  const [place, setPlace] = useState<Place | null>(null)
  const [aboutOpen, setAboutOpen] = useState(false)
  const { fix, error: geoError } = useGeo(locating || sharing)
  const flewToMe = useRef(false)
  const bottomPanel = useRef<HTMLDivElement>(null)
  const [inset, setInset] = useState(0)

  // keep the map credits just above whatever the bottom panel currently covers
  useEffect(() => {
    const el = bottomPanel.current
    if (!el) return
    const ro = new ResizeObserver(() => setInset(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => onSharingChange(() => setSharing(sharingSpot())), [])

  // connections' spots, refreshed while the map is open
  useEffect(() => {
    if (!me) return
    let alive = true
    const load = () => friendSpots(me).then((s) => alive && setSpots(s))
    load()
    const t = setInterval(load, POLL_MS)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [me])

  useEffect(() => {
    const from = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    supabase
      .from('hangouts')
      .select('id, title, category, spot, starts_at')
      .gte('starts_at', from)
      .lte('starts_at', to)
      .order('starts_at')
      .then(({ data }) => setHangouts((data ?? []) as Hangout[]))
  }, [])

  // fly to the user the first time "locate me" gets a fix
  useEffect(() => {
    if (!locating || !fix || flewToMe.current) return
    flewToMe.current = true
    map.current?.flyTo(fix, 17.8)
  }, [locating, fix])
  useEffect(() => {
    if (geoError && locating) {
      toast(geoError, 'error')
      setLocating(false)
    }
  }, [geoError, locating, toast])

  const friends = useMemo<Friend[]>(() => {
    const byId = new Map(matches.map((m) => [m.peer.id, m]))
    return spots
      .map((spot) => ({ match: byId.get(spot.userId)!, spot }))
      .filter((f) => f.match)
      .sort((a, b) => +new Date(b.spot.at) - +new Date(a.spot.at))
  }, [spots, matches])

  const byPlace = useMemo(() => {
    const m = new Map<string, Friend[]>()
    for (const f of friends) if (placeById.has(f.spot.placeId)) m.set(f.spot.placeId, [...(m.get(f.spot.placeId) ?? []), f])
    return m
  }, [friends])

  const hangoutsBySpot = useMemo(() => {
    const m = new Map<string, Hangout[]>()
    for (const h of hangouts) m.set(h.spot, [...(m.get(h.spot) ?? []), h])
    return m
  }, [hangouts])

  const name = (p: MatchWithPeer['peer']) => (discreet ? p.alias || displayName(p) : displayName(p))

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = []
    for (const [placeId, group] of byPlace) {
      const p = placeById.get(placeId)!
      list.push({
        id: `friends:${placeId}`,
        lat: p.lat,
        lng: p.lng,
        anchor: 'bottom',
        node: <FriendPin place={p} group={group} discreet={discreet} onClick={() => openPlace(p)} />,
      })
    }
    for (const [spotId, hs] of hangoutsBySpot) {
      const p = placeById.get(spotId)
      if (!p || byPlace.has(spotId)) continue
      list.push({
        id: `hangout:${spotId}`,
        lat: p.lat,
        lng: p.lng,
        anchor: 'bottom',
        node: (
          <button onClick={() => openPlace(p)} className="flex items-center gap-1 rounded-full border border-gold/40 bg-night/90 px-2 py-0.5 text-[11px] font-semibold text-gold shadow-card backdrop-blur">
            {p.emoji} {p.short} · 🎉 {hs.length}
          </button>
        ),
      })
    }
    if (fix && (locating || sharing)) {
      list.push({ id: 'me', lat: fix.lat, lng: fix.lng, smooth: true, node: <MeDot /> })
    }
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byPlace, hangoutsBySpot, fix, locating, sharing, discreet])

  const hot = useMemo(() => [...byPlace.keys(), ...(place ? [place.id] : [])], [byPlace, place])
  const labelled = useMemo(() => [...byPlace.keys(), ...[...hangoutsBySpot.keys()].filter((k) => !byPlace.has(k))], [byPlace, hangoutsBySpot])

  function openPlace(p: Place) {
    setPlace(p)
    map.current?.flyTo(p, 17.6)
  }

  const toggleShare = async (on: boolean) => {
    await setSharingSpot(on)
    toast(on ? 'Your connections can now see which campus spot you’re at' : 'Stopped sharing your spot', on ? 'success' : undefined)
  }

  const onCampus = friends.filter((f) => f.spot.placeId !== 'off')

  return (
    <div className="relative h-full overflow-hidden bg-ink">
      <CampusMap3D
        ref={map}
        className="absolute inset-0"
        intro
        markers={markers}
        hot={hot}
        hideLabelsFor={labelled}
        insetBottom={inset}
        onPlaceClick={(id) => {
          const p = placeById.get(id)
          if (p) openPlace(p)
        }}
      />

      {/* top: title + controls */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 bg-gradient-to-b from-ink/90 via-ink/40 to-transparent px-4 pb-10 pt-4 lg:px-8 lg:pt-8">
        <div className="pointer-events-auto">
          <h1 className="h-display text-[2.5rem] leading-[1.05] lg:text-5xl">Campus</h1>
          <p className="mt-1 text-sm text-mist">
            {onCampus.length ? `${onCampus.length} ${onCampus.length === 1 ? 'connection' : 'connections'} on campus` : 'Babcock in 3D'}
          </p>
        </div>
        <div className="pointer-events-auto flex flex-col gap-2">
          <MapButton label={three ? 'Flat view' : '3D view'} onClick={() => { setThree(!three); map.current?.set3D(!three) }}>
            {three ? <Square size={18} /> : <Box size={18} />}
          </MapButton>
          <MapButton label="Show me" active={locating} onClick={() => { flewToMe.current = false; setLocating(true); if (fix) map.current?.flyTo(fix, 17.8) }}>
            <LocateFixed size={18} />
          </MapButton>
          <MapButton label="Whole campus" onClick={() => { setThree(true); map.current?.overview() }}>
            <Navigation size={18} />
          </MapButton>
        </div>
      </div>

      {/* bottom: share toggle + connections on the map */}
      <div ref={bottomPanel} className="pointer-events-none absolute inset-x-0 bottom-0 z-10 pb-[calc(var(--safe-bottom)+100px)] lg:pb-6 [&>*]:pointer-events-auto">
        <div className="mx-auto max-w-2xl px-4">
          {friends.length > 0 && (
            <div className="scrollbar-none -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
              {friends.map((f, i) => {
                const p = placeById.get(f.spot.placeId)
                return (
                  <motion.button
                    key={f.match.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...spring.soft, delay: Math.min(i, 6) * 0.05 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => (p ? openPlace(p) : navigate(`/app/chat/${f.match.id}`))}
                    className="glass flex shrink-0 items-center gap-2.5 rounded-2xl bg-night/80 py-2 pl-2 pr-4 text-left shadow-card"
                  >
                    <Avatar profile={f.match.peer} size={36} blur={discreet} />
                    <span className="min-w-0">
                      <span className="block max-w-[9rem] truncate text-sm font-semibold">{name(f.match.peer)}</span>
                      <span className="block max-w-[9rem] truncate text-xs text-mist">{p ? p.short : placeLabel(f.spot.placeId)} · {ago(f.spot.at)}</span>
                    </span>
                  </motion.button>
                )
              })}
            </div>
          )}
          <div className="glass flex items-center gap-3 rounded-3xl bg-night/85 p-3 pl-4 shadow-card">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${sharing ? 'bg-mint/15 text-mint' : 'bg-white/5 text-mist'}`}>
              <MapPin size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Share my spot</p>
              <p className="truncate text-xs text-mist">{sharing ? (fix ? `Showing ${placeLabel(placeForSafe(fix))}` : 'Finding your spot…') : 'Building only, never your exact location'}</p>
            </div>
            <button onClick={() => setAboutOpen(true)} className="grid h-9 w-9 place-items-center rounded-full text-mist hover:bg-white/5" aria-label="How sharing works">
              <Info size={17} />
            </button>
            <Switch checked={sharing} onChange={toggleShare} label="Share my spot with connections" />
          </div>
        </div>
      </div>

      <Sheet open={!!place} onClose={() => setPlace(null)} title={place && <span>{place.emoji} {place.name}</span>}>
        {place && <PlaceDetails place={place} friends={byPlace.get(place.id) ?? []} hangouts={hangoutsBySpot.get(place.id) ?? []} discreet={discreet} name={name} />}
      </Sheet>

      <Sheet open={aboutOpen} onClose={() => setAboutOpen(false)} title="How sharing works">
        <ul className="space-y-3 text-sm text-mist">
          <li className="flex gap-3"><span className="text-lg">🏛️</span><span><span className="font-semibold text-white">Building, not GPS.</span> Your connections see the campus spot you’re nearest — like “Laz Otti Library” — never your exact location.</span></li>
          <li className="flex gap-3"><span className="text-lg">🤝</span><span><span className="font-semibold text-white">Connections only.</span> Only people you’ve matched with, and never anyone you’ve blocked.</span></li>
          <li className="flex gap-3"><span className="text-lg">⏳</span><span><span className="font-semibold text-white">Fades on its own.</span> It updates while dorcmeet is open and disappears two hours after your last update. Off campus just shows “Off campus”.</span></li>
          <li className="flex gap-3"><span className="text-lg">🎯</span><span><span className="font-semibold text-white">Meeting up?</span> Use Precision Find in a chat — live location for both of you, only while you’re both on that screen.</span></li>
        </ul>
      </Sheet>
    </div>
  )
}

/** What sharing would show right now; a very rough fix just counts as "around campus". */
function placeForSafe(fix: { lat: number; lng: number; acc: number }) {
  return fix.acc > 150 ? 'campus' : placeFor(fix)
}

function MapButton({ children, label, onClick, active }: { children: React.ReactNode; label: string; onClick: () => void; active?: boolean }) {
  return (
    <motion.button
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`glass grid h-11 w-11 place-items-center rounded-2xl bg-night/80 shadow-card transition-colors ${active ? 'text-gold' : 'text-white/85 hover:text-white'}`}
    >
      {children}
    </motion.button>
  )
}

function MeDot() {
  return (
    <span className="relative grid h-5 w-5 place-items-center">
      <motion.span className="absolute inset-0 rounded-full bg-ember" animate={{ scale: [1, 2.6], opacity: [0.55, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }} />
      <span className="h-4 w-4 rounded-full border-2 border-white bg-ember shadow-glow" />
    </span>
  )
}

function FriendPin({ place, group, discreet, onClick }: { place: Place; group: Friend[]; discreet: boolean; onClick: () => void }) {
  const color = KIND_STYLE[place.kind].hot
  return (
    <motion.button
      initial={{ scale: 0.4, opacity: 0, y: 10 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={spring.soft}
      onClick={onClick}
      className="flex flex-col items-center"
      aria-label={`${group.length} at ${place.name}`}
    >
      <span className="flex items-center gap-1.5 rounded-full border bg-night/90 py-1 pl-1 pr-2.5 shadow-card backdrop-blur" style={{ borderColor: `${color}80` }}>
        <span className="flex -space-x-2.5">
          {group.slice(0, 3).map((f) => (
            <Avatar key={f.match.id} profile={f.match.peer} size={26} blur={discreet} className="rounded-full ring-2 ring-night" />
          ))}
        </span>
        <span className="text-[11px] font-semibold text-white">
          {place.short}
          {group.length > 3 && <span className="text-mist"> +{group.length - 3}</span>}
        </span>
      </span>
      <span className="h-3 w-px" style={{ background: color }} />
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
    </motion.button>
  )
}

function PlaceDetails({ place, friends, hangouts, discreet, name }: { place: Place; friends: Friend[]; hangouts: Hangout[]; discreet: boolean; name: (p: MatchWithPeer['peer']) => string }) {
  return (
    <div className="space-y-5">
      <p className="-mt-3 text-sm text-mist">{KIND_STYLE[place.kind].label}</p>
      {friends.length > 0 ? (
        <section>
          <p className="label">Here now</p>
          <ul className="space-y-1">
            {friends.map((f) => (
              <li key={f.match.id} className="flex items-center gap-3 rounded-2xl px-1 py-2">
                <Avatar profile={f.match.peer} size={44} blur={discreet} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name(f.match.peer)}</p>
                  <p className="text-xs text-mist">Updated {ago(f.spot.at)}</p>
                </div>
                <Link to={`/app/chat/${f.match.id}`} className="grid h-10 w-10 place-items-center rounded-full bg-white/5 hover:bg-white/10" aria-label="Chat">
                  <MessageCircle size={18} />
                </Link>
                <Link to={`/app/find/${f.match.id}`} className="grid h-10 w-10 place-items-center rounded-full bg-ember-grad text-ink" aria-label="Precision Find">
                  <Crosshair size={18} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="text-sm text-mist">None of your connections are sharing from here right now.</p>
      )}
      <AnimatePresence>
        {hangouts.length > 0 && (
          <section>
            <p className="label">Hangouts here</p>
            <ul className="space-y-2">
              {hangouts.map((h) => {
                const c = HANGOUT_CATEGORIES.find((x) => x.id === h.category)
                return (
                  <li key={h.id}>
                    <Link to="/app/hangouts" className="flex items-center gap-3 rounded-2xl border border-line bg-white/[0.03] p-3 hover:bg-white/[0.06]">
                      <span className="text-xl">{c?.emoji ?? '🎉'}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{h.title}</span>
                        <span className="block text-xs text-mist">{new Date(h.starts_at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </AnimatePresence>
      <Link to="/app/hangouts" className="btn-ghost w-full">
        <Sparkles size={16} /> Host a hangout
      </Link>
    </div>
  )
}
