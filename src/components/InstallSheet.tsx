import { AnimatePresence, motion } from 'framer-motion'
import { Check, Copy, DotsThreeVertical, DownloadSimple, Export, PlusSquare, X } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { useToast } from '../context/ToastContext'
import { useInstallState } from '../hooks/useInstallState'
import {
  androidCanInstall, CHROME_INTENT, dismissInstall, getHomeIcon, inAppBrowser, installDismissedRecently, isAndroid, isIOS, promptInstall, setHomeIcon, type HomeIcon,
} from '../lib/install'

export function InstallSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { standalone } = useInstallState()

  return (
    <Sheet open={open} onClose={onClose} title={standalone ? 'You’re using the app' : 'Add to Home Screen'}>
      {standalone ? (
        <p className="flex items-center gap-2 text-mint"><Check size={18} /> dorcmeet is installed on this phone.</p>
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-mist">Opens full-screen like a normal app, loads faster, and lives on your home screen.</p>
          <InstallSteps onInstalled={onClose} />
        </div>
      )}
    </Sheet>
  )
}

/** Icon choice plus the install button or the steps for this phone's browser. */
export function InstallSteps({ onInstalled }: { onInstalled?: () => void }) {
  const toast = useToast()
  const { promptable } = useInstallState()
  const [icon, setIcon] = useState<HomeIcon>(getHomeIcon)

  const choose = (v: HomeIcon) => {
    setIcon(v)
    setHomeIcon(v)
  }

  const install = async () => {
    const ok = await promptInstall()
    if (ok) {
      toast('Installed — find it on your home screen', 'success')
      onInstalled?.()
    }
  }

  return (
    <div className="space-y-5">

    <div>
      <p className="label">Home screen icon</p>
      <div className="grid grid-cols-2 gap-3">
        {([
          ['dorcmeet', '/icons/icon-192.png', 'dorcmeet', 'The real thing'],
          ['planner', '/icons/planner-192.png', 'Planner', 'Disguised — opens to a study planner'],
        ] as const).map(([value, src, name, hint]) => (
          <button
            key={value}
            type="button"
            onClick={() => choose(value)}
            className={`flex flex-col items-center gap-2 rounded-3xl border p-4 text-center transition ${icon === value ? 'border-gold/60 bg-gold/10' : 'border-line bg-cream/[0.03] hover:bg-cream/[0.06]'}`}
          >
            <img src={src} alt="" className="h-16 w-16 rounded-[1.1rem] shadow-card" />
            <span className={`text-sm font-semibold ${icon === value ? 'text-gold' : ''}`}>{name}</span>
            <span className="text-xs leading-snug text-mist">{hint}</span>
          </button>
        ))}
      </div>
      {icon === 'planner' && (
        <p className="mt-2 text-xs text-mist">Opening the Planner icon shows a plain study planner. Press and hold its title to get into dorcmeet.</p>
      )}
    </div>

    {inAppBrowser ? (
      <div className="rounded-3xl border border-gold/30 bg-gold/10 p-4 text-sm">
        <p className="font-semibold text-gold">Open in {isIOS ? 'Safari' : 'Chrome'} first</p>
        <p className="mt-1 text-cream/80">This app’s built-in browser can’t install apps. Tap ⋯ and choose “Open in {isIOS ? 'Safari' : 'browser'}”, or copy the link.</p>
        <button
          className="btn-ghost mt-3 w-full"
          onClick={() => navigator.clipboard?.writeText('https://dorcmeet.com').then(() => toast('Link copied', 'success'))}
        >
          <Copy size={16} /> Copy dorcmeet.com
        </button>
      </div>
    ) : isAndroid && !androidCanInstall ? (
      <div className="rounded-3xl border border-gold/30 bg-gold/10 p-4 text-sm">
        <p className="font-semibold text-gold">Open dorcmeet in Chrome</p>
        <p className="mt-1 text-cream/80">This browser can only add a shortcut that opens back here. Chrome installs dorcmeet as a real app — tap below, then tap <b>Install</b> in Chrome.</p>
        <a href={CHROME_INTENT} className="btn-primary mt-3 w-full py-3.5 text-base">
          <DownloadSimple size={18} /> Open in Chrome
        </a>
        <button
          className="btn-ghost mt-2 w-full"
          onClick={() => navigator.clipboard?.writeText('https://dorcmeet.com').then(() => toast('Link copied — paste it in Chrome', 'success'))}
        >
          <Copy size={16} /> Copy dorcmeet.com
        </button>
        <p className="mt-2 text-xs text-cream/60">Added a shortcut already? Delete it from your Home Screen, then add dorcmeet from Chrome.</p>
      </div>
    ) : promptable ? (
      <motion.button whileTap={{ scale: 0.97 }} className="btn-primary w-full py-4 text-base" onClick={install}>
        <DownloadSimple size={18} /> Install dorcmeet
      </motion.button>
    ) : isIOS ? (
      <ol className="space-y-3">
        <Step n={1} icon={<Export size={18} />}>Tap the <b>Share</b> button {/CriOS|EdgiOS|FxiOS/.test(navigator.userAgent) ? 'in the address bar' : 'in Safari’s toolbar'}</Step>
        <Step n={2} icon={<PlusSquare size={18} />}>Scroll down and tap <b>Add to Home Screen</b></Step>
        <Step n={3} icon={<Check size={18} />}>Tap <b>Add</b> in the top corner</Step>
      </ol>
    ) : (
      <ol className="space-y-3">
        <Step n={1} icon={<DotsThreeVertical size={18} />}>Open your browser’s <b>menu</b> (⋮)</Step>
        <Step n={2} icon={<DownloadSimple size={18} />}>Tap <b>{isAndroid ? 'Add to Home screen' : 'Install dorcmeet'}</b></Step>
        <Step n={3} icon={<Check size={18} />}>Confirm with <b>Install</b> or <b>Add</b></Step>
      </ol>
    )}
    </div>
  )
}

