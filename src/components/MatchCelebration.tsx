import { AnimatePresence, motion } from 'framer-motion'
import { useMemo } from 'react'
import type { Profile } from '../lib/types'
import { Avatar } from './Avatar'

interface Props {
  me: Profile | null
  peer: Profile | null
  crush: boolean
  onChat: () => void
  onClose: () => void
}

export function MatchCelebration({ me, peer, crush, onChat, onClose }: Props) {
  const particles = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        id: i,
        angle: (i / 36) * Math.PI * 2 + Math.random() * 0.3,
        dist: 140 + Math.random() * 180,
        size: 6 + Math.random() * 10,
        color: ['#FF6B5B', '#FFB547', '#8B7CFF', '#4FE3C1', '#ffffff'][i % 5],
        delay: 0.45 + Math.random() * 0.15,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [peer?.id],
  )

  return (
    <AnimatePresence>
      {peer && (
        <motion.div
          className="fixed inset-0 z-[70] grid place-items-center overflow-hidden bg-ink/90 px-6 backdrop-blur-xl"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal
        >
          <div className="relative flex w-full max-w-sm flex-col items-center text-center">
            <div className="relative mb-10 flex h-40 items-center justify-center">
              {particles.map((p) => (
                <motion.span
                  key={p.id}
                  className="absolute rounded-full"
                  style={{ width: p.size, height: p.size, background: p.color }}
                  initial={{ x: 0, y: 0, opacity: 0, scale: 0 }}
                  animate={{ x: Math.cos(p.angle) * p.dist, y: Math.sin(p.angle) * p.dist, opacity: [0, 1, 0], scale: [0, 1, 0.6] }}
                  transition={{ duration: 1.3, delay: p.delay, ease: 'easeOut' }}
                />
              ))}
              <motion.div
                initial={{ x: -160, rotate: -20, opacity: 0 }}
                animate={{ x: -38, rotate: -8, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 220, damping: 14, delay: 0.1 }}
                className="absolute"
              >
                {me && <Avatar profile={me} size={128} ring />}
              </motion.div>
              <motion.div
                initial={{ x: 160, rotate: 20, opacity: 0 }}
                animate={{ x: 38, rotate: 8, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 220, damping: 14, delay: 0.1 }}
                className="absolute"
              >
                <Avatar profile={peer} size={128} ring />
              </motion.div>
              <motion.div
                className="absolute z-10 grid h-14 w-14 place-items-center rounded-full bg-ember-grad text-2xl shadow-glow"
                initial={{ scale: 0 }}
                animate={{ scale: [0, 1.35, 1] }}
                transition={{ delay: 0.45, duration: 0.5 }}
              >
                {crush ? '🤫' : '✦'}
              </motion.div>
            </div>
            <motion.p
              className="text-xs font-semibold uppercase tracking-[0.3em] text-gold"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
            >
              {crush ? 'Mutual secret crush' : 'It’s mutual'}
            </motion.p>
            <motion.h2
              className="h-display mt-2 text-5xl"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
            >
              You & <span className="italic text-grad">{peer.first_name || peer.alias}</span>
            </motion.h2>
            <motion.p className="mt-3 text-mist" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.85 }}>
              Only the two of you can see this. Say something nice.
            </motion.p>
            <motion.div
              className="mt-8 flex w-full flex-col gap-3"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.95 }}
            >
              <button className="btn-primary w-full py-4 text-base" onClick={onChat}>
                Say hi 👋
              </button>
              <button className="btn-ghost w-full" onClick={onClose}>
                Keep exploring
              </button>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
