import { ArrowCounterClockwise, ArrowsClockwise, CrownSimple, Prohibit, SealCheck, ShieldCheck, WarningCircle } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Profile } from '../../lib/types'
import { PLAN_LABEL, RENEW_LABEL, adminApi, type PlanChoice, type UserIp } from '../../lib/admin'
import { isPlus, naira } from '../../lib/plus'
import { ago } from '../../lib/util'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import { Sheet } from '../../components/Sheet'
import { ProfileDetails } from '../../components/ProfileDetails'
import { Spinner } from '../../components/Spinner'
import { WarnSheet } from './WarnSheet'

/** Full profile + moderation controls for one user. */
export function UserSheet({ userId, email, onClose, onChanged }: { userId: string | null; email?: string; onClose: () => void; onChanged: () => void }) {
  const { session } = useAuth()
  const toast = useToast()
  const [p, setP] = useState<Profile | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [warns, setWarns] = useState<{ count: number; last: string } | null>(null)
  const [warnOpen, setWarnOpen] = useState(false)

  useEffect(() => {
    if (!userId) return
    setP(null)
    setNote('')
    supabase.from('profiles').select('*').eq('id', userId).single().then(({ data }) => setP(data as Profile))
    supabase.from('admins').select('user_id').eq('user_id', userId).maybeSingle().then(({ data }) => setIsAdmin(!!data))
    setWarns(null)
    adminApi.warnings([userId]).then((m) => setWarns(m.get(userId) ?? null)).catch(() => {})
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

          <PlanPanel profile={p} onChanged={(until) => { setP({ ...p, plus_until: until }); onChanged() }} />

          <GenderPanel profile={p} onChanged={(gender) => { setP({ ...p, gender }); onChanged() }} />

          {p.id !== session?.user.id && <NetworkPanel profile={p} />}

          {p.id !== session?.user.id && (
            <div className="rounded-3xl border border-line bg-cream/[0.03] p-4">
              <p className="font-semibold">Moderation</p>
              <p className="mt-1 text-sm text-mist">
                {p.suspended
                  ? 'This account is suspended: signed out, hidden from Discover, and unable to message or host.'
                  : 'Suspending signs them out immediately, blocks sign-in, and hides them from everyone.'}
              </p>
              {warns && <p className="mt-2 flex items-center gap-1.5 text-sm text-gold"><WarningCircle size={15} weight="fill" /> Warned {warns.count} {warns.count === 1 ? 'time' : 'times'}, last {ago(warns.last)}</p>}
              {!p.suspended && !isAdmin && (
                <button className="btn mt-3 w-full border border-gold/40 bg-gold/15 text-gold hover:bg-gold/25" onClick={() => setWarnOpen(true)}>
                  <WarningCircle size={16} /> Send a warning
                </button>
              )}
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
      {p && (
        <WarnSheet
          open={warnOpen}
          name={p.first_name || 'this student'}
          previous={warns?.count ?? 0}
          onClose={() => setWarnOpen(false)}
          onSend={async (message) => {
            try {
              await adminApi.warn(p.id, message)
              toast('Warning sent. They’ll see it next time they open dorcmeet.', 'success')
              setWarnOpen(false)
              setWarns((w) => ({ count: (w?.count ?? 0) + 1, last: new Date().toISOString() }))
            } catch (e) {
              toast((e as Error).message, 'error')
            }
          }}
        />
      )}
    </Sheet>
  )
}

/** The networks this student signed in from; blocking one stops new sign-ups from it for a while. */
function NetworkPanel({ profile }: { profile: Profile }) {
  const toast = useToast()
  const [rows, setRows] = useState<UserIp[] | null>(null)
  const [days, setDays] = useState(7)
  const [busy, setBusy] = useState('')

  useEffect(() => {
    adminApi.userIps(profile.id).then(setRows).catch(() => setRows([]))
  }, [profile.id])

  const block = async (r: UserIp) => {
    const shared = r.other_emails > 0
    const warn = shared ? `\n\n${r.other_emails} other ${r.other_emails === 1 ? 'email has' : 'emails have'} signed in from this network. It may be shared Wi-Fi: blocking it stops all of them signing up or back in for ${days} days.` : ''
    if (!confirm(`Block ${r.ip} for ${days} days? Nobody can request a sign-in code from it until then.${warn}`)) return
    setBusy(r.ip)
    try {
      const until = await adminApi.blockIp(r.ip, days, profile.id)
      setRows((rs) => rs?.map((x) => (x.ip === r.ip ? { ...x, blocked_until: until } : x)) ?? null)
      toast('Network blocked', 'success')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    setBusy('')
  }

  const unblock = async (r: UserIp) => {
    setBusy(r.ip)
    try {
      await adminApi.unblockIp(r.ip, profile.id)
      setRows((rs) => rs?.map((x) => (x.ip === r.ip ? { ...x, blocked_until: null } : x)) ?? null)
      toast('Network unblocked', 'success')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    setBusy('')
  }

  return (
    <div className="rounded-3xl border border-line bg-cream/[0.03] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold">Networks</p>
        <select className="input h-9 w-auto py-0 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Block for">
          {[1, 7, 30, 90].map((d) => <option key={d} value={d} className="bg-night">Block for {d} {d === 1 ? 'day' : 'days'}</option>)}
        </select>
      </div>
      <p className="mt-1 text-sm text-mist">Where they requested sign-in codes (last 60 days). A blocked network can’t request new codes, so nobody can sign up or back in from it until the block ends. To stop this account, suspend it.</p>
      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <p className="mt-3 text-sm text-dusk-500">No sign-ins recorded.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((r) => (
            <li key={r.ip} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-cream/[0.03] px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm">{r.ip}</p>
                <p className="text-xs text-mist">
                  {r.uses}× · last {ago(r.last_used)}
                  {r.other_emails > 0 && <span className="text-gold"> · {r.other_emails} other {r.other_emails === 1 ? 'email' : 'emails'}, may be shared Wi-Fi</span>}
                </p>
                {r.blocked_until && <p className="text-xs text-ember">Blocked until {new Date(r.blocked_until).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</p>}
              </div>
              {r.blocked_until ? (
                <button className="btn-ghost h-9 px-3 text-xs" disabled={busy === r.ip} onClick={() => unblock(r)}>Unblock</button>
              ) : (
                <button className="btn h-9 border border-ember/40 bg-ember/15 px-3 text-xs text-ember hover:bg-ember/25" disabled={busy === r.ip} onClick={() => block(r)}>Block</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const GENDER_NAME = { male: 'Guy', female: 'Lady' } as const

/** Students can't change their gender after onboarding (matching is guys with ladies), so mistakes are fixed here. */
function GenderPanel({ profile, onChanged }: { profile: Profile; onChanged: (gender: 'male' | 'female') => void }) {
  const toast = useToast()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const change = async (gender: 'male' | 'female') => {
    if (gender === profile.gender) return
    const who = profile.first_name || 'this student'
    if (!confirm(`Change ${who} to ${GENDER_NAME[gender]}? They'll start seeing ${gender === 'male' ? 'ladies' : 'guys'} in Discover. Existing chats stay.`)) return
    setBusy(true)
    try {
      await adminApi.setGender(profile.id, gender, note.trim())
      toast(`${who} is now listed as a ${GENDER_NAME[gender]}`, 'success')
      setNote('')
      onChanged(gender)
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    setBusy(false)
  }

  return (
    <div className="rounded-3xl border border-line bg-cream/[0.03] p-4">
      <p className="font-semibold">Gender</p>
      <p className="mt-1 text-sm text-mist">
        Matching is guys with ladies, and students can’t change this themselves after setup. Fix a mistake here; it’s recorded in the log.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {(['male', 'female'] as const).map((g) => (
          <button
            key={g}
            type="button"
            disabled={busy}
            onClick={() => change(g)}
            className={`h-11 rounded-[14px] bg-surface text-sm font-medium transition ${profile.gender === g ? 'text-ember shadow-[inset_0_0_0_1px_#FF6B5B]' : 'text-cream shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)] hover:bg-cream/[0.06]'}`}
          >
            {GENDER_NAME[g]}
            {profile.gender === g && ' · current'}
          </button>
        ))}
      </div>
      <input className="input mt-3" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why? For the audit log (optional)" maxLength={200} />
    </div>
  )
}

interface PayRow { reference: string; plan_id: string | null; amount_kobo: number; status: string; paid_at: string | null; created_at: string; plus_until: string | null; granted_by: string | null }
interface SubRow { status: string; next_payment_at: string | null; card: string | null }

const CHOICES: { id: PlanChoice; label: string; hint: string }[] = [
  { id: 'free', label: 'Free', hint: 'Ends Plus now' },
  { id: 'weekly', label: '+ Week', hint: 'Adds 7 days' },
  { id: 'monthly', label: '+ Month', hint: 'Adds 30 days' },
  { id: 'custom', label: 'Custom', hint: 'Pick the end date' },
]
const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** What plan a student is on, their payment history, and a manual override. */
function PlanPanel({ profile, onChanged }: { profile: Profile; onChanged: (until: string | null) => void }) {
  const toast = useToast()
  const [pays, setPays] = useState<PayRow[] | null>(null)
  const [sub, setSub] = useState<SubRow | null>(null)
  const [choice, setChoice] = useState<PlanChoice>('monthly')
  const [date, setDate] = useState(() => new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const active = isPlus(profile)

  const load = () => {
    supabase.from('payments').select('reference, plan_id, amount_kobo, status, paid_at, created_at, plus_until, granted_by').eq('user_id', profile.id).eq('status', 'success').order('paid_at', { ascending: false }).limit(6).then(({ data }) => setPays((data ?? []) as PayRow[]))
    supabase.from('subscriptions').select('status, next_payment_at, card').eq('user_id', profile.id).maybeSingle().then(({ data }) => setSub(data as SubRow | null))
  }
  useEffect(load, [profile.id])

  const current = active ? (pays?.[0] ? PLAN_LABEL[pays[0].plan_id ?? 'custom'] ?? pays[0].plan_id : 'Plus') : 'Free'
  const renewing = sub && ['active', 'attention'].includes(sub.status)

  const apply = async () => {
    const until = choice === 'custom' ? new Date(`${date}T23:59:00`).toISOString() : null
    const what = choice === 'free' ? 'end their Plus now' : choice === 'custom' ? `give them Plus until ${fmt(until!)}` : `add ${choice === 'weekly' ? '7' : '30'} days of Plus`
    if (!confirm(`${profile.first_name || 'This student'}: ${what}?${choice === 'free' && renewing ? ' Their card auto-renew is still on — turn it off below too, or they’ll be charged again.' : ''}`)) return
    setBusy(true)
    try {
      const newUntil = await adminApi.setPlus(profile.id, choice, until, note.trim())
      toast(choice === 'free' ? 'Plus ended' : `Plus until ${fmt(newUntil!)}`, 'success')
      setNote('')
      onChanged(choice === 'free' ? new Date().toISOString() : newUntil)
      load()
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    setBusy(false)
  }

  const stopRenew = async () => {
    if (!confirm('Turn off their auto-renew? Paystack won’t charge their card again; Plus they’ve paid for stays.')) return
    setBusy(true)
    try {
      await adminApi.cancelRenew(profile.id)
      toast('Their auto-renew is off', 'success')
      load()
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    setBusy(false)
  }

  return (
    <div className="rounded-card bg-surface p-4 shadow-[inset_0_0_0_1px_rgba(255,236,220,.06)]">
      <div className="flex items-start gap-3">
        <CrownSimple size={22} weight={active ? 'fill' : 'regular'} className={`mt-0.5 shrink-0 ${active ? 'text-gold' : 'text-dusk-500'}`} />
        <div className="min-w-0 flex-1">
          <p className="font-medium">Plan: {current}</p>
          <p className="mt-0.5 text-[13px] text-dusk-500">
            {active ? `Plus until ${fmt(profile.plus_until!)}` : profile.plus_until ? `Plus ended ${fmt(profile.plus_until)}` : 'Never had Plus'}
            {pays?.[0]?.granted_by && active ? ' · set by an admin' : ''}
          </p>
          {sub && (
            <p className={`mt-1 flex items-center gap-1 text-[13px] ${sub.status === 'attention' ? 'text-ember-300' : 'text-dusk-400'}`}>
              <ArrowsClockwise size={13} /> {RENEW_LABEL[sub.status] ?? sub.status}
              {renewing && sub.next_payment_at ? ` · next charge ${fmt(sub.next_payment_at)}` : ''}{sub.card ? ` · ${sub.card}` : ''}
            </p>
          )}
        </div>
      </div>

      {pays && pays.length > 0 && (
        <ul className="mt-3 divide-y divide-cream/[0.06] text-[13px]">
          {pays.map((y) => (
            <li key={y.reference} className="flex items-center justify-between gap-3 py-1.5">
              <span className="truncate text-dusk-300">{PLAN_LABEL[y.plan_id ?? 'custom'] ?? y.plan_id}{y.granted_by ? ' · admin' : ''}</span>
              <span className="shrink-0 tabular-nums text-dusk-500">{y.granted_by ? 'comp' : naira(y.amount_kobo)} · {y.paid_at && fmt(y.paid_at)}</span>
            </li>
          ))}
        </ul>
      )}

      <p className="mb-2 mt-4 text-[10px] uppercase tracking-[0.12em] text-dusk-500">Change plan</p>
      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Change plan">
        {CHOICES.map((c) => (
          <button
            key={c.id}
            role="radio"
            aria-checked={choice === c.id}
            onClick={() => setChoice(c.id)}
            title={c.hint}
            className={`h-9 rounded-[12px] text-[13px] font-medium transition ${choice === c.id ? 'bg-ember-grad text-cocoa' : 'text-dusk-300 shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)] hover:bg-cream/[0.04]'}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-dusk-500">
        {CHOICES.find((c) => c.id === choice)!.hint}
        {(choice === 'weekly' || choice === 'monthly') && (active ? ', on top of their current Plus.' : ', starting now.')}
      </p>
      {choice === 'custom' && (
        <input type="date" className="input mt-2 h-10" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} aria-label="Plus ends on" />
      )}
      <input className="input mt-2 h-10" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason, for the audit log (optional)" maxLength={200} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-primary h-10 flex-1" disabled={busy} onClick={apply}>{busy ? 'Saving…' : 'Apply'}</button>
        {renewing && <button className="btn-ghost h-10 px-3.5 text-[13px] text-ember-300" disabled={busy} onClick={stopRenew}>Turn off their auto-renew</button>}
      </div>
      <p className="mt-2 text-[11px] text-dusk-600">Manual changes are free (₦0), show as “given by admin” in Payments, and go in the audit log.</p>
    </div>
  )
}
