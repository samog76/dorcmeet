import { motion } from 'framer-motion'
import { ArrowLeft, BellRinging, CheckCircle, DeviceMobile, Lightning, Lock } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useInstallState } from '../hooks/useInstallState'
import { androidCanInstall, isAndroid, isIOS, justInstalled } from '../lib/install'
import { InstallSteps } from './InstallSheet'
import { LogoMark, Wordmark } from './Logo'

/** On phones, dorcmeet only runs from the Home Screen: this stands in for sign-in and the app in a phone browser. */
export function InstallGate() {
  // re-render when Chrome's install prompt arrives or the app gets installed
  useInstallState()
  const done = justInstalled()

  return (
    <div className="min-h-dvh bg-ink px-5 pb-[calc(var(--safe-bottom)+28px)] pt-[calc(var(--safe-top)+18px)]">
      <div className="mx-auto max-w-[420px]">
        <div className="flex items-center justify-between">
          <Link to="/" className="btn-icon" aria-label="Back to dorcmeet.com"><ArrowLeft size={18} /></Link>
          <span className="flex items-center gap-2"><LogoMark size={26} /><Wordmark /></span>
          <span className="w-10" />
        </div>

        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.2, 0.9, 0.2, 1] }} className="mt-8 text-center">
          <span className="mx-auto grid h-[72px] w-[72px] place-items-center rounded-[22px] bg-surface text-ember shadow-edge">
            {done ? <CheckCircle size={34} weight="fill" className="text-mint" /> : <DeviceMobile size={32} />}
          </span>
          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ember-300">{done ? 'Installed' : 'One step first'}</p>
          <h1 className="h-display mt-1.5 text-[38px] leading-[1.02]">{done ? 'Open it from your Home Screen' : 'Get the dorcmeet app'}</h1>
          <p className="mx-auto mt-2.5 max-w-[340px] text-[15px] leading-relaxed text-dusk-400">
            {done
              ? 'dorcmeet is on your Home Screen now. Close this tab and open it from there.'
              : 'On phones, dorcmeet runs from your Home Screen. No app store, no download — it takes about 10 seconds.'}
          </p>
        </motion.div>

        {!done && (
          <>
            <ul className="mt-6 grid gap-2">
              {[
                [<BellRinging key="b" size={17} weight="fill" />, 'Notifications for yeses, matches and messages'],
                [<Lightning key="l" size={17} weight="fill" />, 'Full screen, opens instantly'],
                [<Lock key="k" size={17} weight="fill" />, 'Pick a disguised Planner icon if you like'],
              ].map(([icon, text], i) => (
                <li key={i} className="flex items-center gap-3 rounded-2xl bg-cream/[0.04] px-3.5 py-2.5 text-[14px] text-dusk-200 shadow-[inset_0_0_0_1px_rgba(255,236,220,.07)]" style={{ animation: `rise .5s ${0.15 + i * 0.06}s both` }}>
                  <span className="text-ember">{icon}</span>{text}
                </li>
              ))}
            </ul>

            <div className="mt-6 rounded-card bg-surface p-4 shadow-edge">
              <InstallSteps />
            </div>

            <div className="mt-5 space-y-2 text-center text-[13px] leading-snug text-dusk-500">
              {isIOS && <p>Don’t see <b className="text-dusk-300">Add to Home Screen</b>? You may be in WhatsApp’s or Instagram’s browser: open <b className="text-dusk-300">dorcmeet.com</b> in Safari first.</p>}
              {isIOS && <p>You’ll sign in once inside the app, with your student email.</p>}
              {/* a shortcut from a browser that can't install opens straight back here, so don't send them to it */}
              <p>{isAndroid && !androidCanInstall ? 'On a laptop, dorcmeet works in any browser.' : 'Already added it? Open dorcmeet from your Home Screen. On a laptop, dorcmeet works in any browser.'}</p>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
