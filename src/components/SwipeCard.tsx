import { animate, motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue, type PanInfo } from 'framer-motion'
import { CaretUp, Check, EyeSlash, SealCheck, StarFour } from '@phosphor-icons/react'
import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import type { Profile } from '../lib/types'
import { INTENTS } from '../lib/campus'
import { age, isOnline, toneFor } from '../lib/util'
import { Glyph } from './Glyph'

export type SwipeDir = 'like' | 'pass' | 'crush'
export interface SwipeCardHandle { fling: (dir: SwipeDir) => void }

interface Props {
  profile: Profile
  shared: string[]
  active: boolean
  depth: number
  /** 0→1 as the top card is dragged out; the cards underneath lift toward the front with it */
  pull: MotionValue<number>
  /** fires the moment a fling starts, so the deck can promote the next card while this one flies */
  onFling?: () => void
  onSwiped: (dir: SwipeDir) => void
  onOpen: () => void
}

const clamp = (v: number) => Math.max(0, Math.min(1, v))
// the deck's overshoot: next cards settle with a little bounce
const DECK = { duration: 0.62, ease: [0.34, 1.45, 0.5, 1] as const }

export const SwipeCard = forwardRef<SwipeCardHandle, Props>(function SwipeCard(
  { profile, shared, active, depth, pull, onFling, onSwiped, onOpen },
  ref,
) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotate = useTransform(x, (v) => v / 16)
  const likeO = useTransform(x, (v) => clamp((v - 20) / 100))
  const passO = useTransform(x, (v) => clamp((-v - 20) / 100))
  const crushO = useTransform(y, (v) => clamp((-v - 30) / 100))
  const likeS = useTransform(likeO, (o) => 0.8 + 0.2 * o)
  const passS = useTransform(passO, (o) => 0.8 + 0.2 * o)
  const crushS = useTransform(crushO, (o) => 0.8 + 0.2 * o)
  const dim = useTransform(passO, (o) => 1 - o * 0.3)
  // the edge warms from a hairline to an ember glow as you lean toward connect or crush
  const glow = useTransform([likeO, crushO], ([l, c]: number[]) => {
    const g = Math.max(l, c)
    return `0 0 0 ${g ? 2 : 1}px rgba(255,${Math.round(107 + 74 * g)},${Math.round(91 - 20 * g)},${(0.12 + 0.88 * g).toFixed(2)}), 0 0 ${Math.round(80 * g)}px rgba(255,143,107,${(g * 0.6).toFixed(2)}), 0 24px 60px rgba(20,6,4,.55)`
  })
  const flung = useRef(false)
  const dragging = useRef(false)
  // cards underneath follow the pull; the one in your hand (or already flying) doesn't
  const liftY = useTransform(pull, (v) => (dragging.current || flung.current ? 0 : -14 * v))
  const liftS = useTransform(pull, (v) => (dragging.current || flung.current ? 1 : 1 + 0.05 * v))
  const [photo, setPhoto] = useState(0)
  const photos = profile.photos.length ? profile.photos : [null]
  const a = age(profile)

  const track = () => {
    if (dragging.current && !flung.current) pull.set(clamp(Math.hypot(x.get(), y.get()) / 140))
  }
  useMotionValueEvent(x, 'change', track)
  useMotionValueEvent(y, 'change', track)

  // velocity carries over from the finger, so a quick flick leaves faster than a slow drag
  const fling = (dir: SwipeDir, velocity = 0) => {
    if (flung.current) return
    flung.current = true
    dragging.current = false
    onFling?.()
    animate(pull, 0, DECK)
    const w = window.innerWidth
    const opts = { type: 'spring' as const, stiffness: 180, damping: 26, velocity }
    if (dir === 'crush') {
      animate(y, -window.innerHeight * 1.1, opts)
      animate(x, x.get() * 0.3, { duration: 0.3 })
    } else {
      animate(x, (dir === 'like' ? 1 : -1) * Math.max(560, w * 1.3), opts)
      animate(y, y.get() + 50, { duration: 0.4 })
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
    animate(pull, 0, DECK).then(() => { dragging.current = false })
  }

  const tapPhoto = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const left = e.clientX - r.left < r.width / 3
    setPhoto((p) => (left ? Math.max(0, p - 1) : Math.min(photos.length - 1, p + 1)))
  }

  const stamp = 'pointer-events-none absolute rounded-[14px] px-3 py-1 text-[22px] font-medium'
  return (
    <motion.div
      className="absolute inset-0 touch-none select-none"
      style={{ zIndex: 10 - depth }}
      initial={{ scale: 0.86, opacity: 0, y: 40 }}
      animate={{ scale: 1 - depth * 0.05, opacity: depth > 2 ? 0 : depth === 2 ? 0.6 : 1, y: depth * 14 }}
      transition={DECK}
    >
      <motion.div className="absolute inset-0" style={{ y: liftY, scale: liftS }}>
        <motion.div
          className={`absolute inset-0 ${active ? 'cursor-grab active:cursor-grabbing' : ''}`}
          style={{ x, y, rotate, opacity: dim, originY: 0.9 }}
          drag={active}
          dragElastic={1}
          dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
          onDragStart={() => { dragging.current = true }}
          onDragEnd={onDragEnd}
        >
          <motion.div className="relative h-full w-full overflow-hidden rounded-card bg-card" style={{ boxShadow: active ? glow : '0 0 0 1px #433632' }}>
            {/* photo, or a warm tone with a big quiet initial */}
            <div className="absolute inset-0" style={{ background: toneFor(profile.id) }} onClick={active ? tapPhoto : undefined}>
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
                <span className="pointer-events-none absolute -right-5 top-[30px] text-[280px] font-medium leading-none text-ember-100 opacity-[.12]">
                  {(profile.first_name || profile.alias || '?')[0]}
                </span>
              )}
              {profile.blur_photos && profile.photos.length > 0 && (
                <div className="absolute inset-0 grid place-items-center">
                  <span className="tag-neutral bg-ink/50 backdrop-blur"><EyeSlash size={14} /> Photos reveal when you connect</span>
                </div>
              )}
            </div>

            {/* photo progress */}
            {photos.length > 1 && (
              <div className="absolute inset-x-3 top-3 flex gap-1">
                {photos.map((_, i) => (
                  <span key={i} className={`h-0.5 flex-1 rounded-sm transition-colors duration-300 ${i <= photo ? 'bg-cream' : 'bg-cream/25'}`} />
                ))}
              </div>
            )}

            {/* stamps */}
            <motion.span style={{ opacity: likeO, scale: likeS, rotate: -10 }} className={`${stamp} left-[18px] top-[38px] text-ember-200 shadow-[inset_0_0_0_1.5px_#FF6B5B,0_0_24px_#FF6B5B]`}>
              Connect
            </motion.span>
            <motion.span style={{ opacity: passO, scale: passS, rotate: 10 }} className={`${stamp} right-[18px] top-[38px] text-dusk-200 shadow-[inset_0_0_0_1.5px_#E0CFC2]`}>
              Not now
            </motion.span>
            <motion.div style={{ opacity: crushO, scale: crushS }} className="pointer-events-none absolute inset-x-0 top-[34%] flex justify-center">
              <span className="flex items-center gap-2 rounded-[14px] px-4 py-1.5 text-[22px] font-medium text-ember-200 shadow-[inset_0_0_0_1.5px_#FFB79F,0_0_30px_#FF6B5B]">
                <StarFour weight="fill" /> Secret crush
              </span>
            </motion.div>

            {/* info */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end gap-3 bg-[linear-gradient(to_top,rgba(31,21,23,.92),rgba(31,21,23,.55)_55%,transparent)] px-[18px] pb-[18px] pt-[90px]">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <h3 className="truncate font-display text-[44px] font-normal leading-[1.02]">{profile.first_name || profile.alias}</h3>
                  {a && <span className="text-2xl text-dusk-300">{a}</span>}
                  {profile.verified && <SealCheck className="shrink-0 self-center text-ember" size={20} weight="fill" />}
                </div>
                <p className="mt-0.5 truncate text-[13px] text-dusk-300">
                  {[profile.level && `${profile.level}L`, profile.department || profile.faculty].filter(Boolean).join(' · ')}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-[5px]">
                  {isOnline(profile) && <span className="tag-neutral text-mint"><span className="h-1.5 w-1.5 rounded-full bg-mint" />Online</span>}
                  {profile.intents.slice(0, 2).map((i) => {
                    const it = INTENTS.find((t) => t.id === i)
                    return it && <span key={i} className="tag-neutral"><Glyph e={it.emoji} size={13} /> {it.short}</span>
                  })}
                  {shared.slice(0, 2).map((s) => (
                    <span key={s} className="tag-gold gap-[5px] px-[11px]"><Check size={12} /> {s}</span>
                  ))}
                </div>
              </div>
              <button
                className="pointer-events-auto grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink/40 shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)] backdrop-blur-[10px] transition hover:bg-ink/60 active:scale-90"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpen()
                }}
                aria-label="View full profile"
              >
                <CaretUp size={18} />
              </button>
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  )
})
