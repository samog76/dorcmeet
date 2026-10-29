import { motion } from 'framer-motion'
import { CrownSimple, Heart, LockSimple, StarFour, X } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'
import { isPlus, type CrushHint } from '../lib/plus'
import { age, timeAgo, toneFor } from '../lib/util'
import { useAuth } from '../context/AuthContext'
import { useInbox } from '../context/InboxContext'
import { useToast } from '../context/ToastContext'
import { Sheet } from '../components/Sheet'
import { ProfileDetails } from '../components/ProfileDetails'
import { Spinner } from '../components/Spinner'
import { Empty } from '../components/Empty'
import { PageHeader } from '../components/PageHeader'

export default function Likes() {
  const { profile } = useAuth()
  const { refresh, ownMatches, crushCount } = useInbox()
  const toast = useToast()
  const navigate = useNavigate()
  const plus = isPlus(profile)
  const [count, setCount] = useState<number | null>(null)
  const [people, setPeople] = useState<Profile[] | null>(null)
  const [hints, setHints] = useState<CrushHint[]>([])
  const [viewing, setViewing] = useState<Profile | null>(null)

  const load = useCallback(async () => {
    const { data: n } = await supabase.rpc('likes_received_count')
    setCount(typeof n === 'number' ? n : 0)
    if (plus) {
      const [{ data: ps }, { data: hs }] = await Promise.all([supabase.rpc('likes_received'), supabase.rpc('crush_hints')])
      setPeople((ps ?? []) as Profile[])
      setHints((hs ?? []) as CrushHint[])
    } else setPeople([])
  }, [plus])

  useEffect(() => {
    load()
  }, [load])

  const respond = async (p: Profile, act: 'like' | 'pass') => {
    setPeople((list) => list?.filter((x) => x.id !== p.id) ?? null)
    setViewing(null)
    const { data, error } = await supabase.rpc('swipe', { target: p.id, act })
    if (error) return toast(error.message, 'error')
    if (data?.matched) {
      ownMatches.current.add(data.match_id)
      await refresh()
      toast(`You and ${p.first_name || p.alias} are connected`, 'success', () => navigate(`/app/chat/${data.match_id}`))
    }
  }

  if (count === null || people === null) return <Spinner />

  return (
    <div className="page max-w-3xl">
      <PageHeader
        title="Wants to connect"
        sub={count === 0 ? 'No one yet — keep exploring.' : `${count} ${count === 1 ? 'person has' : 'people have'} said yes to you.`}
        action={plus && <span className="tag-gold gap-[5px] px-[11px]"><CrownSimple size={13} /> Plus</span>}
      />

      {!plus ? (
        <div className="mt-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: Math.min(Math.max(count, 3), 6) }).map((_, i) => (
              <motion.div key={i} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.05 }} className="relative aspect-[3/4] overflow-hidden rounded-card shadow-[inset_0_0_0_1px_#433632]">
                <div className="absolute inset-0 scale-125 blur-2xl" style={{ background: `radial-gradient(circle at ${30 + i * 10}% 30%, hsl(${(i * 23 + 8) % 50} 80% 58%), #2C1F21 70%)` }} />
                <div className="absolute inset-0 grid place-items-center"><LockSimple className="text-cream/70" /></div>
              </motion.div>
            ))}
          </div>
          <div className="card mt-5 p-6 text-center">
            <p className="h-display text-[28px] leading-[1.02]">{count > 0 ? `${count} ${count === 1 ? 'person wants' : 'people want'} to meet you` : 'Be first to know'}</p>
            <p className="mt-2 text-dusk-400">With Plus you see them right away — and connect instantly.</p>
            <Link to="/app/plus" className="btn-primary mt-5"><CrownSimple size={18} /> Unlock with Plus</Link>
          </div>
        </div>
      ) : people.length === 0 ? (
        <Empty emoji="💌" title="All caught up" body="When someone says yes to you, they’ll show up here first." />
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {people.map((p, i) => (
            <motion.button key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 9) * 0.04 }} onClick={() => setViewing(p)} className="relative aspect-[3/4] overflow-hidden rounded-card text-left shadow-[inset_0_0_0_1px_#433632]">
              {p.photos[0] ? (
                <img src={p.photos[0]} alt="" className={`h-full w-full object-cover ${p.blur_photos ? 'scale-110 blur-xl' : ''}`} />
              ) : (
                <div className="grid h-full w-full place-items-center" style={{ background: toneFor(p.id) }}><span className="text-[96px] font-medium text-ember-100/80">{(p.first_name || p.alias || '?')[0]}</span></div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 to-transparent p-3 pt-10">
                <p className="truncate font-display text-2xl">{p.first_name || p.alias}{age(p) ? <span className="text-cream/70"> {age(p)}</span> : null}</p>
                <p className="truncate text-xs text-cream/70">{[p.level && `${p.level}L`, p.department || p.faculty].filter(Boolean).join(' · ')}</p>
              </div>
            </motion.button>
          ))}
        </div>
      )}

      {crushCount > 0 && (
        <section className="mt-10">
          <h2 className="flex items-center gap-2 font-display text-[28px] font-normal leading-[1.02]">Secret crushes <StarFour size={20} weight="fill" className="text-ember-300" /></h2>
          {plus ? (
            <ul className="mt-3 space-y-2">
              {hints.map((h, i) => (
                <li key={i} className="flex items-center justify-between gap-3 rounded-card bg-surface p-4">
                  <span>{h.level ? `A ${h.level}L student` : 'Someone'}{h.faculty ? ` in ${h.faculty}` : ''} has a crush on you</span>
                  <span className="shrink-0 text-xs text-mist">{timeAgo(h.since)}</span>
                </li>
              ))}
              <p className="text-xs text-mist">Crush them back from Discover to find out who — names stay hidden unless it’s mutual.</p>
            </ul>
          ) : (
            <p className="mt-2 text-dusk-400">{crushCount} {crushCount === 1 ? 'person has' : 'people have'} a secret crush on you. <Link to="/app/plus" className="font-medium text-ember">Plus shows hints</Link> like their level and school.</p>
          )}
        </section>
      )}

      <Sheet open={!!viewing} onClose={() => setViewing(null)} wide>
        {viewing && (
          <div className="space-y-5">
            {viewing.photos.length > 0 && (
              <div className="scrollbar-none -mx-5 flex snap-x gap-3 overflow-x-auto px-5">
                {viewing.photos.map((src) => <img key={src} src={src} alt="" className={`aspect-[3/4] w-[65%] shrink-0 snap-center rounded-card object-cover sm:w-[42%] ${viewing.blur_photos ? 'blur-2xl' : ''}`} />)}
              </div>
            )}
            <ProfileDetails profile={viewing} shared={viewing.interests.filter((i) => profile?.interests.includes(i))} />
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-ghost" onClick={() => respond(viewing, 'pass')}><X size={18} /> Not now</button>
              <button className="btn-primary" onClick={() => respond(viewing, 'like')}><Heart size={18} weight="fill" /> Connect</button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}
