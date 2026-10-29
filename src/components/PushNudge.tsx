import { AnimatePresence, motion } from 'framer-motion'
import { Bell, X } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { enablePush, pushState, type PushState } from '../lib/push'
import { InstallSheet } from './InstallSheet'

const KEY = 'dm.push.nudge'

/** One-line prompt at the top of Chats until notifications are on (or dismissed for two weeks). */
export function PushNudge() {
  const [state, setState] = useState<PushState | null>(null)
  const [hidden, setHidden] = useState(() => {
    try {
      return Date.now() - Number(localStorage.getItem(KEY) || 0) < 14 * 86400_000
    } catch {
      return false
    }
  })
  const [installOpen, setInstallOpen] = useState(false)

  useEffect(() => {
    pushState().then(setState)
  }, [])

  const dismiss = () => {
    setHidden(true)
    try {
      localStorage.setItem(KEY, String(Date.now()))
    } catch {
      /* ignore */
    }
  }

  const show = !hidden && (state === 'off' || state === 'needs-install')

  return (
    <>
      <AnimatePresence>
        {show && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginTop: 0 }} className="mt-4 overflow-hidden">
            <div className="flex items-center gap-3 rounded-3xl border border-ember/30 bg-ember/10 p-3 pl-4">
              <Bell size={18} className="shrink-0 text-ember" />
              <p className="min-w-0 flex-1 text-sm">
                {state === 'needs-install' ? 'Add dorcmeet to your Home Screen to get message notifications.' : 'Don’t miss a message — turn on notifications.'}
              </p>
              <button
                className="btn-primary shrink-0 px-3.5 py-2 text-sm"
                onClick={async () => {
                  if (state === 'needs-install') return setInstallOpen(true)
                  const s = await enablePush().catch(() => 'off' as PushState)
                  setState(s)
                  if (s === 'on' || s === 'denied') dismiss()
                }}
              >
                {state === 'needs-install' ? 'How' : 'Turn on'}
              </button>
              <button className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-mist" onClick={dismiss} aria-label="Not now"><X size={16} /></button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
    </>
  )
}
