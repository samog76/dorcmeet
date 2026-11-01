import { AnimatePresence, motion } from 'framer-motion'
import { Prohibit, WarningCircle, X } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { adminApi, type AdminReport } from '../../lib/admin'
import { ago, hueFor } from '../../lib/util'
import { useToast } from '../../context/ToastContext'
import { Empty } from '../../components/Empty'
import { Spinner } from '../../components/Spinner'
import { UserSheet } from './UserSheet'
import { WarnSheet } from './WarnSheet'

const TABS = [
  { id: 'open', label: 'Open' },
  { id: 'actioned', label: 'Actioned' },
  { id: 'dismissed', label: 'Dismissed' },
  { id: 'all', label: 'All' },
]

export function Mini({ id, name, photo }: { id: string; name: string | null; photo: string | null }) {
  const h = hueFor(id)
  return photo ? (
    <img src={photo} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full font-display text-lg" style={{ background: `linear-gradient(135deg, hsl(${h} 70% 55%), hsl(${(h + 50) % 360} 70% 40%))` }}>
      {(name || '?')[0].toUpperCase()}
    </span>
  )
}

export default function Reports() {
  const toast = useToast()
  const [status, setStatus] = useState('open')
  const [rows, setRows] = useState<AdminReport[] | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [viewing, setViewing] = useState<{ id: string; email: string } | null>(null)
  const [warning, setWarning] = useState<AdminReport | null>(null)
  const [warned, setWarned] = useState<Map<string, { count: number; last: string }>>(new Map())

  const load = useCallback(() => {
    adminApi.reports(status).then((rs) => {
      setRows(rs)
      adminApi.warnings([...new Set(rs.map((r) => r.reported_id))]).then(setWarned).catch(() => {})
    }).catch((e) => toast(e.message, 'error'))
  }, [status, toast])
  useEffect(() => {
    setRows(null)
    load()
  }, [load])

  const act = async (r: AdminReport, outcome: 'dismissed' | 'actioned', suspend = false) => {
    const note = notes[r.id]?.trim() ?? ''
    try {
      if (suspend) {
        if (!confirm(`Suspend ${r.reported_name || r.reported_email}? They'll be signed out and hidden from everyone.`)) return
        await adminApi.setSuspended(r.reported_id, true, note || `Report: ${r.reason}`)
      }
      await adminApi.resolveReport(r.id, outcome, note)
      toast(suspend ? 'User suspended and report closed' : outcome === 'dismissed' ? 'Report dismissed' : 'Report closed', 'success')
      load()
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  return (
    <div>
      <h1 className="h-display text-4xl sm:text-5xl">Reports</h1>
      <p className="text-sm text-mist">Reports come from “Block & report” in chats. Reporters stay anonymous to the person they reported.</p>

      <div className="glass mt-6 inline-flex rounded-2xl p-1">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setStatus(t.id)} className="relative rounded-xl px-4 py-2 text-sm font-semibold">
            {status === t.id && <motion.span layoutId="report-tab" className="absolute inset-0 rounded-xl bg-cream/10" />}
            <span className={`relative ${status === t.id ? 'text-cream' : 'text-mist'}`}>{t.label}</span>
          </button>
        ))}
      </div>

      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty emoji="🕊️" title={status === 'open' ? 'All clear' : 'Nothing here'} body={status === 'open' ? 'No open reports right now.' : 'No reports in this list.'} />
      ) : (
        <div className="mt-6 space-y-3">
          <AnimatePresence>
            {rows.map((r, i) => (
              <motion.article key={r.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ delay: Math.min(i, 6) * 0.04 }} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="chip border-ember/30 bg-ember/10 text-ember">{r.reason}</span>
                    {r.reports_against > 1 && <span className="chip border-gold/30 bg-gold/10 text-gold">{r.reports_against} reports on this person</span>}
                    {r.reported_suspended && <span className="chip"><Prohibit size={13} /> Already suspended</span>}
                    {!!warned.get(r.reported_id) && <span className="chip border-gold/30 bg-gold/10 text-gold"><WarningCircle size={13} /> Warned {warned.get(r.reported_id)!.count}×, last {ago(warned.get(r.reported_id)!.last)}</span>}
                  </div>
                  <span className="text-xs text-mist">{ago(r.created_at)} · {r.status}</span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {[
                    { role: 'Reported', id: r.reported_id, name: r.reported_name, email: r.reported_email, photo: r.reported_photo },
                    { role: 'Reported by', id: r.reporter_id, name: r.reporter_name, email: r.reporter_email, photo: r.reporter_photo },
                  ].map((u) => (
                    <button key={u.role} onClick={() => setViewing({ id: u.id, email: u.email })} className="flex items-center gap-3 rounded-2xl border border-line bg-cream/[0.03] p-3 text-left hover:bg-cream/[0.06]">
                      <Mini id={u.id} name={u.name} photo={u.photo} />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mist">{u.role}</p>
                        <p className="truncate font-semibold">{u.name || 'No name yet'}</p>
                        <p className="truncate text-xs text-mist">{u.email}</p>
                      </div>
                    </button>
                  ))}
                </div>
                {r.details && <p className="mt-3 text-sm text-cream/85">“{r.details}”</p>}

                {r.status === 'open' ? (
                  <div className="mt-4">
                    <input className="input" placeholder="Note (optional, saved to audit log)" value={notes[r.id] ?? ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} maxLength={200} />
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      <button className="btn-ghost" onClick={() => act(r, 'dismissed')}><X size={16} /> Dismiss</button>
                      <button className="btn border border-gold/40 bg-gold/15 text-gold hover:bg-gold/25" disabled={r.reported_suspended} onClick={() => setWarning(r)}><WarningCircle size={16} /> Warn user</button>
                      <button className="btn border border-ember/40 bg-ember/15 text-ember hover:bg-ember/25" disabled={r.reported_suspended} onClick={() => act(r, 'actioned', true)}>
                        <Prohibit size={16} /> Suspend user
                      </button>
                    </div>
                  </div>
                ) : (
                  r.admin_note && <p className="mt-3 text-sm text-mist">Admin note: {r.admin_note}</p>
                )}
              </motion.article>
            ))}
          </AnimatePresence>
        </div>
      )}

      <WarnSheet
        open={!!warning}
        name={warning?.reported_name || 'this student'}
        reason={warning?.reason}
        previous={warning ? warned.get(warning.reported_id)?.count ?? 0 : 0}
        onClose={() => setWarning(null)}
        onSend={async (message) => {
          if (!warning) return
          try {
            await adminApi.warn(warning.reported_id, message, warning.reason, warning.id)
            toast('Warning sent. They’ll see it next time they open dorcmeet.', 'success')
            setWarning(null)
            load()
          } catch (e) {
            toast((e as Error).message, 'error')
          }
        }}
      />

      <UserSheet userId={viewing?.id ?? null} email={viewing?.email} onClose={() => setViewing(null)} onChanged={load} />
    </div>
  )
}
