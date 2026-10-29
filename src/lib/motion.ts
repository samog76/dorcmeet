import type { Transition, Variants } from 'framer-motion'

/** One motion vocabulary for the whole app, so pages, sheets and cards move alike. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const

export const spring = {
  /** pills, toggles, small UI that should settle instantly */
  snappy: { type: 'spring', stiffness: 520, damping: 42, mass: 0.8 },
  /** sheets and panels: quick, no visible bounce */
  sheet: { type: 'spring', stiffness: 420, damping: 42, mass: 0.9 },
  /** cards and celebratory moments: a little life */
  soft: { type: 'spring', stiffness: 260, damping: 28 },
} satisfies Record<string, Transition>

/** Fade-and-rise for list items; cap the stagger so long lists don't crawl in. */
export const rise = (i = 0): { initial: object; animate: object; transition: Transition } => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.32, ease: EASE_OUT, delay: Math.min(i, 8) * 0.035 },
})

export const pageVariants: Variants = {
  tab: { opacity: 0, y: 8 },
  push: { opacity: 0, x: 28 },
  in: { opacity: 1, x: 0, y: 0 },
}
