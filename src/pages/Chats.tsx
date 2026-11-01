import { motion } from 'framer-motion'
import { MagnifyingGlass, MapPin, Phone, StarFour, VideoCamera } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useVtNavigate } from '../hooks/useVtNavigate'
import { useInbox } from '../context/InboxContext'
import { useAuth } from '../context/AuthContext'
import { useDiscreet } from '../context/DiscreetContext'
import { Avatar } from '../components/Avatar'
import { Empty } from '../components/Empty'
import { Spinner } from '../components/Spinner'
import { PushNudge } from '../components/PushNudge'
import { displayName, timeAgo } from '../lib/util'
import type { MatchWithPeer } from '../lib/types'
import { PageHeader } from '../components/PageHeader'
import { PendingYeses } from '../components/PendingYeses'
import { supabase } from '../lib/supabase'

function preview(m: MatchWithPeer, me: string | undefined, discreet: boolean) {
  if (!m.last) return m.via_crush ? 'Mutual crush — say hi' : 'New connection — say hi'
  if (discreet) return m.unread ? 'New note' : 'Note'
  const mine = m.last.sender_id === me ? 'You: ' : ''
  if (m.last.kind === 'call') return `${mine}${m.last.body}`
  if (m.last.kind === 'meetup') return `${mine}Meetup plan`
  if (m.last.kind === 'sticker') return `${mine}Sent a sticker`
  if (m.last.kind === 'screenshot') return mine ? 'You took a screenshot' : 'Took a screenshot'
  return mine + m.last.body
}

export default function Chats() {
  const { matches, loading } = useInbox()
  const { session } = useAuth()
  const { discreet } = useDiscreet()
  const navigate = useVtNavigate()
  const [q, setQ] = useState('')
  const me = session?.user.id
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'pending' ? 'pending' : 'chats'
  const [pendingCount, setPendingCount] = useState<number | null>(null)
  useEffect(() => {
    supabase.rpc('my_pending').then(({ data }) => setPendingCount(Array.isArray(data) ? data.length : 0))
  }, [matches.length])
  const onPendingCount = useCallback((n: number) => setPendingCount(n), [])

  const fresh = matches.filter((m) => !m.last)
  const convos = matches
    .filter((m) => m.last)
    .filter((m) => !q || displayName(m.peer).toLowerCase().includes(q.toLowerCase()) || m.peer.alias.toLowerCase().includes(q.toLowerCase()))

  if (loading) return <Spinner />

  return (
    <div className="page max-w-[640px]">
      <PageHeader title="Chats" />
      {matches.length > 0 && <PushNudge />}

      <div role="tablist" aria-label="Chats or pending" className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-cream/[0.04] p-1 shadow-[inset_0_0_0_1px_rgba(255,236,220,.08)]">
        {(['chats', 'pending'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setParams(t === 'pending' ? { tab: 'pending' } : {}, { replace: true })}
            className={`relative h-9 rounded-xl text-[13.5px] font-medium transition-colors ${tab === t ? 'text-cocoa' : 'text-dusk-300'}`}
          >
            {tab === t && <motion.span layoutId="chats-tab" className="absolute inset-0 rounded-xl bg-ember-grad" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
            <span className="relative inline-flex items-center gap-1.5">
              {t === 'chats' ? 'Chats' : 'Pending'}
              {t === 'pending' && !!pendingCount && <span className={`min-w-[18px] rounded-full px-1.5 text-[11px] font-semibold leading-[18px] ${tab === t ? 'bg-cocoa/15' : 'bg-cream/10 text-dusk-200'}`}>{pendingCount}</span>}
            </span>
          </button>
        ))}
      </div>

      {tab === 'pending' ? (
        <PendingYeses onCount={onPendingCount} />
      ) : matches.length === 0 ? (
        <Empty
          emoji="💬"
          title="No connections yet"
          body={pendingCount ? `You’ve said yes to ${pendingCount} ${pendingCount === 1 ? 'person' : 'people'}. When one of them says yes to you too, you can chat here.` : 'When you and someone both say yes, you’ll be able to chat, call, and find each other here.'}
          action={pendingCount ? <button className="btn-primary" onClick={() => setParams({ tab: 'pending' }, { replace: true })}>See pending</button> : <Link to="/app" className="btn-primary">Start discovering</Link>}
        />
      ) : (
        <>
          {fresh.length > 0 && (
            <section>
              <p className="mb-2.5 mt-5 text-[10px] uppercase tracking-[0.12em] text-dusk-500">New connections</p>
              <div className="scrollbar-none -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-1 pt-0.5">
                {fresh.map((m, i) => (
                  <motion.button
                    key={m.id}
                    initial={{ opacity: 0, y: 14, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: 0.1 + i * 0.06, type: 'spring', stiffness: 380, damping: 18 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => navigate(`/app/chat/${m.id}`)}
                    className="flex w-[72px] shrink-0 flex-col items-center gap-[7px]"
                  >
                    <span className="relative rounded-full p-[3px] shadow-[inset_0_0_0_1.5px_#FF6B5B,0_0_18px_-4px_#FF6B5B]">
                      <Avatar profile={m.peer} size={64} vt blur={discreet} />
                      {m.via_crush && <StarFour size={16} weight="fill" className="absolute -right-0.5 -top-0.5 text-ember-300" />}
                    </span>
                    <span className="w-full truncate text-center text-[13px] font-medium">{discreet ? m.peer.alias || displayName(m.peer) : displayName(m.peer)}</span>
                  </motion.button>
                ))}
              </div>
            </section>
          )}

          <div className="relative mt-[18px]">
            <MagnifyingGlass size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dusk-500" />
            <input className="input h-10 pl-9" placeholder="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>

          <ul className="mt-2.5 flex flex-col">
            {convos.map((m, i) => (
              <li key={m.id} style={{ animation: `rise .5s ${0.1 + Math.min(i, 10) * 0.05}s both` }}>
                <Link to={`/app/chat/${m.id}`} className="-mx-2 flex items-center gap-3.5 rounded-card px-2 py-2.5 transition hover:bg-cream/[0.04] active:scale-[.985]">
                  <Avatar profile={m.peer} size={52} showOnline blur={discreet} vt={!fresh.includes(m)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate font-medium">
                        {discreet ? m.peer.alias || displayName(m.peer) : displayName(m.peer)}
                      </p>
                      <span className={`shrink-0 text-xs ${m.unread ? 'text-ember' : 'text-dusk-500'}`}>{m.last && timeAgo(m.last.created_at)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      {!discreet && m.last?.kind === 'call' && (m.last.meta.video ? <VideoCamera size={14} className="shrink-0 text-dusk-500" /> : <Phone size={14} className="shrink-0 text-dusk-500" />)}
                      {!discreet && m.last?.kind === 'meetup' && <MapPin size={14} className="shrink-0 text-dusk-500" />}
                      <p className={`min-w-0 flex-1 truncate text-[13.5px] ${m.unread ? 'text-cream' : 'text-dusk-500'}`}>{preview(m, me, discreet)}</p>
                      {m.unread > 0 && (
                        <span className="h-[18px] min-w-[18px] shrink-0 rounded-[9px] bg-ember px-[5px] text-center text-[11px] font-semibold leading-[18px] text-ink" style={{ animation: 'pop .4s .3s both' }}>
                          {m.unread}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
