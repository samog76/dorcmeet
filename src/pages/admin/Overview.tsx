import { animate, motion, useMotionValue, useTransform } from 'framer-motion'
import { ArrowsClockwise, Flag } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminApi, SERIES, type Overview as Data } from '../../lib/admin'
import { INTENTS } from '../../lib/campus'
import { naira } from '../../lib/plus'
import { Spinner } from '../../components/Spinner'
import { BarList, TrendChart } from './charts'

function Count({ value }: { value: number }) {
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => Math.round(v).toLocaleString())
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.9, ease: 'easeOut' })
    return () => c.stop()
  }, [mv, value])
  return <motion.span>{text}</motion.span>
}

function Tile({ label, value, sub, i }: { label: string; value: number; sub?: string; i: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="card p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mist">{label}</p>
      <p className="h-display mt-2 text-4xl tabular-nums"><Count value={value} /></p>
      {sub && <p className="mt-1 text-xs text-mist">{sub}</p>}
    </motion.div>
  )
}

const INTENT_LABELS = Object.fromEntries(INTENTS.map((i) => [i.id, `${i.emoji} ${i.short}`]))
const GENDER_LABELS: Record<string, string> = { male: 'Guys', female: 'Ladies', unset: 'Not set yet' }

export default function Overview() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [spin, setSpin] = useState(0)

  const load = useCallback(() => {
    setSpin((s) => s + 1)
    adminApi.overview().then(setData).catch((e) => setError(e.message))
  }, [])
  useEffect(load, [load])

  if (error) return <p className="text-ember">{error}</p>
  if (!data) return <Spinner label="Loading stats…" />

  const tiles = [
    { label: 'Students', value: data.users, sub: `${data.onboarded} finished setup` },
    { label: 'Active today', value: data.active_24h, sub: `${data.online_now} online now` },
    { label: 'New this week', value: data.new_7d },
    { label: 'Connections', value: data.matches },
    { label: 'Messages', value: data.messages, sub: `${data.messages_24h} in the last 24h` },
    { label: 'Upcoming hangouts', value: data.hangouts_upcoming },
    { label: 'Plus members', value: data.plus_active, sub: 'active right now' },
  ]

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="h-display text-4xl sm:text-5xl">Overview</h1>
          <p className="text-sm text-mist">Live numbers from the dorcmeet database. Message contents are never visible to admins.</p>
        </div>
        <motion.button onClick={load} className="btn-ghost shrink-0 px-4 py-2 text-sm" aria-label="Refresh">
          <motion.span key={spin} animate={{ rotate: 360 }} transition={{ duration: 0.6 }}><ArrowsClockwise size={16} /></motion.span>
          <span className="hidden sm:inline">Refresh</span>
        </motion.button>
      </div>

      {data.open_reports > 0 && (
        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}>
          <Link to="/admin/reports" className="mt-6 flex items-center gap-4 rounded-3xl border border-ember/30 bg-ember/10 p-4 hover:bg-ember/15">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-ember/20 text-ember"><Flag size={20} /></span>
            <div className="flex-1">
              <p className="font-semibold">{data.open_reports} open {data.open_reports === 1 ? 'report needs' : 'reports need'} review</p>
              <p className="text-sm text-mist">Review and act on them to keep campus safe.</p>
            </div>
            <span className="text-sm font-semibold text-ember">Review →</span>
          </Link>
        </motion.div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {tiles.map((t, i) => <Tile key={t.label} {...t} i={i} />)}
      </div>

      <Link to="/admin/payments" className="card mt-3 flex items-center justify-between gap-4 p-5 hover:bg-cream/[0.03]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mist">Plus revenue · last 30 days</p>
          <p className="h-display mt-2 text-4xl">{naira(data.revenue_30d_kobo)}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-mist">All time</p>
          <p className="font-semibold">{naira(data.revenue_kobo)}</p>
        </div>
      </Link>

      <div className="mt-4">
        <TrendChart
          title="Last 14 days"
          data={data.series}
          lines={[
            { key: 'signups', label: 'Sign-ups', color: SERIES.amber },
            { key: 'matches', label: 'Connections', color: SERIES.iris },
          ]}
        />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <BarList title="Here for" rows={data.intents} labels={INTENT_LABELS} />
        <BarList title="Level" rows={data.levels} />
        <BarList title="Gender" rows={data.gender} labels={GENDER_LABELS} />
      </div>
      {data.suspended > 0 && <p className="mt-6 text-sm text-mist">{data.suspended} account{data.suspended === 1 ? ' is' : 's are'} suspended.</p>}
    </div>
  )
}
