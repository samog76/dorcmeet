import { motion } from 'framer-motion'
import { ArrowUUpLeft, EnvelopeSimpleOpen, Heart, Hourglass, StarFour } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'
import { age, displayName, timeAgo } from '../lib/util'
import { useAuth } from '../context/AuthContext'
import { useInbox } from '../context/InboxContext'
import { useDiscreet } from '../context/DiscreetContext'
import { useToast } from '../context/ToastContext'
import { Avatar } from './Avatar'
import { Empty } from './Empty'
import { Spinner } from './Spinner'
import { Sheet } from './Sheet'
import { ProfileDetails } from './ProfileDetails'

interface Pending {
  profile: Profile
  crush: boolean
  at: string
}

/** Chats → Pending: everyone you've said yes to who hasn't said yes back (yet). */
export function PendingYeses({ onCount }: { onCount?: (n: number) => void }) {
  const { profile: me } = useAuth()
  const { matches } = useInbox()
  const { discreet } = useDiscreet()
  const toast = useToast()
  const [list, setList] = useState<Pending[] | null>(null)
  const [likesMe, setLikesMe] = useState(0)
  const [viewing, setViewing] = useState<Pending | null>(null)

  const load = useCallback(async () => {
    const [{ data: rows }, { data: n }] = await Promise.all([supabase.rpc('my_pending'), supabase.rpc('likes_received_count')])
    setLikesMe(typeof n === 'number' ? n : 0)
    const pending = (rows ?? []) as { id: string; action: 'like' | 'crush'; created_at: string }[]
    if (!pending.length) return setList([])
    const { data: cards } = await supabase.rpc('profile_cards', { ids: pending.map((r) => r.id) })
    const byId = new Map(((cards ?? []) as Profile[]).map((p) => [p.id, p]))
    setList(pending.flatMap((r) => (byId.has(r.id) ? [{ profile: byId.get(r.id)!, crush: r.action === 'crush', at: r.created_at }] : [])))
  }, [])

  // a match moves them out of Pending and into Chats, so reload whenever the matches change
  useEffect(() => {
    load()
  }, [load, matches.length])

  useEffect(() => {
    if (list) onCount?.(list.length)
  }, [list, onCount])

  const takeBack = async (p: Pending) => {
    const name = p.profile.first_name || p.profile.alias
    if (!confirm(`Take back your ${p.crush ? 'secret crush on' : 'yes to'} ${name}? They’ll never know, and they won’t show up in Discover again.`)) return
    setViewing(null)
    setList((l) => l?.filter((x) => x.profile.id !== p.profile.id) ?? null)
    const { error } = await supabase.rpc('take_back_yes', { target: p.profile.id })
    if (error) {
      toast('Couldn’t take that back. Try again.', 'error')
      load()
    } else toast(p.crush ? 'Crush taken back. That slot is free again.' : 'Taken back.', 'success')
  }

  if (!list) return <Spinner />
  const nameOf = (p: Profile) => (discreet ? p.alias || displayName(p) : displayName(p))

  return (
    <div className="mt-5">
      <p className="flex items-start gap-2 text-[13.5px] leading-snug text-dusk-400">
        <Hourglass size={16} className="mt-px shrink-0 text-ember-200" />
        <span>You said yes to these people. When one of them says yes to you too, it’s a match: you both get notified and they move to Chats.</span>
      </p>

      {likesMe > 0 && (
        <Link to="/app/likes" className="mt-4 flex items-center gap-3 rounded-card bg-gold/10 p-3.5 shadow-[inset_0_0_0_1px_rgba(255,181,71,.35)] transition active:scale-[.985]">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold/15 text-gold"><EnvelopeSimpleOpen size={19} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-cream">{likesMe} {likesMe === 1 ? 'person' : 'people'} said yes to you</span>
            <span className="block text-[12.5px] text-dusk-400">Say yes back and it’s a match. See them in Wants to connect.</span>
          </span>
        </Link>
      )}

      {list.length === 0 ? (
        <Empty
          emoji="⏳"
          title="Nothing pending"
          body="Swipe right on someone in Discover. They’ll wait here until they say yes to you too."
          action={<Link to="/app" className="btn-primary">Start discovering</Link>}
        />
      ) : (
        <ul className="mt-3 flex flex-col">
          {list.map((p, i) => (
            <motion.li key={p.profile.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.04 }}>
              <div className="-mx-2 flex items-center gap-3.5 rounded-card px-2 py-2.5 transition hover:bg-cream/[0.04]">
                <button type="button" onClick={() => setViewing(p)} className="flex min-w-0 flex-1 items-center gap-3.5 text-left active:scale-[.985]">
                  <span className="relative">
                    <Avatar profile={p.profile} size={52} blur={discreet} />
                    <span className={`absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full bg-ink shadow-[0_0_0_2px_#1F1517] ${p.crush ? 'text-ember-300' : 'text-ember'}`}>
                      {p.crush ? <StarFour size={12} weight="fill" /> : <Heart size={12} weight="fill" />}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{nameOf(p.profile)}{age(p.profile) ? <span className="text-dusk-400"> {age(p.profile)}</span> : null}</span>
                    <span className="block truncate text-[13px] text-dusk-500">
                      {p.crush ? 'Secret crush' : 'You said yes'} · {timeAgo(p.at)} · waiting for them
                    </span>
                  </span>
                </button>
                <button type="button" onClick={() => takeBack(p)} className="btn-icon h-9 w-9 shrink-0 text-dusk-400" aria-label={`Take back your yes to ${nameOf(p.profile)}`} title="Take back">
                  <ArrowUUpLeft size={16} />
                </button>
              </div>
            </motion.li>
          ))}
        </ul>
      )}

      <Sheet open={!!viewing} onClose={() => setViewing(null)} wide>
        {viewing && (
          <div className="space-y-5">
            {viewing.profile.photos.length > 0 && (
              <div className="scrollbar-none -mx-5 flex snap-x gap-3 overflow-x-auto px-5">
                {viewing.profile.photos.map((src) => <img key={src} src={src} alt="" className="aspect-[3/4] w-[65%] shrink-0 snap-center rounded-card object-cover sm:w-[42%]" />)}
              </div>
            )}
            <ProfileDetails profile={viewing.profile} shared={viewing.profile.interests.filter((x) => me?.interests.includes(x))} />
            <p className="flex items-center gap-2 rounded-2xl bg-cream/[0.04] p-3 text-[13px] text-dusk-300">
              <Hourglass size={16} className="shrink-0 text-ember-200" />
              {viewing.crush ? 'Your secret crush is in.' : 'Your yes is in.'} It’s a match when they say yes to you too.
            </p>
            <button className="btn-ghost w-full" onClick={() => takeBack(viewing)}><ArrowUUpLeft size={17} /> Take back</button>
          </div>
        )}
      </Sheet>
    </div>
  )
}
