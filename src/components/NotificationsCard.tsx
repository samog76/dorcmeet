import { motion } from 'framer-motion'
import { Bell, BellSlash, DeviceMobile, PaperPlaneRight } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { disablePush, enablePush, pushState, sendTestPush, showPreviews, syncPush, type PushState } from '../lib/push'
import { useToast } from '../context/ToastContext'
import { Switch } from './Switch'
import { InstallSheet } from './InstallSheet'

/** Notification settings (Me → Settings): yeses, matches, messages and calls. */
export function NotificationsCard() {
  const toast = useToast()
  const [state, setState] = useState<PushState | null>(null)
  const [previews, setPreviews] = useState(showPreviews)
  const [busy, setBusy] = useState(false)
  const [installOpen, setInstallOpen] = useState(false)

  useEffect(() => {
    pushState().then(setState)
  }, [])

  const toggle = async (on: boolean) => {
    setBusy(true)
    try {
      if (on) {
        const s = await enablePush()
        setState(s)
        if (s === 'on') toast('Notifications on — we’ll tell you about yeses, matches and messages', 'success')
        if (s === 'denied') toast('Notifications are blocked for dorcmeet in your browser settings', 'error')
      } else {
        await disablePush()
        setState('off')
      }
    } catch {
      toast('Couldn’t change notifications. Try again.', 'error')
    }
    setBusy(false)
  }

  const test = async () => {
    setBusy(true)
    const r = await sendTestPush()
    setBusy(false)
    if (r === 'sent') toast('Test sent — it should pop up in a few seconds', 'success')
    else if (r === 'wait') toast('Give it a few seconds before sending another', 'error')
    else if (r === 'none') toast('This device isn’t registered yet — turn notifications off and on again', 'error')
    else toast('Couldn’t send a test right now. Try again.', 'error')
  }

  if (!state) return null

  return (
    <div className="rounded-card bg-surface p-4">
      <div className="flex items-center gap-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-ember/10 text-ember shadow-[inset_0_0_0_1px_#5E2620]">
          {state === 'on' ? <Bell size={20} /> : <BellSlash size={20} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">Notifications</p>
          <p className="mt-0.5 text-[13px] text-dusk-500">
            {state === 'on' && 'On for this device.'}
            {state === 'off' && 'Know when someone says yes to you, when it’s a match, and about messages and calls.'}
            {state === 'denied' && 'Blocked — allow notifications for dorcmeet in your browser or phone settings.'}
            {state === 'unsupported' && 'This browser can’t show notifications.'}
            {state === 'needs-install' && 'On iPhone, add dorcmeet to your Home Screen first.'}
          </p>
        </div>
        {(state === 'on' || state === 'off') && <Switch checked={state === 'on'} onChange={(v) => !busy && toggle(v)} label="Notifications" />}
      </div>

      {state === 'needs-install' && (
        <button className="btn-ghost mt-4 w-full" onClick={() => setInstallOpen(true)}>
          <DeviceMobile size={16} /> Add to Home Screen
        </button>
      )}

      {state === 'on' && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-4 flex items-center gap-4 border-t border-line pt-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Show name & message</p>
            <p className="mt-0.5 text-xs text-mist">Off: notifications never show names or messages, so nothing private shows on your lock screen.</p>
          </div>
          <Switch
            checked={previews}
            onChange={(v) => {
              setPreviews(v)
              syncPush(v)
            }}
            label="Show name and message in notifications"
          />
        </motion.div>
      )}

      {state === 'on' && (
        <button className="btn-ghost mt-4 w-full text-sm" onClick={test} disabled={busy}>
          <PaperPlaneRight size={16} /> Send a test notification
        </button>
      )}
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
    </div>
  )
}
