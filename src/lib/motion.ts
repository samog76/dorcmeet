import type { Transition } from 'framer-motion'

/** One motion vocabulary for the whole app, so pages, sheets and cards move alike (dorcmeet 2026). */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const
/** the prototype's springy CSS ease: a small overshoot, then settle */
export const EASE_SPRING = [0.34, 1.45, 0.5, 1] as const

export const spring = {
  /** indicators and toggles — the slight overshoot is intended */
  snappy: { type: 'spring', stiffness: 520, damping: 34 },
  /** badges, chips and message pop-ins */
  pop: { type: 'spring', stiffness: 380, damping: 18 },
  /** the tab-bar indicator line */
  indicator: { type: 'spring', stiffness: 420, damping: 26 },
  /** sheets and panels: quick, no visible bounce */
  sheet: { type: 'spring', stiffness: 420, damping: 42, mass: 0.9 },
  /** cards and celebratory moments: a little life */
  soft: { type: 'spring', stiffness: 260, damping: 28 },
} satisfies Record<string, Transition>

/** Fade-and-rise for list items (the prototype's `rise`), 50 ms apart, capped so long lists don't crawl in. */
export const rise = (i = 0): { initial: object; animate: object; transition: Transition } => ({
  initial: { opacity: 0, y: 18, filter: 'blur(4px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  transition: { duration: 0.5, ease: [0.2, 0.9, 0.2, 1], delay: Math.min(i, 8) * 0.05 },
})
