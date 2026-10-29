import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

interface Toast { id: number; text: string; tone: 'info' | 'error' | 'success'; onClick?: () => void }
const Ctx = createContext<(text: string, tone?: Toast['tone'], onClick?: () => void) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((text: string, tone: Toast['tone'] = 'info', onClick?: () => void) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-2), { id, text, tone, onClick }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800)
  }, [])
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top)+12px)] z-[80] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.button
              key={t.id}
              layout
              onClick={() => {
                t.onClick?.()
                setToasts((all) => all.filter((x) => x.id !== t.id))
              }}
              initial={{ opacity: 0, y: -24, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              className={`pointer-events-auto max-w-sm rounded-2xl border px-4 py-3 text-left text-sm font-medium shadow-card backdrop-blur-xl ${
                t.tone === 'error'
                  ? 'border-ember/40 bg-ember/15 text-ember'
                  : t.tone === 'success'
                    ? 'border-mint/30 bg-mint/10 text-mint'
                    : 'border-line bg-card/90 text-cream'
              }`}
            >
              {t.text}
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}

export const useToast = () => useContext(Ctx)
