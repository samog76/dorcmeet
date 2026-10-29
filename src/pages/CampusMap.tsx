import { AnimatePresence, motion } from 'framer-motion'
import { Buildings, ChatCircle, Crosshair, CrosshairSimple, Cube, Handshake, Hourglass, Info, MapPin, NavigationArrow, Sparkle, Square } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { KIND_STYLE, campusAt, campusOf, placeById, placeFor, placeLabel, type Place } from '../lib/places'
import { friendSpots, onSharingChange, setSharingSpot, sharingSpot, type FriendSpot } from '../lib/presence'
import { CAMPUSES, HANGOUT_CATEGORIES, type CampusId } from '../lib/campus'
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
import { Glyph } from '../components/Glyph'

interface Friend { match: MatchWithPeer; spot: FriendSpot }
interface Hangout { id: string; title: string; category: string; spot: string; starts_at: string }

const POLL_MS = 45_000

export default function CampusMap() {
  const { session, profile } = useAuth()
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
  // start on the student's own campus; both are always drawn
  const [campus, setCampus] = useState<CampusId>(profile?.campus ?? 'main')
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
    const here = campusAt(fix)
    if (here && here !== campus) setCampus(here)
    setTimeout(() => map.current?.flyTo(fix, 17.8), 60)
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
            <Glyph e={p.emoji} size={12} weight="fill" /> {p.short} · <Glyph e="🎉" size={12} /> {hs.length}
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
    // a place on the other campus switches the toggle too; the place fly-in wins over the campus overview
    setCampus(campusOf(p))
    setTimeout(() => map.current?.flyTo(p, 17.6), 60)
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
        campus={campus}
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
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 bg-[linear-gradient(#1F1517_30%,transparent)] px-4 pb-[50px] pt-3.5 lg:px-8 lg:pt-8">
        <div className="pointer-events-auto" style={{ animation: 'rise .5s both' }}>
          <h1 className="font-display text-[38px] font-normal leading-[1.02] tracking-[-0.01em] lg:text-[46px]">Campus</h1>
          <p className="mt-0.5 text-[13px] text-dusk-500">
            {onCampus.length ? `${onCampus.length} ${onCampus.length === 1 ? 'connection' : 'connections'} on campus` : 'Babcock in 3D'}
          </p>
          {/* main campus or Iperu: a pill springs between them and the map flies across */}
          <div className="relative mt-2.5 inline-flex rounded-full bg-surface/80 p-[3px] shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)] backdrop-blur-[10px]" role="radiogroup" aria-label="Campus">
            {(Object.keys(CAMPUSES) as CampusId[]).map((c) => (
              <button
                key={c}
                role="radio"
                aria-checked={campus === c}
                onClick={() => { setPlace(null); setCampus(c) }}
                className={`relative h-[30px] rounded-full px-3 text-[12.5px] font-medium transition-colors duration-300 ${campus === c ? 'text-cocoa' : 'text-dusk-300'}`}
              >
                {campus === c && <motion.span layoutId="campus-pill" className="absolute inset-0 rounded-full bg-ember-grad" transition={{ type: 'spring', stiffness: 500, damping: 34 }} />}
                <span className="relative">{CAMPUSES[c].short}{c === 'main' ? ' · Ilishan' : ''}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <MapButton label={three ? 'Flat view' : '3D view'} onClick={() => { setThree(!three); map.current?.set3D(!three) }}>
            {three ? <Square size={18} /> : <Cube size={18} />}
          </MapButton>
          <MapButton label="Show me" active={locating} onClick={() => { flewToMe.current = false; setLocating(true) }}>
            <CrosshairSimple size={18} />
          </MapButton>
          <MapButton label={`Whole ${CAMPUSES[campus].name.toLowerCase()}`} onClick={() => { setThree(true); map.current?.overview() }}>
            <NavigationArrow size={18} />
          </MapButton>
        </div>
      </div>

      {/* bottom: share toggle + connections on the map */}
      <div ref={bottomPanel} className="pointer-events-none absolute inset-x-0 bottom-0 z-10 pb-[calc(var(--safe-bottom)+100px)] lg:pb-6 [&>*]:pointer-events-auto">
        <div className="mx-auto max-w-2xl px-4">
          {friends.length > 0 && (
            <div className="scrollbar-none -mx-3.5 mb-2.5 flex gap-2 overflow-x-auto px-3.5">
              {friends.map((f, i) => {
                const p = placeById.get(f.spot.placeId)
                return (
                  <motion.button
                    key={f.match.id}
                    initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    transition={{ duration: 0.5, ease: [0.2, 0.9, 0.2, 1], delay: 0.3 + Math.min(i, 6) * 0.06 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => (p ? openPlace(p) : navigate(`/app/chat/${f.match.id}`))}
                    className="flex shrink-0 items-center gap-[9px] rounded-card bg-surface/[0.88] py-1.5 pl-1.5 pr-3.5 text-left shadow-[0_6px_18px_rgba(20,6,4,.45)] backdrop-blur-[16px]"
                  >
                    <Avatar profile={f.match.peer} size={32} blur={discreet} />
                    <span className="min-w-0">
                      <span className="block max-w-[9rem] truncate text-[13px] font-medium">{name(f.match.peer)}</span>
                      <span className="block max-w-[9rem] truncate text-[11px] text-dusk-500">{p ? p.short : placeLabel(f.spot.placeId)} · {ago(f.spot.at)}</span>
                    </span>
                  </motion.button>
                )
              })}
            </div>
          )}
          <div className="flex items-center gap-3 rounded-card bg-surface/90 py-2.5 pl-3.5 pr-3 shadow-[0_12px_32px_rgba(20,6,4,.5)] backdrop-blur-[20px]" style={{ animation: 'rise .5s .6s both' }}>
            <MapPin size={20} weight={sharing ? 'fill' : 'regular'} className="shrink-0 text-ember" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Share my spot</p>
              <p className="truncate text-xs text-dusk-500">{sharing ? (fix ? `Showing ${placeLabel(placeForSafe(fix))}` : 'Finding your spot…') : 'Building only, never your exact location'}</p>
            </div>
            <button onClick={() => setAboutOpen(true)} className="grid h-9 w-9 place-items-center rounded-full text-dusk-400 transition hover:bg-cream/5 hover:text-cream" aria-label="How sharing works">
              <Info size={17} />
            </button>
            <Switch checked={sharing} onChange={toggleShare} label="Share my spot with connections" />
          </div>
        </div>
      </div>

      <Sheet open={!!place} onClose={() => setPlace(null)} title={place && <span className="inline-flex items-center gap-2"><Glyph e={place.emoji} size={24} className="text-ember-300" /> {place.name}</span>}>
        {place && <PlaceDetails place={place} friends={byPlace.get(place.id) ?? []} hangouts={hangoutsBySpot.get(place.id) ?? []} discreet={discreet} name={name} />}
      </Sheet>

      <Sheet open={aboutOpen} onClose={() => setAboutOpen(false)} title="How sharing works">
        <ul className="flex flex-col gap-3.5 text-sm text-dusk-400">
          <li className="flex gap-3"><Buildings size={20} className="shrink-0 text-ember" /><span><span className="font-medium text-cream">Building, not GPS.</span> Your connections see the campus spot you’re nearest — like “Laz Otti Library” — never your exact location.</span></li>
          <li className="flex gap-3"><Handshake size={20} className="shrink-0 text-ember" /><span><span className="font-medium text-cream">Connections only.</span> Only people you’ve matched with, and never anyone you’ve blocked.</span></li>
          <li className="flex gap-3"><Hourglass size={20} className="shrink-0 text-ember" /><span><span className="font-medium text-cream">Fades on its own.</span> It updates while dorcmeet is open and disappears two hours after your last update. Off campus just shows “Off campus”.</span></li>
          <li className="flex gap-3"><Crosshair size={20} className="shrink-0 text-ember" /><span><span className="font-medium text-cream">Meeting up?</span> Use Precision Find in a chat — live location for both of you, only while you’re both on that screen.</span></li>
        </ul>
      </Sheet>
    </div>
  )
}

/** What sharing would show right now; a very rough fix just counts as "around campus". */
function placeForSafe(fix: { lat: number; lng: number; acc: number }) {
  if (fix.acc <= 150) return placeFor(fix)
  const c = campusAt(fix)
  return c === 'iperu' ? 'iperu' : 'campus'
}

function MapButton({ children, label, onClick, active }: { children: React.ReactNode; label: string; onClick: () => void; active?: boolean }) {
  return (
    <motion.button
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid h-10 w-10 place-items-center rounded-full border border-line bg-surface/80 backdrop-blur-[10px] transition-colors ${active ? 'text-gold' : 'text-cream'}`}
    >
      {children}
    </motion.button>
  )
}

function MeDot() {
  return (
    <span className="relative grid h-5 w-5 place-items-center">
      <motion.span className="absolute inset-0 rounded-full bg-ember" animate={{ scale: [1, 2.6], opacity: [0.55, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }} />
      <span className="h-4 w-4 rounded-full border-2 border-cream bg-ember shadow-glow" />
    </span>
  )
}

function FriendPin({ place, group, discreet, onClick }: { place: Place; group: Friend[]; discreet: boolean; onClick: () => void }) {
  const color = '#FF6B5B'
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center"
      style={{ animation: 'pinDrop .7s .2s cubic-bezier(.3,1.4,.5,1) both' }}
      aria-label={`${group.length} at ${place.name}`}
    >
      <span className="flex items-center gap-[5px] rounded-[14px] bg-surface/[0.92] py-1 pl-[5px] pr-[9px] shadow-[inset_0_0_0_1px_#FF6B5B,0_8px_20px_rgba(0,0,0,.5)] backdrop-blur">
        <span className="flex -space-x-2">
          {group.slice(0, 3).map((f) => (
            <Avatar key={f.match.id} profile={f.match.peer} size={24} blur={discreet} className="rounded-full ring-2 ring-surface" />
          ))}
        </span>
        <Glyph e={place.emoji} size={14} className="text-ember-300" />
        <span className="text-[11px] font-medium text-cream">
          {place.short}
          {group.length > 3 && <span className="text-dusk-400"> +{group.length - 3}</span>}
        </span>
      </span>
      <span className="h-3 w-px" style={{ background: color }} />
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
    </button>
  )
}

function PlaceDetails({ place, friends, hangouts, discreet, name }: { place: Place; friends: Friend[]; hangouts: Hangout[]; discreet: boolean; name: (p: MatchWithPeer['peer']) => string }) {
  return (
    <div className="space-y-5">
      <p className="-mt-2 text-sm text-dusk-500">{KIND_STYLE[place.kind].label}</p>
      {friends.length > 0 ? (
        <section>
          <p className="label">Here now</p>
          <ul className="space-y-1">
            {friends.map((f) => (
              <li key={f.match.id} className="flex items-center gap-3 rounded-2xl px-1 py-2">
                <Avatar profile={f.match.peer} size={44} blur={discreet} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{name(f.match.peer)}</p>
                  <p className="text-xs text-dusk-500">Updated {ago(f.spot.at)}</p>
                </div>
                <Link to={`/app/chat/${f.match.id}`} className="btn-icon h-10 w-10" aria-label="Chat">
                  <ChatCircle size={18} />
                </Link>
                <Link to={`/app/find/${f.match.id}`} className="grid h-10 w-10 place-items-center rounded-full bg-ember-grad text-cocoa" aria-label="Precision Find">
                  <Crosshair size={18} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="text-sm text-dusk-400">None of your connections are sharing from here right now.</p>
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
                    <Link to="/app/hangouts" className="flex items-center gap-3 rounded-[14px] bg-cream/[0.03] p-3 shadow-[inset_0_0_0_1px_#433632] transition hover:bg-cream/[0.06]">
                      <Glyph e={c?.emoji ?? '🎉'} size={20} className="text-ember-300" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{h.title}</span>
                        <span className="block text-xs text-dusk-500">{new Date(h.starts_at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>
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
        <Sparkle size={16} /> Host a hangout
      </Link>
    </div>
  )
}
