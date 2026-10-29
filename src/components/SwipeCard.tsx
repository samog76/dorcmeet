import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion'
import { BadgeCheck, ChevronUp, EyeOff } from 'lucide-react'
import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import type { Profile } from '../lib/types'
import { INTENTS } from '../lib/campus'
import { age, hueFor, isOnline } from '../lib/util'

export type SwipeDir = 'like' | 'pass' | 'crush'
export interface SwipeCardHandle { fling: (dir: SwipeDir) => void }

interface Props {
  profile: Profile
  shared: string[]
  active: boolean
  depth: number
  /** fires the moment a fling starts, so the deck can promote the next card while this one flies */
  onFling?: () => void
  onSwiped: (dir: SwipeDir) => void
  onOpen: () => void
}

export const SwipeCard = forwardRef<SwipeCardHandle, Props>(function SwipeCard(
  { profile, shared, active, depth, onFling, onSwiped, onOpen },
  ref,
) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotate = useTransform(x, [-260, 260], [-16, 16])
  const likeOpacity = useTransform(x, [30, 140], [0, 1])
  const passOpacity = useTransform(x, [-140, -30], [1, 0])
  const crushOpacity = useTransform(y, [-160, -40], [1, 0])
  const likeScale = useTransform(x, [30, 140], [0.8, 1])
  const passScale = useTransform(x, [-140, -30], [1, 0.8])
  const crushScale = useTransform(y, [-160, -40], [1, 0.8])
  const flung = useRef(false)
  const [photo, setPhoto] = useState(0)
  const photos = profile.photos.length ? profile.photos : [null]
  const a = age(profile)
  const hue = hueFor(profile.id)

  // velocity carries over from the finger, so a quick flick leaves faster than a slow drag
  const fling = (dir: SwipeDir, velocity = 0) => {
    if (flung.current) return
    flung.current = true
    onFling?.()
    const w = window.innerWidth
    const opts = { type: 'spring' as const, stiffness: 180, damping: 26, velocity }
    if (dir === 'crush') {
      animate(y, -window.innerHeight * 1.1, opts)
      animate(x, x.get() * 0.5, { duration: 0.3 })
    } else {
      animate(x, (dir === 'like' ? 1 : -1) * w * 1.3, opts)
      animate(y, y.get() + 40, { duration: 0.4 })
    }
    navigator.vibrate?.(dir === 'pass' ? 8 : 20)
    setTimeout(() => onSwiped(dir), 280)
  }
  useImperativeHandle(ref, () => ({ fling }))

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const { offset, velocity } = info
    if (offset.y < -140 || velocity.y < -800) return fling('crush', velocity.y)
    if (offset.x > 120 || velocity.x > 700) return fling('like', velocity.x)
    if (offset.x < -120 || velocity.x < -700) return fling('pass', velocity.x)
    animate(x, 0, { type: 'spring', stiffness: 520, damping: 34, velocity: velocity.x })
    animate(y, 0, { type: 'spring', stiffness: 520, damping: 34, velocity: velocity.y })
  }

  const tapPhoto = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const left = e.clientX - r.left < r.width / 3
    setPhoto((p) => (left ? Math.max(0, p - 1) : Math.min(photos.length - 1, p + 1)))
  }

  return (
    <motion.div
      className="absolute inset-0 touch-none select-none"
      style={{ x, y, rotate, zIndex: 10 - depth, originY: 0.9 }}
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1 - depth * 0.045, opacity: depth > 2 ? 0 : 1, translateY: depth * 14 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      drag={active}
      dragElastic={1}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      onDragEnd={onDragEnd}
      whileTap={active ? { cursor: 'grabbing' } : undefined}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[2rem] border border-line bg-card shadow-card">
        {/* photo */}
        <div className="absolute inset-0" onClick={active ? tapPhoto : undefined}>
          {photos[photo] ? (
            <motion.img
              key={photos[photo]}
              src={photos[photo]!}
              alt=""
              draggable={false}
              initial={{ opacity: 0.4, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35 }}
              className={`h-full w-full object-cover ${profile.blur_photos ? 'scale-110 blur-2xl' : ''}`}
            />
          ) : (
            <div
              className="grid h-full w-full place-items-center"
              style={{ background: `radial-gradient(120% 90% at 30% 20%, hsl(${hue} 70% 55%), hsl(${(hue + 60) % 360} 60% 22%) 70%)` }}
            >
              <span className="font-display text-[9rem] leading-none text-white/90">{(profile.first_name || profile.alias || '?')[0]}</span>
            </div>
          )}
          {profile.blur_photos && profile.photos.length > 0 && (
            <div className="absolute inset-0 grid place-items-center">
              <span className="chip border-white/20 bg-black/40 backdrop-blur"><EyeOff size={14} /> Photos reveal when you connect</span>
            </div>
          )}
        </div>

        {/* progress bars */}
        {photos.length > 1 && (
          <div className="absolute inset-x-3 top-3 flex gap-1.5">
            {photos.map((_, i) => (
              <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                <motion.div className="h-full bg-white" animate={{ width: i <= photo ? '100%' : '0%' }} transition={{ duration: 0.25 }} />
              </div>
            ))}
          </div>
        )}

        {/* stamps */}
        <motion.div style={{ opacity: likeOpacity, scale: likeScale }} className="pointer-events-none absolute left-6 top-10 -rotate-12 rounded-2xl border-4 border-mint px-4 py-1 font-display text-4xl text-mint">
          Connect
        </motion.div>
        <motion.div style={{ opacity: passOpacity, scale: passScale }} className="pointer-events-none absolute right-6 top-10 rotate-12 rounded-2xl border-4 border-white/70 px-4 py-1 font-display text-4xl text-white/80">
          Not now
        </motion.div>
        <motion.div style={{ opacity: crushOpacity, scale: crushScale }} className="pointer-events-none absolute inset-x-0 top-1/3 text-center">
          <span className="inline-block rounded-2xl border-4 border-gold px-5 py-1 font-display text-4xl text-gold">Secret crush 🤫</span>
        </motion.div>

        {/* info */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-5 pt-28">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="h-display truncate text-4xl">{profile.first_name || profile.alias}</h3>
                {a && <span className="font-display text-3xl text-white/70">{a}</span>}
                {profile.verified && <BadgeCheck className="shrink-0 text-iris" size={22} />}
              </div>
              <p className="mt-1 truncate text-sm text-white/75">
                {[profile.level && `${profile.level}L`, profile.department || profile.faculty].filter(Boolean).join(' · ')}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {isOnline(profile) && <span className="chip border-mint/30 bg-mint/10 py-1 text-xs text-mint">● Online</span>}
                {profile.intents.slice(0, 2).map((i) => {
                  const it = INTENTS.find((t) => t.id === i)
                  return it && <span key={i} className="chip bg-black/30 py-1 text-xs">{it.emoji} {it.short}</span>
                })}
                {shared.slice(0, 2).map((s) => (
                  <span key={s} className="chip chip-on py-1 text-xs">✦ {s}</span>
                ))}
              </div>
            </div>
            <button
              className="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15 backdrop-blur transition hover:bg-white/25"
              onClick={(e) => {
                e.stopPropagation()
                onOpen()
              }}
              aria-label="View full profile"
            >
              <ChevronUp />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  )
})