function Step({ n, icon, children }: { n: number; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <motion.li initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: n * 0.08 }} className="flex items-center gap-3 rounded-2xl border border-line bg-cream/[0.03] p-3 text-sm">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold">{icon}</span>
      <span><span className="mr-1 text-mist">{n}.</span>{children}</span>
    </motion.li>
  )
}

/** Gentle, dismissible nudge shown above the bottom nav on phones that can install. */
export function InstallBanner() {
  const { standalone, promptable } = useInstallState()
  const [visible, setVisible] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (standalone || installDismissedRecently() || !(promptable || isIOS || isAndroid)) return
    const t = setTimeout(() => setVisible(true), 12000)
    return () => clearTimeout(t)
  }, [standalone, promptable])

  const close = () => {
    dismissInstall()
    setVisible(false)
  }

  return (
    <>
      <AnimatePresence>
        {visible && !standalone && (
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="fixed inset-x-3 bottom-[calc(var(--safe-bottom)+92px)] z-40 lg:hidden"
          >
            <div className="glass mx-auto flex max-w-md items-center gap-3 rounded-3xl bg-night/90 p-3 shadow-card">
              <img src={getHomeIcon() === 'planner' ? '/icons/planner-192.png' : '/icons/icon-192.png'} alt="" className="h-11 w-11 rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Get the dorcmeet app</p>
                <p className="truncate text-xs text-mist">Add it to your home screen — no app store needed</p>
              </div>
              <button className="btn-primary px-3.5 py-2 text-sm" onClick={() => setOpen(true)}>Add</button>
              <button className="grid h-8 w-8 place-items-center rounded-full text-mist" onClick={close} aria-label="Not now"><X size={16} /></button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <InstallSheet open={open} onClose={() => { setOpen(false); close() }} />
    </>
  )
}
