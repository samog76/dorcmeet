import { AnimatePresence, motion } from 'framer-motion'
import { CaretDown, StarFour } from '@phosphor-icons/react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { Profile } from '../lib/types'
import { toneFor } from '../lib/util'
import { ProfileDetails } from './ProfileDetails'

interface Props {
  profile: Profile | null
  shared: string[]
  onClose: () => void
  onPass: () => void
  onCrush: () => void
  onLike: () => void
}

/** The full profile, opened from the top card: photo above, details rising in below. */
export function ProfileOverlay({ profile, shared, onClose, onPass, onCrush, onLike }: Props) {
  useEffect(() => {
    if (!profile) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.documentElement.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.documentElement.style.overflow = ''
    }
  }, [profile, onClose])

  return createPortal(
    <AnimatePresence>
      {profile && (
        <motion.div
          key={profile.id}
          role="dialog"
          aria-modal
          aria-label={profile.first_name || profile.alias}
          className="fixed inset-0 z-[60] flex flex-col bg-ink"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 60, transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
          transition={{ duration: 0.45, ease: [0.2, 0.9, 0.2, 1] }}
        >
          <div className="relative h-[46%] shrink-0 overflow-hidden" style={{ background: toneFor(profile.id) }}>
            {profile.photos.length > 0 ? (
              <div className="scrollbar-none flex h-full snap-x snap-mandatory overflow-x-auto">
                {profile.photos.map((src) => (
                  <img key={src} src={src} alt="" className={`h-full w-full shrink-0 snap-center object-cover ${profile.blur_photos ? 'scale-110 blur-2xl' : ''}`} />
                ))}
              </div>
            ) : (
              <span className="pointer-events-none absolute -bottom-10 -right-5 text-[300px] font-medium leading-none text-ember-100 opacity-[.12]">
                {(profile.first_name || profile.alias || '?')[0]}
              </span>
            )}
            <button
              onClick={onClose}
              className="absolute right-3.5 top-[calc(var(--safe-top)+14px)] grid h-[38px] w-[38px] place-items-center rounded-full bg-ink/50 shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)] backdrop-blur-[10px] transition active:scale-90"
              aria-label="Close"
            >
              <CaretDown size={18} />
            </button>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[90px] bg-gradient-to-b from-transparent to-ink" />
          </div>
          <div className="relative mx-auto -mt-[30px] min-h-0 w-full max-w-[560px] flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
            <ProfileDetails profile={profile} shared={shared} />
          </div>
          <div className="mx-auto grid w-full max-w-[560px] shrink-0 grid-cols-3 gap-2 px-5 pb-[calc(var(--safe-bottom)+28px)] pt-2.5" style={{ animation: 'rise .5s .4s both' }}>
            <button className="btn-ghost h-[46px]" onClick={onPass}>Not now</button>
            <button className="btn-ghost h-[46px] text-ember-300" onClick={onCrush}><StarFour size={16} weight="fill" /> Crush</button>
            <button className="btn-primary h-[46px] shadow-[0_0_24px_-8px_#FF6B5B]" onClick={onLike}>Connect</button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
