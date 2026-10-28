import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useDiscreet } from '../context/DiscreetContext'

const KEY = 'dm.planner'
const DEFAULT = [
  { t: 'Read chapter 4 before Tuesday', d: false },
  { t: 'Submit lab report', d: true },
  { t: 'Group assignment — meet at library', d: false },
  { t: 'Revise past questions', d: false },
]

/**
 * Quick Hide disguise: a believable plain study planner. Press and hold the title
 * (or triple-tap it) to return to dorcmeet.
 */
export function Decoy() {
  const { reveal } = useDiscreet()
  const [items, setItems] = useState<{ t: string; d: boolean }[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '') || DEFAULT
    } catch {
      return DEFAULT
    }
  })
  const [draft, setDraft] = useState('')
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null)
  const taps = useRef<number[]>([])

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(items))
    } catch {
      /* ignore */
    }
  }, [items])

  const startHold = () => {
    hold.current = setTimeout(reveal, 700)
  }
  const endHold = () => hold.current && clearTimeout(hold.current)
  const tap = () => {
    const now = Date.now()
    taps.current = [...taps.current.filter((t) => now - t < 600), now]
    if (taps.current.length >= 3) reveal()
  }

  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[100] overflow-y-auto bg-[#F6F3EC] font-sans text-[#2B2A27]"
      style={{ colorScheme: 'light' }}
    >
      <div className="mx-auto max-w-lg px-5 pb-16 pt-[calc(var(--safe-top)+28px)]">
        <h1
          className="select-none text-3xl font-bold tracking-tight"
          onPointerDown={startHold}
          onPointerUp={endHold}
          onPointerLeave={endHold}
          onClick={tap}
        >
          Study Planner
        </h1>
        <p className="mt-1 text-sm text-[#8A857A]">{today}</p>
        <form
          className="mt-6 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!draft.trim()) return
            setItems([{ t: draft.trim(), d: false }, ...items])
            setDraft('')
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add a task…"
            className="flex-1 rounded-xl border border-[#E2DDD0] bg-white px-4 py-3 outline-none focus:border-[#B9B19D]"
          />
          <button className="rounded-xl bg-[#2B2A27] px-4 font-semibold text-white">Add</button>
        </form>
        <ul className="mt-5 divide-y divide-[#E9E4D8] rounded-2xl border border-[#E2DDD0] bg-white">
          {items.map((it, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-3.5">
              <input
                type="checkbox"
                checked={it.d}
                onChange={() => setItems(items.map((x, j) => (j === i ? { ...x, d: !x.d } : x)))}
                className="h-5 w-5 accent-[#2B2A27]"
              />
              <span className={it.d ? 'text-[#A9A49A] line-through' : ''}>{it.t}</span>
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  )
}
