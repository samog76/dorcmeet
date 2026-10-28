import { motion } from 'framer-motion'
import type { ReactNode } from 'react'

export function Empty({ emoji, title, body, action }: { emoji: string; title: string; body: string; action?: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto flex max-w-sm flex-col items-center px-6 py-16 text-center"
    >
      <motion.div
        className="mb-5 grid h-20 w-20 place-items-center rounded-[1.75rem] border border-line bg-white/[0.04] text-4xl"
        animate={{ y: [0, -6, 0], rotate: [0, -4, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      >
        {emoji}
      </motion.div>
      <h3 className="h-display text-3xl">{title}</h3>
      <p className="mt-2 text-mist">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </motion.div>
  )
}
