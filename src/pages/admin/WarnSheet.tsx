import { WarningCircle } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Sheet } from '../../components/Sheet'

const template = (reason: string) =>
  `We received a report about you${reason ? ` (${reason.toLowerCase()})` : ''}. Please keep dorcmeet respectful and honest: use your real details and treat people kindly. Another report could lead to your account being suspended.`

/** Write the warning a student will see (and must acknowledge) the next time they open dorcmeet. */
export function WarnSheet({ open, name, reason = '', previous = 0, onClose, onSend }: { open: boolean; name: string; reason?: string; previous?: number; onClose: () => void; onSend: (message: string) => Promise<void> }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setMessage(template(reason))
  }, [open, reason])

  return (
    <Sheet open={open} onClose={onClose} title={`Warn ${name}`}>
      <p className="mb-3 text-sm text-mist">
        They’ll see this the next time they open dorcmeet and have to tap “I understand”. It’s recorded in the audit log.
        {previous > 0 && <span className="mt-2 flex items-center gap-1.5 text-gold"><WarningCircle size={15} weight="fill" /> Already warned {previous} {previous === 1 ? 'time' : 'times'}. Consider suspending instead.</span>}
      </p>
      <textarea className="input min-h-[140px] py-3" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} />
      <p className="mt-1 text-right text-[11px] text-dusk-500">{message.length}/1000</p>
      <button
        className="btn mt-2 h-12 w-full border border-gold/40 bg-gold/15 text-[15px] text-gold hover:bg-gold/25"
        disabled={busy || !message.trim()}
        onClick={async () => {
          setBusy(true)
          await onSend(message.trim())
          setBusy(false)
        }}
      >
        <WarningCircle size={18} /> {busy ? 'Sending…' : 'Send warning'}
      </button>
    </Sheet>
  )
}
