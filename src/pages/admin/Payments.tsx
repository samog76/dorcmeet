import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { naira } from '../../lib/plus'
import { PLAN_LABEL } from '../../lib/admin'
import { ago } from '../../lib/util'
import { Spinner } from '../../components/Spinner'
import { Empty } from '../../components/Empty'
import { Mini } from './Reports'

interface Row {
  reference: string
  plan_id: string | null
  amount_kobo: number
  status: 'pending' | 'success' | 'failed'
  paid_at: string | null
  created_at: string
  plus_until: string | null
  user_id: string
  first_name: string
  email: string
  photo: string | null
  by_admin: boolean
}

export default function Payments() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showPending, setShowPending] = useState(false)

  useEffect(() => {
    supabase.rpc('admin_payments', { p_limit: 200 }).then(({ data, error }) => {
      if (error) setError(error.message)
      else setRows((data ?? []) as Row[])
    })
  }, [])

  if (error) return <p className="text-ember">{error}</p>
  if (!rows) return <Spinner />

  const paid = rows.filter((r) => r.status === 'success')
  const shown = showPending ? rows : paid
  const total = paid.reduce((n, r) => n + r.amount_kobo, 0)

  return (
    <div>
      <h1 className="h-display text-4xl sm:text-5xl">Payments</h1>
      <p className="text-sm text-mist">dorcmeet Plus purchases through Paystack. Every payment is confirmed with Paystack before Plus is granted.</p>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mist">Revenue shown</p>
          <p className="h-display mt-2 text-4xl">{naira(total)}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mist">Paid</p>
          <p className="h-display mt-2 text-4xl">{paid.length}</p>
        </div>
        <div className="card col-span-2 p-5 sm:col-span-1">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mist">Started, not paid</p>
          <p className="h-display mt-2 text-4xl">{rows.length - paid.length}</p>
        </div>
      </div>

      <label className="mt-6 flex items-center gap-2 text-sm text-mist">
        <input type="checkbox" checked={showPending} onChange={(e) => setShowPending(e.target.checked)} className="accent-[#FFB547]" />
        Include checkouts that weren’t completed
      </label>

      {shown.length === 0 ? (
        <Empty emoji="💳" title="No payments yet" body="When students buy Plus, they’ll appear here." />
      ) : (
        <ul className="mt-4 space-y-2">
          {shown.map((r, i) => (
            <motion.li key={r.reference} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.03 }} className="card flex items-center gap-3 p-3">
              <Mini id={r.user_id} name={r.first_name} photo={r.photo} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{r.first_name || 'No name yet'} <span className="font-normal text-mist">· {PLAN_LABEL[r.plan_id ?? 'custom'] ?? r.plan_id}{r.by_admin ? ' · given by admin' : ''}</span></p>
                <p className="truncate text-xs text-mist">{r.email} · {r.reference}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold tabular-nums">{r.by_admin ? <span className="text-gold">Comp</span> : naira(r.amount_kobo)}</p>
                <p className={`text-xs ${r.status === 'success' ? 'text-mint' : 'text-mist'}`}>{r.status === 'success' ? `paid ${ago(r.paid_at!)}` : `${r.status} · ${ago(r.created_at)}`}</p>
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  )
}
