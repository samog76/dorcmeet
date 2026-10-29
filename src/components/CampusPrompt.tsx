import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useDiscreet } from '../context/DiscreetContext'
import { CAMPUSES, hallsFor, type CampusId } from '../lib/campus'
import { CampusPicker } from './ProfileForm'
import { Sheet } from './Sheet'

const KEY = 'dm.campus.later'
const SNOOZE_MS = 3 * 86400_000

/**
 * Accounts made before onboarding asked "main or Iperu?" get asked once, a moment after opening the app.
 * "Later" waits three days on this device; answering stores it on the profile, so it never shows again.
 */
export function CampusPrompt() {
  const { profile, updateProfile } = useAuth()
  const { hidden } = useDiscreet()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [pick, setPick] = useState<CampusId | null>(null)
  const [busy, setBusy] = useState(false)
  const needed = !!profile?.onboarded && !profile.campus

  useEffect(() => {
    if (!needed) return
    let snoozed = false
    try {
      snoozed = Date.now() - Number(localStorage.getItem(KEY) || 0) < SNOOZE_MS
    } catch {
      /* private mode: just ask */
    }
    if (snoozed) return
    const t = setTimeout(() => setOpen(true), 1400)
    return () => clearTimeout(t)
  }, [needed])

  const later = () => {
    setOpen(false)
    try {
      localStorage.setItem(KEY, String(Date.now()))
    } catch {
      /* ignore */
    }
  }

  const save = async () => {
    if (!pick || !profile) return
    setBusy(true)
    // a hall from the other campus no longer fits, so it's cleared rather than kept wrong
    const hall = profile.hall && !hallsFor(pick, profile.gender).includes(profile.hall) ? null : profile.hall
    const { error } = await updateProfile({ campus: pick, hall })
    setBusy(false)
    if (error) return toast(error, 'error')
    setOpen(false)
    toast(`Got it — ${CAMPUSES[pick].name}. The map opens there now.`, 'success')
  }

  return (
    <Sheet open={open && needed && !hidden} onClose={later} title="Which campus are you on?">
      <p className="-mt-1 mb-4 text-sm text-dusk-400">
        Babcock now has two campuses on dorcmeet. We use this to open the map on your campus and show the right halls.
      </p>
      <CampusPicker value={pick} onPick={setPick} />
      <div className="mt-5 grid grid-cols-[auto_1fr] gap-2">
        <button className="btn-ghost h-11 px-4" onClick={later}>Later</button>
        <button className="btn-primary h-11" disabled={!pick || busy} onClick={save}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-dusk-600">You can change it anytime in Me → Edit.</p>
    </Sheet>
  )
}
