import { AnimatePresence, motion } from 'framer-motion'
import { HandWaving, StarFour } from '@phosphor-icons/react'
import type { Profile } from '../lib/types'
import { Avatar } from './Avatar'

interface Props {
  me: Profile | null
  peer: Profile | null
  crush: boolean
  onChat: () => void
  onClose: () => void
}

const RING = 'cubic-bezier(.3,1.25,.4,1)'

/** "Rings": the logo's two circles slide in from either side and overlap around you both. */
export function MatchCelebration({ me, peer, crush, onChat, onClose }: Props) {
  return (
    <AnimatePresence>
      {peer && (
        <motion.div
          className="fixed inset-0 z-[70] grid place-items-center overflow-hidden bg-ink/[0.88] px-[26px] backdrop-blur-[24px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
          role="dialog"
          aria-modal
        >
          <div className="flex w-full max-w-[360px] flex-col items-center text-center">
            <div className="relative mb-[26px] grid h-[190px] w-[300px] place-items-center">
              <span className="absolute h-[90px] w-[90px] rounded-full bg-[radial-gradient(circle,#FF6B5B,transparent_70%)]" style={{ animation: 'breathe 2s 1.1s infinite both' }} />
              <div
                className="absolute left-1/2 top-1/2 -ml-[118px] -mt-[74px] grid h-[148px] w-[148px] place-items-center rounded-full shadow-[inset_0_0_0_3px_#FF6B5B,0_0_30px_-6px_#FF6B5B]"
                style={{ animation: `ringL 1.1s ${RING} both` }}
              >
                <span style={{ animation: 'pop .6s .6s both' }}>{me && <Avatar profile={me} size={120} />}</span>
              </div>
              <div
                className="absolute left-1/2 top-1/2 -ml-[30px] -mt-[74px] grid h-[148px] w-[148px] place-items-center rounded-full shadow-[inset_0_0_0_3px_#FFB79F,0_0_30px_-6px_#FFB79F]"
                style={{ animation: `ringR 1.1s ${RING} both` }}
              >
                <span style={{ animation: 'pop .6s .7s both' }}><Avatar profile={peer} size={120} /></span>
              </div>
              <span
                className="relative z-[2] grid h-11 w-11 place-items-center rounded-full bg-ink text-ember-200 shadow-[inset_0_0_0_1.5px_#FF6B5B,0_0_30px_#FF6B5B]"
                style={{ animation: 'badgePop .7s 1s both' }}
              >
                <StarFour size={20} weight="fill" />
              </span>
            </div>
            <p className="text-[10px] uppercase tracking-[0.14em] text-ember-300" style={{ animation: 'rise .6s .95s both' }}>
              {crush ? 'Mutual secret crush' : 'It’s mutual'}
            </p>
            <h2 className="mt-2 font-display text-[38px] font-normal leading-[1.02] tracking-[-0.01em]" style={{ animation: 'rise .6s 1s both' }}>
              You & <span className="text-grad pr-[.08em]">{peer.first_name || peer.alias}</span>
            </h2>
            <p className="mt-2 text-dusk-400" style={{ animation: 'rise .6s 1.08s both' }}>
              Only the two of you can see this. Say something nice.
            </p>
            <div className="mt-[26px] flex w-full flex-col gap-2" style={{ animation: 'rise .6s 1.16s both' }}>
              <button className="btn-primary h-12 w-full text-[15px] shadow-[0_0_30px_-8px_#FF6B5B]" onClick={onChat}>
                <HandWaving size={18} /> Say hi
              </button>
              <button className="btn-ghost h-11 w-full" onClick={onClose}>
                Keep exploring
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
