import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Compass, LocateFixed, Map as MapIcon, Navigation, Radar, ShieldCheck, Zap } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { acquireMatchChannel, type MatchChannel } from '../lib/channels'
import { SPOTS } from '../lib/campus'
import { bearing, compassWord, distance, formatDistance } from '../lib/geo'
import { nearestPlace, placeById, placeLabel } from '../lib/places'
import { friendSpots, type FriendSpot } from '../lib/presence'
import { ago } from '../lib/util'
import { displayName } from '../lib/util'
import type { CampusMapHandle, MapMarker } from '../components/CampusMap3D'
import { useAuth } from '../context/AuthContext'
import { useInbox } from '../context/InboxContext'
import { useGeo, useHeading } from '../hooks/useGeo'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/Spinner'

const CampusMap3D = lazy(() => import('../components/CampusMap3D').then((m) => ({ default: m.CampusMap3D })))

interface PeerFix { lat: number; lng: number; acc: number; at: number }

function zone(d: number | null) {
  if (d === null) return { label: 'Waiting for signal', color: '#A9A3C2', pulse: 2.6 }
  if (d < 8) return { label: 'You’re right there 👀', color: '#4FE3C1', pulse: 0.6 }
  if (d < 30) return { label: 'Very close', color: '#4FE3C1', pulse: 0.9 }
  if (d < 100) return { label: 'Getting closer', color: '#FFB547', pulse: 1.4 }
  if (d < 400) return { label: 'Nearby', color: '#FF8F6B', pulse: 2 }
  return { label: 'Far away', color: '#FF6B5B', pulse: 2.6 }
}

