import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { SERIES } from '../../lib/admin'


interface Point { day: string; [k: string]: number | string }
interface Line { key: string; label: string; color: string }

const fmtDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

function niceMax(v: number) {
  if (v <= 4) return 4
  const pow = 10 ** Math.floor(Math.log10(v))
  return Math.ceil(v / pow) * pow
}

/** Multi-series line chart on one shared count axis, with crosshair tooltip and a table view. */
export function TrendChart({ data, lines, title }: { data: Point[]; lines: Line[]; title: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(640)
  useEffect(() => {
    if (!box.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [table])
  const H = 240, L = 32, R = 96, T = 12, B = 28
  const max = niceMax(Math.max(1, ...data.flatMap((d) => lines.map((l) => Number(d[l.key])))))
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, data.length - 1)
  const y = (v: number) => T + (1 - v / max) * (H - T - B)
  const ticks = [0, max / 2, max]

  const paths = useMemo(
    () => lines.map((l) => data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(Number(d[l.key])).toFixed(1)}`).join(' ')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, lines, max, W],
  )

  // end-of-line labels, nudged apart when the lines finish close together
  const labelY = lines.map((l) => y(Number(data[data.length - 1]?.[l.key] ?? 0)))
  for (let i = 1; i < labelY.length; i++) if (Math.abs(labelY[i] - labelY[i - 1]) < 13) labelY[i] = labelY[i - 1] + 13

  const onMove = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    const i = Math.round(((px - L) / (W - L - R)) * (data.length - 1))
    setHover(Math.max(0, Math.min(data.length - 1, i)))
  }

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        <div className="flex items-center gap-4">
          {lines.map((l) => (
            <span key={l.key} className="flex items-center gap-2 text-xs text-mist">
              <span className="h-0.5 w-4 rounded-full" style={{ background: l.color }} /> {l.label}
            </span>
          ))}
          <button onClick={() => setTable(!table)} className="text-xs font-semibold text-mist underline-offset-4 hover:text-white hover:underline">
            {table ? 'Chart' : 'Table'}
          </button>
        </div>
      </div>
      {table ? (
        <div className="mt-4 max-h-64 overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-mist">
              <tr><th className="py-1 font-medium">Day</th>{lines.map((l) => <th key={l.key} className="py-1 text-right font-medium">{l.label}</th>)}</tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.day} className="border-t border-line">
                  <td className="py-1.5">{fmtDay(d.day)}</td>
                  {lines.map((l) => <td key={l.key} className="py-1.5 text-right tabular-nums">{d[l.key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative mt-4" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block touch-none" role="img" aria-label={title}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.06)" />
                <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#A9A3C2">{t}</text>
              </g>
            ))}
            {data.map((d, i) => {
              // evenly spaced ticks, always ending on the latest day without colliding with it
              const step = W < 500 ? 4 : 2
              const last = data.length - 1
              return (i === last || (i % step === 0 && last - i >= step)) && (
              <text key={d.day} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#A9A3C2">{fmtDay(d.day)}</text>
              )
            })}
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="rgba(255,255,255,0.25)" />}
            {lines.map((l, li) => (
              <g key={l.key}>
                <motion.path d={paths[li]} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
                  initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: 'easeOut', delay: li * 0.15 }} />
                {/* direct label at line end */}
                <text x={W - R + 8} y={labelY[li] + 4} fontSize="11" fill="#EDEAF7">{l.label}</text>
                {hover !== null && (
                  <circle cx={x(hover)} cy={y(Number(data[hover][l.key]))} r={4.5} fill={l.color} stroke="#181526" strokeWidth={2} />
                )}
              </g>
            ))}
          </svg>
          <AnimatePresence>
            {hover !== null && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="pointer-events-none absolute top-0 rounded-xl border border-line bg-night/95 px-3 py-2 text-xs shadow-card backdrop-blur"
                style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > data.length / 2 ? '-110%' : '10%'})` }}
              >
                <p className="font-semibold">{fmtDay(data[hover].day)}</p>
                {lines.map((l) => (
                  <p key={l.key} className="mt-1 flex items-center gap-2 text-mist">
                    <span className="h-2 w-2 rounded-full" style={{ background: l.color }} /> {l.label}
                    <span className="ml-auto pl-3 font-semibold tabular-nums text-white">{data[hover][l.key]}</span>
                  </p>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

/** Single-series horizontal bars; values in text colour, hover highlights the row. */
export function BarList({ title, rows, labels }: { title: string; rows: { label: string; value: number }[]; labels?: Record<string, string> }) {
  const [hover, setHover] = useState<string | null>(null)
  const max = Math.max(1, ...rows.map((r) => r.value))
  const total = rows.reduce((n, r) => n + r.value, 0)
  return (
    <div className="card p-5">
      <h3 className="font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-mist">No data yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((r, i) => (
            <li key={r.label} onPointerEnter={() => setHover(r.label)} onPointerLeave={() => setHover(null)} className="group">
              <div className="flex items-baseline justify-between text-sm">
                <span className={hover === r.label ? 'text-white' : 'text-white/80'}>{labels?.[r.label] ?? r.label}</span>
                <span className="tabular-nums text-mist">
                  <span className="font-semibold text-white">{r.value}</span>
                  {hover === r.label && <span className="ml-1.5">· {Math.round((r.value / Math.max(1, total)) * 100)}%</span>}
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-white/[0.04]">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: SERIES.amber, opacity: hover && hover !== r.label ? 0.45 : 1 }}
                  initial={{ width: 0 }}
                  animate={{ width: `${(r.value / max) * 100}%` }}
                  transition={{ duration: 0.7, delay: i * 0.05, ease: 'easeOut' }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
