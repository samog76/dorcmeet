import { motion } from 'framer-motion'
import { Phone, Search, Video } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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

function preview(m: MatchWithPeer, me: string | undefined, discreet: boolean) {
  if (!m.last) return m.via_crush ? 'Mutual crush 🤫 — say hi' : 'New connection — say hi'
  if (discreet) return m.unread ? 'New note' : 'Note'
  const mine = m.last.sender_id === me ? 'You: ' : ''
  if (m.last.kind === 'call') return `${mine}${m.last.body}`
  if (m.last.kind === 'meetup') return `${mine}📍 Meetup plan`
  return mine + m.last.body
}

export default function Chats() {
  const { matches, loading } = useInbox()
  const { session } = useAuth()
  const { discreet } = useDiscreet()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const me = session?.user.id

  const fresh = matches.filter((m) => !m.last)
  const convos = matches
    .filter((m) => m.last)
    .filter((m) => !q || displayName(m.peer).toLowerCase().includes(q.toLowerCase()) || m.peer.alias.toLowerCase().includes(q.toLowerCase()))

  if (loading) return <Spinner />

  return (
    <div className="page max-w-2xl">
      <PageHeader title="Chats" />
      {matches.length > 0 && <PushNudge />}

      {matches.length === 0 ? (
        <Empty
          emoji="💬"
          title="No connections yet"
          body="When you and someone both connect, you’ll be able to chat, call, and find each other here."
          action={<Link to="/app" className="btn-primary">Start discovering</Link>}
        />
      ) : (
        <>
          {fresh.length > 0 && (
            <section className="mt-6">
              <p className="label">New connections</p>
              <div className="scrollbar-none -mx-4 flex gap-4 overflow-x-auto px-4 pb-2">
                {fresh.map((m, i) => (
                  <motion.button
                    key={m.id}
                    initial={{ opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.05, type: 'spring', stiffness: 300, damping: 20 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => navigate(`/app/chat/${m.id}`)}
                    className="flex w-20 shrink-0 flex-col items-center gap-2"
                  >
                    <div className="relative">
                      <Avatar profile={m.peer} size={72} ring showOnline />
                      {m.via_crush && <span className="absolute -right-1 -top-1 text-lg">🤫</span>}
                    </div>
                    <span className="w-full truncate text-center text-sm font-semibold">{discreet ? m.peer.alias || displayName(m.peer) : displayName(m.peer)}</span>
                  </motion.button>
                ))}
              </div>
            </section>
          )}

          <div className="relative mt-6">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mist" />
            <input className="input pl-11" placeholder="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>

          <ul className="mt-4 space-y-1">
            {convos.map((m, i) => (
              <motion.li key={m.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }}>
                <Link to={`/app/chat/${m.id}`} className="flex items-center gap-4 rounded-3xl px-3 py-3 transition hover:bg-white/[0.04] active:bg-white/[0.06]">
                  <Avatar profile={m.peer} size={56} showOnline blur={discreet} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <p className={`truncate font-semibold ${m.unread ? 'text-white' : 'text-white/90'}`}>
                        {discreet ? m.peer.alias || displayName(m.peer) : displayName(m.peer)}
                      </p>
                      <span className={`shrink-0 text-xs ${m.unread ? 'text-gold' : 'text-mist'}`}>{m.last && timeAgo(m.last.created_at)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      {m.last?.kind === 'call' && (m.last.meta.video ? <Video size={14} className="shrink-0 text-mist" /> : <Phone size={14} className="shrink-0 text-mist" />)}
                      <p className={`truncate text-sm ${m.unread ? 'font-semibold text-white' : 'text-mist'}`}>{preview(m, me, discreet)}</p>
                      {m.unread > 0 && (
                        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-ember px-1.5 text-[11px] font-bold text-ink">
                          {m.unread}
                        </motion.span>
                      )}
                    </div>
                  </div>
                </Link>
              </motion.li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
