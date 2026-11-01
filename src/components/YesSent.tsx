import { AnimatePresence, motion } from 'framer-motion'
import { BellRinging, CheckCircle, Hourglass, StarFour } from '@phosphor-icons/react'
import { Sheet } from './Sheet'

export interface Sent {
  name: string
  crush: boolean
  /** changes every swipe so the notice replays */
  key: number
}

/** Small notice over the deck after each yes that isn't a match (yet). */
export function YesSentPill({ sent }: { sent: Sent | null }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-30 flex justify-center px-3" aria-live="polite">
      <AnimatePresence>
        {sent && (
          <motion.div
            key={sent.key}
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="flex max-w-full items-start gap-2.5 rounded-2xl bg-night/95 px-3.5 py-2.5 text-left shadow-card backdrop-blur-[16px] [box-shadow:inset_0_0_0_1px_rgba(255,236,220,.12),0_14px_40px_-12px_rgba(0,0,0,.7)]"
          >
            {sent.crush
              ? <StarFour size={17} weight="fill" className="mt-px shrink-0 text-ember-300" />
              : <CheckCircle size={17} weight="fill" className="mt-px shrink-0 text-mint" />}
            <span className="min-w-0 text-[13px] leading-snug text-dusk-200">
              <span className="font-semibold text-cream">{sent.crush ? `Secret crush on ${sent.name} saved` : `Your yes to ${sent.name} is in`}</span>
              <br />
              {sent.crush ? 'They’ll never know — unless they say yes to you too.' : 'It’s a match only if they swipe right on you too.'}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** "How matching works": shown after a student's first yes, and from the info button on Discover. */
export function HowMatchingSheet({ open, onClose, name, crush }: { open: boolean; onClose: () => void; name?: string; crush?: boolean }) {
  return (
    <Sheet open={open} onClose={onClose}>
      <div className="flex flex-col items-center text-center">
        {/* the logo's two rings, not yet overlapping: one yes is in, the other is still to come */}
        <div className="relative mb-4 mt-1 h-[92px] w-[170px]">
          <span className="absolute left-[14px] top-[6px] grid h-[80px] w-[80px] place-items-center rounded-full bg-ember/10 shadow-[inset_0_0_0_3px_#FF6B5B,0_0_26px_-6px_#FF6B5B]" style={{ animation: 'pop .5s both' }}>
            <CheckCircle size={30} weight="fill" className="text-ember" />
          </span>
          <span className="absolute right-[14px] top-[6px] grid h-[80px] w-[80px] place-items-center rounded-full border-2 border-dashed border-ember-200/45" style={{ animation: 'pop .5s .15s both' }}>
            <Hourglass size={26} className="text-ember-200/80" />
          </span>
        </div>
        <p className="text-[10px] uppercase tracking-[0.14em] text-ember-300">How matching works</p>
        <h2 className="mt-1.5 font-display text-[30px] leading-[1.05]">
          {name ? <>Your {crush ? 'crush' : 'yes'} is in.</> : <>It takes two yeses.</>}
        </h2>
        <p className="mt-2 max-w-[330px] text-[14px] leading-relaxed text-dusk-400">
          {name
            ? <>{name} {crush ? 'won’t know about your crush' : 'won’t be told you said yes'} — unless {name} swipes right on you too.</>
            : <>Swiping right is your yes. Nobody is told who said yes to them until it’s mutual.</>}
        </p>
      </div>
      <ol className="mt-5 space-y-2.5">
        <Step n={1} done title="You swipe right" body="Your yes is saved quietly. Swipe up instead for a secret crush." />
        <Step n={2} title={name ? `${name} swipes right on you` : 'They swipe right on you'} body="Whenever they come across you in Discover. Until then they wait in Chats → Pending." />
        <Step n={3} title="It’s a match" body="You both get the “It’s mutual” screen and a notification, and you can start chatting." icon={<BellRinging size={15} weight="fill" />} />
      </ol>
      <button className="btn-primary mt-6 h-12 w-full text-[15px]" onClick={onClose}>Got it, keep swiping</button>
    </Sheet>
  )
}

function Step({ n, title, body, done, icon }: { n: number; title: string; body: string; done?: boolean; icon?: React.ReactNode }) {
  return (
    <li className="flex gap-3 rounded-2xl bg-cream/[0.04] p-3 shadow-[inset_0_0_0_1px_rgba(255,236,220,.08)]">
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold ${done ? 'bg-ember-grad text-cocoa' : 'bg-cream/[0.06] text-ember-200 shadow-[inset_0_0_0_1px_rgba(255,183,159,.35)]'}`}>
        {done ? <CheckCircle size={15} weight="fill" /> : icon ?? n}
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold text-cream">{title}</span>
        <span className="block text-[13px] leading-snug text-dusk-400">{body}</span>
      </span>
    </li>
  )
}
