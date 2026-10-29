import { ArrowCounterClockwise, Prohibit, SealCheck, ShieldCheck } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Profile } from '../../lib/types'
import { adminApi } from '../../lib/admin'
import { ago } from '../../lib/util'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import { Sheet } from '../../components/Sheet'
import { ProfileDetails } from '../../components/ProfileDetails'
import { Spinner } from '../../components/Spinner'

/** Full profile + moderation controls for one user. */
export function UserSheet({ userId, email, onClose, onChanged }: { userId: string | null; email?: string; onClose: () => void; onChanged: () => void }) {
  const { session } = useAuth()
  const toast = useToast()
  const [p, setP] = useState<Profile | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    if (!userId) return
    setP(null)
    setNote('')
    supabase.from('profiles').select('*').eq('id', userId).single().then(({ data }) => setP(data as Profile))
    supabase.from('admins').select('user_id').eq('user_id', userId).maybeSingle().then(({ data }) => setIsAdmin(!!data))
  }, [userId])

  const setSuspended = async (value: boolean) => {
    if (!p) return
    if (value && !confirm(`Suspend ${p.first_name || 'this user'}? They'll be signed out and hidden from everyone.`)) return
    setBusy(true)
    try {
      await adminApi.setSuspended(p.id, value, note.trim())
      toast(value ? 'Account suspended' : 'Account restored', 'success')
      setP({ ...p, suspended: value })
      onChanged()
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    setBusy(false)
  }

  return (
    <Sheet open={!!userId} onClose={onClose} wide>
      {!p ? (
        <Spinner />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {p.suspended && <span className="chip border-ember/40 bg-ember/10 text-ember"><Prohibit size={13} /> Suspended</span>}
            {isAdmin && <span className="chip border-gold/40 bg-gold/10 text-gold"><ShieldCheck size={13} /> Admin</span>}
            {p.verified && <span className="chip border-gold/35 bg-gold/15 text-gold"><SealCheck size={13} /> Babcock email</span>}
            {!p.onboarded && <span className="chip">Setup not finished</span>}
            <span className="chip">Joined {ago(p.created_at)}</span>
            <span className="chip">Last seen {ago(p.last_seen)}</span>
          </div>
          {email && <p className="break-all text-sm text-mist">{email}</p>}
          {p.photos.length > 0 && (
            <div className="scrollbar-none -mx-5 flex snap-x gap-3 overflow-x-auto px-5">
              {p.photos.map((src) => (
                <img key={src} src={src} alt="" className="aspect-[3/4] w-40 shrink-0 snap-start rounded-2xl object-cover" />
              ))}
            </div>
          )}
          <ProfileDetails profile={p} />

          {p.id !== session?.user.id && (
            <div className="rounded-3xl border border-line bg-cream/[0.03] p-4">
              <p className="font-semibold">Moderation</p>
              <p className="mt-1 text-sm text-mist">
                {p.suspended
                  ? 'This account is suspended: signed out, hidden from Discover, and unable to message or host.'
                  : 'Suspending signs them out immediately, blocks sign-in, and hides them from everyone.'}
              </p>
              <input className="input mt-3" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the audit log (optional)" maxLength={200} />
              {p.suspended ? (
                <button className="btn-ghost mt-3 w-full" disabled={busy} onClick={() => setSuspended(false)}>
                  <ArrowCounterClockwise size={16} /> Restore account
                </button>
              ) : (
                <button className="btn mt-3 w-full border border-ember/40 bg-ember/15 text-ember hover:bg-ember/25" disabled={busy || isAdmin} onClick={() => setSuspended(true)}>
                  <Prohibit size={16} /> {isAdmin ? 'Admins can’t be suspended' : 'Suspend account'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}
