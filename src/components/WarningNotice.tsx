import { WarningCircle } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Warning } from '../hooks/useWarnings'

/** A warning from the dorcmeet team. It stays on screen until the student taps "I understand". */
export function WarningNotice({ warning, onAck }: { warning: Warning | null; onAck: (id: string) => void }) {
  return (
    <AnimatePresence>
      {warning && (
        <motion.div key={warning.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] grid place-items-center bg-ink/80 p-5 backdrop-blur-md" role="alertdialog" aria-modal="true" aria-labelledby="warn-title">
          <motion.div initial={{ y: 24, scale: 0.96 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 26 }} className="w-full max-w-[420px] rounded-[24px] bg-surface p-6 shadow-[inset_0_0_0_1px_rgba(255,181,71,.35),0_30px_80px_rgba(20,6,4,.7)]">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-gold/15 text-gold"><WarningCircle size={26} weight="fill" /></span>
            <p id="warn-title" className="mt-4 font-display text-[28px] leading-[1.05]">A warning from the dorcmeet team</p>
            {warning.reason && <p className="mt-2 text-xs uppercase tracking-[0.12em] text-gold">Reported: {warning.reason}</p>}
            <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-dusk-200">{warning.message}</p>
            <p className="mt-4 rounded-[14px] bg-cream/[0.04] p-3 text-[13px] leading-snug text-dusk-400">
              dorcmeet is for Babcock students to meet respectfully, with their real details. Repeated reports lead to suspension.
            </p>
            <button className="btn-primary mt-5 h-12 w-full text-[15px]" onClick={() => onAck(warning.id)}>I understand</button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
