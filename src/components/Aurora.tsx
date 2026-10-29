import { motion } from 'framer-motion'

/** Slow drifting colour fields behind the UI. The radial gradients are already soft, so no
 * blur filter: moving a 120px-blurred layer every frame is what stutters on budget phones. */
export function Aurora({ intensity = 1 }: { intensity?: number }) {
  return (
    <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden" aria-hidden>
      <motion.div
        className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full will-change-transform"
        style={{ background: 'radial-gradient(circle, rgba(255,107,91,.55), transparent 70%)', opacity: 0.35 * intensity }}
        animate={{ x: [0, 80, -20, 0], y: [0, 40, 90, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute -right-40 top-1/4 h-[30rem] w-[30rem] rounded-full will-change-transform"
        style={{ background: 'radial-gradient(circle, rgba(139,124,255,.6), transparent 70%)', opacity: 0.32 * intensity }}
        animate={{ x: [0, -60, 30, 0], y: [0, 70, -30, 0] }}
        transition={{ duration: 30, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute bottom-[-12rem] left-1/3 h-[28rem] w-[28rem] rounded-full will-change-transform"
        style={{ background: 'radial-gradient(circle, rgba(255,181,71,.5), transparent 70%)', opacity: 0.18 * intensity }}
        animate={{ x: [0, 50, -50, 0], y: [0, -40, 0, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
      />
    </div>
  )
}
