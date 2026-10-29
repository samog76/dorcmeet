import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion'
import { X } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { EASE_OUT, spring } from '../lib/motion'

interface Props {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  wide?: boolean
}

const DESKTOP = '(min-width: 640px)'

function useDesktop() {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches)
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP)
    const on = () => setDesktop(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return desktop
}

// sheets can stack (menu -> profile), so the page stays locked until the last one closes
let locks = 0
function lockScroll() {
  if (locks++ === 0) document.documentElement.style.overflow = 'hidden'
  return () => {
    if (--locks === 0) document.documentElement.style.overflow = ''
  }
}

/** Bottom sheet on phones, centred dialog on larger screens. */
export function Sheet({ open, onClose, title, children, wide }: Props) {
  const controls = useDragControls()
  const desktop = useDesktop()
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    if (!open) return
    const unlock = lockScroll()
    // move focus into the sheet for keyboard and screen-reader users, and give it back on close
    const before = document.activeElement as HTMLElement | null
    panel.current?.focus({ preventScroll: true })
    return () => {
      unlock()
      before?.focus?.({ preventScroll: true })
    }
  }, [open])

  const onDragEnd = (_: unknown, i: PanInfo) => {
    if (i.offset.y > 110 || i.velocity.y > 600) onClose()
  }

  const motionProps = desktop
    ? {
        initial: { opacity: 0, scale: 0.96, y: 12 },
        animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.16, ease: EASE_OUT } },
        transition: { duration: 0.24, ease: EASE_OUT },
      }
    : {
        initial: { y: '100%' },
        animate: { y: 0 },
        exit: { y: '100%', transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } },
        transition: spring.sheet,
      }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal>
          <motion.div
            className="absolute inset-0 bg-dusk-900/60 backdrop-blur-[4px]"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
          />
          <motion.div
            ref={panel}
            tabIndex={-1}
            className={`relative z-10 max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-card bg-surface px-5 pb-[calc(var(--safe-bottom)+28px)] pt-2.5 shadow-[0_-20px_60px_rgba(20,6,4,.5),inset_0_1px_0_rgba(255,236,220,.06)] outline-none focus-visible:outline-none sm:rounded-card sm:p-6 sm:shadow-card ${
              wide ? 'sm:max-w-2xl' : 'sm:max-w-md'
            }`}
            {...motionProps}
            drag={desktop ? false : 'y'}
            dragControls={controls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            {/* the handle and title row are the drag zone, so scrolling the body never drags the sheet */}
            <div className="touch-none sm:touch-auto" onPointerDown={(e) => !desktop && controls.start(e)}>
              <div className="flex cursor-grab justify-center pb-3.5 active:cursor-grabbing sm:hidden">
                <div className="h-1 w-9 rounded-sm bg-dusk-700" />
              </div>
              {title && (
                <div className="mb-3 flex items-center justify-between gap-4">
                  <h2 className="font-display text-[28px] font-normal leading-[1.02] tracking-[-0.01em]">{title}</h2>
                  <button
                    onClick={onClose}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-cream/[0.06] text-dusk-400 transition hover:bg-cream/10 hover:text-cream"
                    aria-label="Close"
                  >
                    <X size={18} />
                  </button>
                </div>
              )}
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