export default function Find() {
  const { matchId = '' } = useParams()
  const [params] = useSearchParams()
  const spot = SPOTS.find((s) => s.id === params.get('spot'))
  const { session } = useAuth()
  const me = session?.user.id ?? ''
  const { matches, loading } = useInbox()
  const navigate = useNavigate()
  const match = matches.find((m) => m.id === matchId)
  const peer = match?.peer

  const [sharing, setSharing] = useState(false)
  const [view, setView] = useState<'radar' | 'map'>('radar')
  const [peerFix, setPeerFix] = useState<PeerFix | null>(null)
  const [peerLive, setPeerLive] = useState(false)
  const [flash, setFlash] = useState(false)
  const { fix, error } = useGeo(sharing)
  const { heading, request: requestHeading } = useHeading()
  const chan = useRef<MatchChannel | null>(null)
  const lastSent = useRef(0)
  const lastZone = useRef<string>('')
  const mapRef = useRef<CampusMapHandle>(null)
  const [mapPaused, setMapPaused] = useState(false)
  const [peerSpot, setPeerSpot] = useState<FriendSpot | null>(null)

  // their last shared campus spot helps before (or instead of) live location
  useEffect(() => {
    if (!me || !peer) return
    friendSpots(me).then((all) => setPeerSpot(all.find((x) => x.userId === peer.id) ?? null))
  }, [me, peer])

  useEffect(() => {
    if (!me || !matchId) return
    const ch = acquireMatchChannel(matchId, me)
    chan.current = ch
    const offs = [
      ch.on('loc', (p) => setPeerFix({ lat: p.lat, lng: p.lng, acc: p.acc, at: Date.now() })),
      ch.on('loc:stop', () => setPeerFix(null)),
      ch.on('flash', () => {
        setFlash(true)
        navigator.vibrate?.([120, 80, 120, 80, 120])
        setTimeout(() => setFlash(false), 3500)
      }),
      ch.on('$presence', (state: Record<string, { screen?: string }[]>) => {
        setPeerLive(Object.entries(state).some(([k, v]) => k !== me && v.some((x) => x.screen === 'find')))
      }),
    ]
    return () => {
      offs.forEach((f) => f())
      ch.send('loc:stop')
      ch.untrack()
      ch.release()
      chan.current = null
    }
  }, [matchId, me])

  useEffect(() => {
    chan.current?.track({ screen: sharing ? 'find' : 'find-idle' })
    if (!sharing) chan.current?.send('loc:stop')
  }, [sharing])

  // broadcast our fix (throttled)
  useEffect(() => {
    if (!sharing || !fix) return
    const now = Date.now()
    if (now - lastSent.current < 900) return
    lastSent.current = now
    chan.current?.send('loc', { lat: fix.lat, lng: fix.lng, acc: fix.acc })
  }, [fix, sharing])

  // drop stale peer fixes
  useEffect(() => {
    const t = setInterval(() => setPeerFix((p) => (p && Date.now() - p.at > 20000 ? null : p)), 5000)
    return () => clearInterval(t)
  }, [])

  const target = peerFix ?? spot ?? null
  const d = fix && target ? distance(fix, target) : null
  const b = fix && target ? bearing(fix, target) : null
  const z = zone(peerFix ? d : null)
  const rel = b !== null ? (heading !== null ? b - heading : b) : 0
  const near = peerFix ? nearestPlace(peerFix) : null
  const nearLabel = near && near.distance < 70 ? `Near ${near.place.name}` : null
  const lastSpot = peerSpot && peerSpot.placeId !== 'off' ? `Last shared: ${placeLabel(peerSpot.placeId)} · ${ago(peerSpot.at)}` : null

  // haptic nudge when the zone changes
  useEffect(() => {
    if (!peerFix || z.label === lastZone.current) return
    if (lastZone.current) navigator.vibrate?.(d !== null && d < 30 ? [60, 40, 60] : 40)
    lastZone.current = z.label
  }, [z.label, peerFix, d])

  // place peer dot on radar with a log scale so close range is readable
  const dot = useMemo(() => {
    if (d === null || b === null) return null
    const r = Math.min(1, Math.log10(1 + d) / Math.log10(1 + 600)) * 42
    const a = ((b - (heading ?? 0)) * Math.PI) / 180
    return { x: 50 + Math.sin(a) * r, y: 50 - Math.cos(a) * r }
  }, [d, b, heading])

  const mapMarkers: MapMarker[] = []
  if (fix && heading !== null) {
    // the beam turns with the map (it points where you're facing); the dot and its tag stay upright
    mapMarkers.push({ id: 'me-beam', lat: fix.lat, lng: fix.lng, smooth: true, rotation: heading, node: <span className="block h-20 w-20 rounded-full" style={{ background: 'conic-gradient(from -25deg, rgba(255,107,91,.45), transparent 50deg)' }} /> })
  }
  if (fix) mapMarkers.push({ id: 'me', lat: fix.lat, lng: fix.lng, smooth: true, node: <YouDot /> })
  if (peerFix && peer) {
    mapMarkers.push({
      id: 'peer', lat: peerFix.lat, lng: peerFix.lng, smooth: true,
      node: (
        <span className="relative block">
          <motion.span className="absolute -inset-2 rounded-full" style={{ background: z.color }} animate={{ opacity: [0.5, 0], scale: [1, 1.8] }} transition={{ duration: 1.2, repeat: Infinity }} />
          <Avatar profile={peer} size={40} ring />
        </span>
      ),
    })
  }
  if (spot && !peerFix) {
    mapMarkers.push({ id: 'spot', lat: spot.lat, lng: spot.lng, anchor: 'bottom', node: <span className="grid h-10 w-10 place-items-center rounded-full border border-gold/50 bg-night/90 text-xl shadow-glow">{spot.emoji}</span> })
  }
  const mapHot = [near && near.distance < 70 ? near.place.id : null, spot?.id ?? null, !peerFix && peerSpot && placeById.has(peerSpot.placeId) ? peerSpot.placeId : null].filter(Boolean) as string[]

  if (!match || !peer) {
    return loading ? <Spinner /> : <div className="p-10 text-center text-mist">Not available. <Link to="/app/chats" className="text-gold">Back</Link></div>
  }

  const name = displayName(peer)

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-ink">
      {/* flash signal */}
      <AnimatePresence>
        {flash && (
          <motion.div className="pointer-events-none fixed inset-0 z-[95]" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.2, 1, 0.2, 1, 0], backgroundColor: ['#FF6B5B', '#FFB547', '#8B7CFF', '#4FE3C1', '#FF6B5B', '#FFB547', '#8B7CFF'] }} exit={{ opacity: 0 }} transition={{ duration: 3.4 }}>
            <div className="grid h-full place-items-center">
              <p className="h-display text-center text-5xl text-ink">{name} is<br />looking for you</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="relative z-20 flex items-center gap-3 px-4 pb-2 pt-[calc(var(--safe-top)+10px)]">
        <button onClick={() => navigate(-1)} className="grid h-10 w-10 place-items-center rounded-full bg-white/5" aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <Avatar profile={peer} size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">Find {name}</p>
          <p className={`text-xs ${peerLive ? 'text-mint' : 'text-mist'}`}>{peerFix ? 'Sharing live location' : peerLive ? 'On this screen' : 'Not sharing yet'}</p>
        </div>
        <div className="glass flex rounded-full p-1">
          {(['radar', 'map'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className="relative grid h-9 w-10 place-items-center rounded-full" aria-label={v}>
              {view === v && <motion.span layoutId="find-view" className="absolute inset-0 rounded-full bg-white/10" />}
              {v === 'radar' ? <Radar size={18} className="relative" /> : <MapIcon size={18} className="relative" />}
            </button>
          ))}
        </div>
      </header>

      <div className="relative flex-1">
        {!sharing ? (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mx-auto flex h-full max-w-sm flex-col items-center justify-center px-6 text-center">
            <div className="relative grid h-40 w-40 place-items-center">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="absolute inset-0 rounded-full border border-gold/40" animate={{ scale: [0.4, 1.3], opacity: [0.8, 0] }} transition={{ duration: 2.6, repeat: Infinity, delay: i * 0.85 }} />
              ))}
              <div className="grid h-20 w-20 place-items-center rounded-full bg-ember-grad shadow-glow">
                <Navigation className="text-ink" size={34} />
              </div>
            </div>
            <h1 className="h-display mt-8 text-4xl">Precision Find</h1>
            <p className="mt-3 text-mist">
              Share your live location with <span className="text-white">{name}</span> only while this screen is open. Close it and sharing stops instantly.
            </p>
            {spot && <p className="chip mt-4 border-gold/30 bg-gold/10 text-gold">Meeting at {spot.emoji} {spot.name}</p>}
            {!spot && lastSpot && <p className="chip mt-4 border-iris/30 bg-iris/10 text-iris">{lastSpot}</p>}
            <button
              className="btn-primary mt-8 w-full py-4 text-base"
              onClick={() => {
                setSharing(true)
                requestHeading()
              }}
            >
              Start finding
            </button>
            <p className="mt-4 flex items-center gap-2 text-xs text-mist"><ShieldCheck size={14} className="text-mint" /> Never stored. Peer-to-peer over an encrypted channel.</p>
          </motion.div>
        ) : view === 'map' ? (
          <Suspense fallback={<Spinner />}>
            <CampusMap3D
              ref={mapRef}
              className="absolute inset-0"
              markers={mapMarkers}
              hot={mapHot}
              hideLabelsFor={spot && !peerFix ? [spot.id] : []}
              route={fix && target ? { from: fix, to: target } : null}
              // compass on: the map turns with your phone. Otherwise they're always straight ahead.
              follow={fix ? { points: target ? [fix, target] : [fix], bearing: heading ?? b } : null}
              onUserMove={() => setMapPaused(true)}
              insetBottom={96}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center px-4 pb-2">
              <div className="glass pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-3xl bg-night/85 p-3 pl-4 shadow-card">
                <div className="min-w-0 flex-1">
                  <p className="h-display text-3xl leading-none tabular-nums">{d !== null ? formatDistance(d) : '—'}</p>
                  <p className="mt-1 truncate text-xs text-mist">
                    {peerFix ? nearLabel ?? z.label : spot ? `Head to ${spot.name}` : lastSpot ?? `Waiting for ${name}…`}
                  </p>
                </div>
                {mapPaused && (
                  <button
                    className="btn-ghost shrink-0 px-3 py-2 text-sm"
                    onClick={() => {
                      setMapPaused(false)
                      mapRef.current?.recenter()
                    }}
                  >
                    <LocateFixed size={16} /> Follow
                  </button>
                )}
              </div>
            </div>
          </Suspense>
        ) : (
          <div className="flex h-full flex-col items-center justify-center px-6">
            {/* radar */}
            <div className="relative aspect-square w-full max-w-[min(80vw,380px)]">
              {[1, 0.72, 0.44].map((s) => (
                <div key={s} className="absolute rounded-full border border-white/10" style={{ inset: `${(1 - s) * 50}%` }} />
              ))}
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="absolute inset-0 rounded-full border-2" style={{ borderColor: z.color }} animate={{ scale: [0.15, 1], opacity: [0.7, 0] }} transition={{ duration: z.pulse * 1.6, repeat: Infinity, delay: (i * z.pulse * 1.6) / 3, ease: 'easeOut' }} />
              ))}
              <motion.div className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(from 0deg, transparent 0deg, ${z.color}33 50deg, transparent 70deg)` }} animate={{ rotate: 360 }} transition={{ duration: 3, repeat: Infinity, ease: 'linear' }} />
              {/* north marker */}
              <motion.div className="absolute inset-0" animate={{ rotate: heading !== null ? -heading : 0 }} transition={{ type: 'spring', stiffness: 60, damping: 15 }}>
                <span className="absolute left-1/2 top-1 -translate-x-1/2 text-[10px] font-bold text-mist">N</span>
              </motion.div>
              {/* peer / spot dot */}
              {dot && (
                <motion.div className="absolute" animate={{ left: `${dot.x}%`, top: `${dot.y}%` }} transition={{ type: 'spring', stiffness: 80, damping: 18 }} style={{ translateX: '-50%', translateY: '-50%' }}>
                  {peerFix ? (
                    <div className="relative">
                      <motion.span className="absolute -inset-2 rounded-full" style={{ background: z.color }} animate={{ opacity: [0.5, 0], scale: [1, 1.8] }} transition={{ duration: 1.2, repeat: Infinity }} />
                      <Avatar profile={peer} size={40} ring />
                    </div>
                  ) : (
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-gold/20 text-lg">{spot?.emoji}</span>
                  )}
                </motion.div>
              )}
              {/* centre: you + arrow */}
              <div className="absolute inset-0 grid place-items-center">
                <motion.div animate={{ rotate: rel }} transition={{ type: 'spring', stiffness: 70, damping: 14 }} className={b === null ? 'opacity-30' : ''}>
                  <div className="grid h-20 w-20 place-items-center rounded-full border border-white/15 bg-night/90 shadow-card backdrop-blur" style={{ boxShadow: `0 0 40px -6px ${z.color}` }}>
                    <Navigation size={32} style={{ color: z.color, transform: 'rotate(-45deg)' }} fill={z.color} />
                  </div>
                </motion.div>
              </div>
            </div>

            {/* readout */}
            <div className="mt-8 text-center">
              <AnimatePresence mode="wait">
                <motion.p key={z.label} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="text-sm font-semibold uppercase tracking-[0.18em]" style={{ color: z.color }}>
                  {peerFix ? z.label : spot ? `Head to ${spot.name}` : `Waiting for ${name}…`}
                </motion.p>
              </AnimatePresence>
              <p className="h-display mt-2 text-7xl tabular-nums">{d !== null ? formatDistance(d) : '—'}</p>
              {b !== null && (
                <p className="mt-1 text-mist">
                  {heading !== null ? 'Follow the arrow' : `Towards the ${compassWord(b)}`}
                </p>
              )}
              {nearLabel && <p className="chip mx-auto mt-3 border-iris/30 bg-iris/10 text-iris">📍 {nearLabel}</p>}
              {!peerFix && <p className="mt-3 text-sm text-mist">{peerLive ? `${name} is here — waiting for their GPS…` : `Ask ${name} to open Find too.`}</p>}
              {!peerFix && !spot && lastSpot && <p className="mt-1 text-xs text-iris">{lastSpot}</p>}
              {error && <p className="mt-3 text-sm text-ember">{error}</p>}
              {fix && fix.acc > 30 && <p className="mt-3 text-xs text-gold">GPS accuracy ±{Math.round(fix.acc)} m — open sky helps.</p>}
            </div>
          </div>
        )}
      </div>

      {sharing && (
        <div className="relative z-20 flex items-center justify-center gap-2 px-4 pb-[calc(var(--safe-bottom)+20px)] pt-3">
          {heading === null && (
            <button className="btn-ghost px-4" onClick={requestHeading} aria-label="Enable compass">
              <Compass size={18} /> <span className="hidden sm:inline">Compass</span>
            </button>
          )}
          <motion.button whileTap={{ scale: 0.92 }} className="btn-primary whitespace-nowrap" onClick={() => chan.current?.send('flash')}>
            <Zap size={18} /> Flash their screen
          </motion.button>
          <button className="btn-ghost px-4" onClick={() => setSharing(false)}>Stop</button>
        </div>
      )}
    </div>
  )
}

/** You on the 3D map: a pulsing dot with a small tag. */
function YouDot() {
  return (
    <span className="relative grid h-6 w-6 place-items-center">
      <motion.span className="absolute inset-0 rounded-full bg-ember" animate={{ scale: [1, 2.4], opacity: [0.5, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }} />
      <span className="relative h-5 w-5 rounded-full border-[3px] border-white bg-ember shadow-glow" />
      <span className="absolute top-full mt-1 rounded-full bg-night/90 px-1.5 text-[10px] font-bold text-white">You</span>
    </span>
  )
}
