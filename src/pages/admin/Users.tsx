import { motion } from 'framer-motion'
import { ArrowsClockwise, CrownSimple, MagnifyingGlass, Prohibit, ShieldCheck, UserPlus, WarningCircle } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { PLAN_LABEL, adminApi, type AdminUser } from '../../lib/admin'
import { ago, isOnline, timeAgo } from '../../lib/util'
import { useToast } from '../../context/ToastContext'
import { Sheet } from '../../components/Sheet'
import { Spinner } from '../../components/Spinner'
import { Empty } from '../../components/Empty'
import { UserSheet } from './UserSheet'
import { Mini } from './Reports'

const FILTERS = [
  { id: 'all', label: 'Everyone' },
  { id: 'online', label: 'Online now' },
  { id: 'reported', label: 'Reported' },
  { id: 'suspended', label: 'Suspended' },
  { id: 'incomplete', label: 'Setup unfinished' },
  { id: 'admins', label: 'Admins' },
  { id: 'plus', label: 'Plus' },
  { id: 'free', label: 'Free' },
  { id: 'auto', label: 'Auto-renew' },
]

/** The plan a student is on, as a small tag: free, the pass they bought, or an admin-set one. */
export function PlanBadge({ plan, byAdmin, renew, until }: { plan: string; byAdmin?: boolean; renew?: string | null; until?: string | null }) {
  if (plan === 'free') return <span className="text-xs text-dusk-500">Free</span>
  const renewing = renew === 'active' || renew === 'attention'
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className="tag-gold gap-1 whitespace-nowrap px-2 py-0.5 text-[11px]">
        <CrownSimple size={11} weight="fill" /> {PLAN_LABEL[plan] ?? plan}
        {byAdmin && <span className="text-gold-200/70">· admin</span>}
      </span>
      <span className="flex items-center gap-1 text-[11px] text-dusk-500">
        {renew === 'attention' ? <WarningCircle size={11} className="text-ember" /> : renewing ? <ArrowsClockwise size={11} className="text-gold" /> : null}
        {renew === 'attention' ? 'renewal failed' : until && `${renewing ? 'renews' : 'until'} ${new Date(until).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}
      </span>
    </span>
  )
}

export default function Users() {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [rows, setRows] = useState<AdminUser[] | null>(null)
  const [more, setMore] = useState(false)
  const [viewing, setViewing] = useState<AdminUser | null>(null)
  const [granting, setGranting] = useState(false)
  const [grantEmail, setGrantEmail] = useState('')
  const debounce = useRef<ReturnType<typeof setTimeout>>()

  const load = useCallback(
    async (append = false) => {
      try {
        const offset = append ? rows?.length ?? 0 : 0
        const data = await adminApi.users(q.trim(), filter, offset)
        setRows((r) => (append && r ? [...r, ...data] : data))
        setMore((data[0]?.total ?? 0) > offset + data.length)
      } catch (e) {
        toast((e as Error).message, 'error')
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, filter, toast],
  )

  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current)
    debounce.current = setTimeout(() => load(), 250)
    return () => {
      if (debounce.current) clearTimeout(debounce.current)
    }
  }, [load])

  const grant = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await adminApi.grant(grantEmail)
      toast('Admin access granted', 'success')
      setGranting(false)
      setGrantEmail('')
      load()
    } catch (err) {
      toast((err as Error).message, 'error')
    }
  }

  const total = rows?.[0]?.total ?? 0

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="h-display text-4xl sm:text-5xl">Users</h1>
          <p className="text-sm text-mist">{rows ? `${total} ${total === 1 ? 'account' : 'accounts'}` : 'Loading…'}</p>
        </div>
        <button className="btn-ghost shrink-0 px-4 py-2 text-sm" onClick={() => setGranting(true)}><UserPlus size={16} /> <span className="hidden sm:inline">Add admin</span></button>
      </div>

      <div className="relative mt-6">
        <MagnifyingGlass size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mist" />
        <input className="input pl-11" placeholder="Search name, alias, email or course" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="scrollbar-none -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)} className={`chip relative shrink-0 ${filter === f.id ? 'text-cocoa' : ''}`}>
            {filter === f.id && <motion.span layoutId="user-filter" className="absolute inset-0 rounded-full bg-gold" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
            <span className="relative">{f.label}</span>
          </button>
        ))}
      </div>

      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty emoji="🔎" title="No one found" body="Try a different search or filter." />
      ) : (
        <>
          {/* desktop table */}
          <div className="card mt-5 hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-line text-left text-xs uppercase tracking-[0.12em] text-mist">
                <tr>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Course</th>
                  <th className="px-4 py-3 font-semibold">Plan</th>
                  <th className="px-4 py-3 font-semibold">Last seen</th>
                  <th className="px-4 py-3 text-right font-semibold">Connections</th>
                  <th className="px-4 py-3 text-right font-semibold">Reports</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u, i) => (
                  <motion.tr key={u.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 12) * 0.02 }} onClick={() => setViewing(u)} className="cursor-pointer border-b border-line/60 last:border-0 hover:bg-cream/[0.04]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Mini id={u.id} name={u.first_name} photo={u.photo} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{u.first_name || 'No name yet'} {u.is_admin && <ShieldCheck size={14} className="inline text-gold" />}</p>
                          <p className="truncate text-xs text-mist">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-mist">{[u.level && `${u.level}L`, u.department].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="px-4 py-3"><PlanBadge plan={u.plan} byAdmin={u.plan_by_admin} renew={u.renew_status} until={u.plus_until} /></td>
                    <td className="px-4 py-3">{isOnline(u) ? <span className="text-mint">Online</span> : <span className="text-mist">{ago(u.last_seen)}</span>}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{u.matches}</td>
                    <td className={`px-4 py-3 text-right tabular-nums ${u.reports_against ? 'font-semibold text-ember' : 'text-mist'}`}>{u.reports_against}</td>
                    <td className="px-4 py-3">
                      {u.suspended ? <span className="chip border-ember/30 bg-ember/10 py-1 text-xs text-ember"><Prohibit size={12} /> Suspended</span> : !u.onboarded ? <span className="chip py-1 text-xs">Setup</span> : <span className="chip py-1 text-xs text-mint">Active</span>}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* mobile cards */}
          <ul className="mt-5 space-y-2 md:hidden">
            {rows.map((u) => (
              <li key={u.id}>
                <button onClick={() => setViewing(u)} className="card flex w-full items-center gap-3 p-3 text-left">
                  <Mini id={u.id} name={u.first_name} photo={u.photo} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{u.first_name || 'No name yet'} {u.is_admin && <ShieldCheck size={14} className="inline text-gold" />}</p>
                    <p className="truncate text-xs text-mist">{u.email}</p>
                    {u.plan !== 'free' && <div className="mt-1"><PlanBadge plan={u.plan} byAdmin={u.plan_by_admin} renew={u.renew_status} /></div>}
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    {u.suspended ? <p className="font-semibold text-ember">Suspended</p> : isOnline(u) ? <p className="text-mint">Online</p> : <p className="text-mist">{timeAgo(u.last_seen)}</p>}
                    {u.reports_against > 0 && <p className="font-semibold text-ember">{u.reports_against} reports</p>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {more && <button className="btn-ghost mx-auto mt-4 flex" onClick={() => load(true)}>Load more</button>}
        </>
      )}

      <UserSheet userId={viewing?.id ?? null} email={viewing?.email} onClose={() => setViewing(null)} onChanged={() => load()} />

      <Sheet open={granting} onClose={() => setGranting(false)} title="Add an admin">
        <p className="mb-4 text-sm text-mist">They need a dorcmeet account first. Admins can see emails, suspend accounts and close reports — they can’t read messages.</p>
        <form onSubmit={grant} className="space-y-3">
          <input className="input" type="email" required value={grantEmail} onChange={(e) => setGrantEmail(e.target.value)} placeholder="name@student.babcock.edu.ng" />
          <button className="btn-primary w-full">Grant admin access</button>
        </form>
      </Sheet>
    </div>
  )
}
