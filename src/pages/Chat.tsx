import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, CalendarClock, Crosshair, Flag, MapPin, MoreVertical, Phone, PhoneIncoming, PhoneOutgoing, SendHorizonal, Sparkles, UserRound, UserX, Video } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { acquireMatchChannel, type MatchChannel } from '../lib/channels'
import type { Message } from '../lib/types'
import { ICEBREAKERS, SPOTS } from '../lib/campus'
import { ago, clockTime, displayName, isOnline } from '../lib/util'
import { useAuth } from '../context/AuthContext'
import { useInbox } from '../context/InboxContext'
import { useCall } from '../context/CallContext'
import { useToast } from '../context/ToastContext'
import { useDiscreet } from '../context/DiscreetContext'
import { Avatar } from '../components/Avatar'
import { Sheet } from '../components/Sheet'
import { ProfileDetails } from '../components/ProfileDetails'
import { Spinner } from '../components/Spinner'

const REPORT_REASONS = ['Harassment or pressure', 'Fake profile', 'Inappropriate photos', 'Spam or scam', 'Underage', 'Something else']

function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const y = new Date()
  y.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
}

export default function Chat() {
  const { matchId = '' } = useParams()
  const { session, profile } = useAuth()
  const me = session?.user.id ?? ''
  const { matches, onMessage, markRead, activeMatch, refresh, loading: inboxLoading } = useInbox()
  const call = useCall()
  const toast = useToast()
  const { discreet } = useDiscreet()
  const navigate = useNavigate()
  const match = matches.find((m) => m.id === matchId)
  const peer = match?.peer

  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [peerTyping, setPeerTyping] = useState(false)
  const [peerHere, setPeerHere] = useState(false)
  const [sheet, setSheet] = useState<null | 'menu' | 'profile' | 'meetup' | 'ice' | 'report'>(null)
  const scroller = useRef<HTMLDivElement>(null)
  // history renders still; only messages that arrive while the chat is open get the pop-in
  const history = useRef(new Set<string>())
  const chan = useRef<MatchChannel | null>(null)
  const lastTypingSent = useRef(0)
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // load history
  useEffect(() => {
    let alive = true
    setLoading(true)
    supabase
      .from('messages')
      .select('*')
      .eq('match_id', matchId)
      .order('created_at', { ascending: true })
      .limit(500)
      .then(({ data }) => {
        if (!alive) return
        history.current = new Set((data ?? []).map((m) => m.id as string))
        setMessages((data ?? []) as Message[])
        setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [matchId])

  // live inserts + read receipts
  useEffect(() => {
    activeMatch.current = matchId
    markRead(matchId)
    const off = onMessage((m) => {
      if (m.match_id !== matchId) return
      // my own message already popped in as its optimistic copy; swap it in without a second pop
      if (m.sender_id === me) history.current.add(m.id)
      setMessages((all) => (all.some((x) => x.id === m.id) ? all : [...all.filter((x) => !(x.id.startsWith('tmp') && x.body === m.body && m.sender_id === me)), m]))
      if (m.sender_id !== me) {
        setPeerTyping(false)
        markRead(matchId)
      }
    })
    const updates = supabase
      .channel(`chat-updates:${matchId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `match_id=eq.${matchId}` }, (p) => {
        const m = p.new as Message
        setMessages((all) => all.map((x) => (x.id === m.id ? m : x)))
      })
      .subscribe()
    return () => {
      off()
      activeMatch.current = null
      supabase.removeChannel(updates)
    }
  }, [matchId, me, onMessage, markRead, activeMatch])

  // typing + presence over the shared match channel
  useEffect(() => {
    if (!me || !matchId) return
    const ch = acquireMatchChannel(matchId, me)
    chan.current = ch
    const offTyping = ch.on('typing', () => {
      setPeerTyping(true)
      if (typingTimer.current) clearTimeout(typingTimer.current)
      typingTimer.current = setTimeout(() => setPeerTyping(false), 3500)
    })
    const offPresence = ch.on('$presence', (state: Record<string, unknown>) => setPeerHere(Object.keys(state).some((k) => k !== me)))
    ch.track({ screen: 'chat' })
    return () => {
      offTyping()
      offPresence()
      ch.untrack()
      ch.release()
      chan.current = null
    }
  }, [matchId, me])

  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: messages.length > 30 ? 'auto' : 'smooth' })
  }, [messages.length, peerTyping])

  const send = useCallback(
    async (body: string, kind: Message['kind'] = 'text', meta: Record<string, unknown> = {}) => {
      const clean = body.trim()
      if (!clean || !me) return
      const tmp: Message = { id: `tmp-${Date.now()}`, match_id: matchId, sender_id: me, kind, body: clean, meta, read_at: null, created_at: new Date().toISOString() }
      setMessages((m) => [...m, tmp])
      const { data, error } = await supabase.from('messages').insert({ match_id: matchId, sender_id: me, kind, body: clean, meta }).select('*').single()
      if (error) {
        toast('Message not sent', 'error')
        setMessages((m) => m.filter((x) => x.id !== tmp.id))
        return
      }
      history.current.add(data.id)
      setMessages((m) => (m.some((x) => x.id === data.id) ? m.filter((x) => x.id !== tmp.id) : m.map((x) => (x.id === tmp.id ? (data as Message) : x))))
    },
    [matchId, me, toast],
  )

  const onType = (v: string) => {
    setText(v)
    const now = Date.now()
    if (v && now - lastTypingSent.current > 2000) {
      lastTypingSent.current = now
      chan.current?.send('typing')
    }
  }

  const unmatch = async () => {
    if (!confirm(`Unmatch ${displayName(peer)}? Your chat will be deleted for both of you.`)) return
    await supabase.from('matches').delete().eq('id', matchId)
    await refresh()
    navigate('/app/chats', { replace: true })
  }

  const block = async (reason: string) => {
    if (!peer) return
    // block first so they can't re-match, then remove the match (allowed by the unmatch policy)
    await supabase.rpc('block_user', { target: peer.id, reason })
    await supabase.from('matches').delete().eq('id', matchId)
    toast('Blocked and reported. Thank you for keeping dorcmeet safe.', 'success')
    await refresh()
    navigate('/app/chats', { replace: true })
  }

  if (!match || !peer) {
    return inboxLoading ? (
      <Spinner />
    ) : (
      <div className="p-10 text-center text-mist">
        This conversation isn’t available. <Link className="text-gold" to="/app/chats">Back to chats</Link>
      </div>
    )
  }

  const name = discreet ? peer.alias || displayName(peer) : displayName(peer)
  const status = peerTyping ? 'typing…' : peerHere ? 'in this chat' : isOnline(peer) ? 'online' : `seen ${ago(peer.last_seen)}`
  const lastMineRead = [...messages].reverse().find((m) => m.sender_id === me)

  return (
    <div className="flex h-dvh flex-col lg:h-dvh">
      {/* header */}
      <header className="z-20 flex items-center gap-1 border-b border-line bg-ink/80 px-2 pb-2 pt-[calc(var(--safe-top)+8px)] backdrop-blur-xl sm:px-4">
        <button onClick={() => navigate('/app/chats')} className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/5" aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <button onClick={() => setSheet('profile')} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-1 py-1 text-left hover:bg-white/[0.03]">
          <Avatar profile={peer} size={40} showOnline blur={discreet} />
          <div className="min-w-0">
            <p className="truncate font-semibold">{name}</p>
            <AnimatePresence mode="wait">
              <motion.p key={status} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className={`truncate text-xs ${peerTyping || peerHere ? 'text-mint' : 'text-mist'}`}>
                {status}
              </motion.p>
            </AnimatePresence>
          </div>
        </button>
        <div className="flex shrink-0 items-center">
          <HeaderBtn label="Precision Find" onClick={() => navigate(`/app/find/${matchId}`)}><Crosshair size={20} /></HeaderBtn>
          <HeaderBtn label="Voice call" onClick={() => call.start(matchId, peer, false)}><Phone size={20} /></HeaderBtn>
          <HeaderBtn label="Video call" onClick={() => call.start(matchId, peer, true)}><Video size={20} /></HeaderBtn>
          <HeaderBtn label="More" onClick={() => setSheet('menu')}><MoreVertical size={20} /></HeaderBtn>
        </div>
      </header>

      {/* messages */}
      <div ref={scroller} className="flex-1 overflow-y-auto px-3 py-4 sm:px-6">
        <div className="mx-auto max-w-2xl">
          {loading ? (
            <Spinner />
          ) : messages.length === 0 ? (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center py-10 text-center">
              <div className="flex -space-x-4">
                {profile && <Avatar profile={profile} size={80} ring />}
                <Avatar profile={peer} size={80} ring />
              </div>
              <h2 className="h-display mt-5 text-3xl">{match.via_crush ? 'A mutual crush 🤫' : 'You two connected'}</h2>
              <p className="mt-2 max-w-xs text-mist">Break the ice — pick one of these or write your own.</p>
              <div className="mt-6 flex w-full max-w-sm flex-col gap-2">
                {ICEBREAKERS.slice(0, 3).map((q, i) => (
                  <motion.button key={q} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.08 }} onClick={() => send(q, 'icebreaker')} className="rounded-2xl border border-line bg-white/[0.04] px-4 py-3 text-left text-sm hover:border-gold/40 hover:bg-gold/5">
                    {q}
                  </motion.button>
                ))}
              </div>
            </motion.div>
          ) : (
            messages.map((m, i) => {
              const mine = m.sender_id === me
              const prev = messages[i - 1]
              const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString()
              const grouped = prev && prev.sender_id === m.sender_id && !newDay && +new Date(m.created_at) - +new Date(prev.created_at) < 120000
              return (
                <div key={m.id}>
                  {newDay && <p className="my-4 text-center text-xs font-semibold uppercase tracking-[0.14em] text-mist/70">{dayLabel(m.created_at)}</p>}
                  <motion.div
                    initial={history.current.has(m.id) ? false : { opacity: 0, y: 12, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                    style={{ originX: mine ? 1 : 0, originY: 1 }}
                    className={`flex ${mine ? 'justify-end' : 'justify-start'} ${grouped ? 'mt-1' : 'mt-3'}`}
                  >
                    <Bubble m={m} mine={mine} matchId={matchId} />
                  </motion.div>
                  {mine && m.id === lastMineRead?.id && m.read_at && (
                    <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-1 text-right text-[11px] text-mist">Seen</motion.p>
                  )}
                </div>
              )
            })
          )}
          <AnimatePresence>
            {peerTyping && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 inline-flex gap-1 rounded-3xl rounded-bl-md bg-card px-4 py-3">
                {[0, 1, 2].map((i) => (
                  <motion.span key={i} className="h-2 w-2 rounded-full bg-mist" animate={{ y: [0, -5, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(text)
          setText('')
        }}
        className="border-t border-line bg-ink/80 px-3 pb-[calc(var(--safe-bottom)+10px)] pt-2.5 backdrop-blur-xl sm:px-6"
      >
        <div className="mx-auto flex max-w-2xl items-end gap-2">
          <ComposerBtn label="Icebreakers" onClick={() => setSheet('ice')}><Sparkles size={20} /></ComposerBtn>
          <ComposerBtn label="Plan a meetup" onClick={() => setSheet('meetup')}><CalendarClock size={20} /></ComposerBtn>
          <textarea
            value={text}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send(text)
                setText('')
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder="Message"
            className="max-h-32 min-h-[46px] flex-1 resize-none rounded-3xl border border-line bg-white/[0.05] px-4 py-3 outline-none placeholder:text-mist/60 focus:border-gold/50"
          />
          <motion.button whileTap={{ scale: 0.85 }} disabled={!text.trim()} className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-ember-grad text-ink shadow-glow transition disabled:opacity-40 disabled:shadow-none" aria-label="Send">
            <SendHorizonal size={20} />
          </motion.button>
        </div>
      </form>

      {/* sheets */}
      <Sheet open={sheet === 'menu'} onClose={() => setSheet(null)} title={displayName(peer)}>
        <div className="space-y-2">
          <MenuItem icon={<UserRound size={18} />} label="View profile" onClick={() => setSheet('profile')} />
          <MenuItem icon={<Crosshair size={18} />} label="Precision Find" onClick={() => navigate(`/app/find/${matchId}`)} />
          <MenuItem icon={<UserX size={18} />} label="Unmatch" onClick={unmatch} />
          <MenuItem icon={<Flag size={18} />} label="Block & report" danger onClick={() => setSheet('report')} />
        </div>
      </Sheet>

      <Sheet open={sheet === 'report'} onClose={() => setSheet(null)} title="Block & report">
        <p className="mb-4 text-sm text-mist">{displayName(peer)} won’t be able to see you or message you again. They won’t be told who reported them.</p>
        <div className="space-y-2">
          {REPORT_REASONS.map((r) => (
            <button key={r} onClick={() => block(r)} className="w-full rounded-2xl border border-line bg-white/[0.03] px-4 py-3.5 text-left font-medium hover:border-ember/40 hover:bg-ember/5">
              {r}
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={sheet === 'profile'} onClose={() => setSheet(null)} wide>
        {peer.photos.length > 0 && (
          <div className="scrollbar-none -mx-5 mb-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5">
            {peer.photos.map((src) => (
              <img key={src} src={src} alt="" className="aspect-[3/4] w-[70%] shrink-0 snap-center rounded-3xl object-cover sm:w-[45%]" />
            ))}
          </div>
        )}
        <ProfileDetails profile={peer} shared={peer.interests.filter((i) => profile?.interests.includes(i))} />
      </Sheet>

      <Sheet open={sheet === 'ice'} onClose={() => setSheet(null)} title="Icebreakers">
        <div className="space-y-2">
          {ICEBREAKERS.map((q, i) => (
            <motion.button key={q} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} onClick={() => { send(q, 'icebreaker'); setSheet(null) }} className="w-full rounded-2xl border border-line bg-white/[0.03] px-4 py-3.5 text-left hover:border-gold/40 hover:bg-gold/5">
              {q}
            </motion.button>
          ))}
        </div>
      </Sheet>

      <MeetupSheet open={sheet === 'meetup'} onClose={() => setSheet(null)} onSend={(body, meta) => { send(body, 'meetup', meta); setSheet(null) }} />
    </div>
  )
}

function Bubble({ m, mine, matchId }: { m: Message; mine: boolean; matchId: string }) {
  if (m.kind === 'call') {
    const Icon = mine ? PhoneOutgoing : PhoneIncoming
    return (
      <div className="flex items-center gap-3 rounded-3xl border border-line bg-white/[0.04] px-4 py-3 text-sm">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-white/5"><Icon size={16} /></span>
        <div>
          <p className="font-semibold">{m.body}</p>
          <p className="text-xs text-mist">{clockTime(m.created_at)}</p>
        </div>
      </div>
    )
  }
  if (m.kind === 'meetup') {
    const spot = SPOTS.find((s) => s.id === m.meta.spot_id)
    const at = m.meta.at ? new Date(String(m.meta.at)) : null
    return (
      <div className="w-72 overflow-hidden rounded-3xl border border-gold/30 bg-gradient-to-br from-gold/15 to-ember/5">
        <div className="p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold">Meetup plan</p>
          <p className="h-display mt-1 text-2xl">{spot ? `${spot.emoji} ${spot.name}` : 'Somewhere on campus'}</p>
          {at && <p className="mt-1 text-sm text-white/80">{at.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>}
          {m.body && m.body !== 'Meetup' && <p className="mt-2 text-sm text-mist">“{m.body}”</p>}
        </div>
        <Link to={`/app/find/${matchId}${spot ? `?spot=${spot.id}` : ''}`} className="flex items-center justify-center gap-2 border-t border-gold/20 py-3 text-sm font-semibold text-gold hover:bg-gold/10">
          <MapPin size={16} /> Find each other there
        </Link>
      </div>
    )
  }
  return (
    <div className={`max-w-[80%] whitespace-pre-wrap break-words px-4 py-2.5 text-[15px] leading-relaxed sm:max-w-[70%] ${mine ? 'rounded-3xl rounded-br-md bg-ember-grad text-ink' : 'rounded-3xl rounded-bl-md bg-card text-white'} ${m.id.startsWith('tmp') ? 'opacity-70' : ''}`}>
      {m.kind === 'icebreaker' && <span className={`mb-0.5 block text-[10px] font-bold uppercase tracking-[0.16em] ${mine ? 'text-ink/60' : 'text-gold'}`}>✦ Icebreaker</span>}
      {m.body}
      <span className={`ml-2 inline-block translate-y-0.5 text-[10px] ${mine ? 'text-ink/60' : 'text-mist'}`}>{clockTime(m.created_at)}</span>
    </div>
  )
}

function MeetupSheet({ open, onClose, onSend }: { open: boolean; onClose: () => void; onSend: (body: string, meta: Record<string, unknown>) => void }) {
  const [spot, setSpot] = useState(SPOTS[0].id)
  const [at, setAt] = useState(() => {
    const d = new Date(Date.now() + 2 * 3600 * 1000)
    d.setMinutes(0, 0, 0)
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  })
  const [note, setNote] = useState('')
  return (
    <Sheet open={open} onClose={onClose} title="Plan a meetup">
      <p className="mb-4 text-sm text-mist">Busy, public spots are best for a first meet.</p>
      <div className="grid grid-cols-2 gap-2">
        {SPOTS.map((s) => (
          <button key={s.id} onClick={() => setSpot(s.id)} className={`rounded-2xl border p-3 text-left transition ${spot === s.id ? 'border-gold/60 bg-gold/10' : 'border-line bg-white/[0.03] hover:bg-white/[0.06]'}`}>
            <span className="text-xl">{s.emoji}</span>
            <p className={`mt-1 text-sm font-semibold ${spot === s.id ? 'text-gold' : ''}`}>{s.name}</p>
            <p className="text-xs text-mist">{s.hint}</p>
          </button>
        ))}
      </div>
      <label className="label mt-5" htmlFor="at">When</label>
      <input id="at" type="datetime-local" className="input" value={at} onChange={(e) => setAt(e.target.value)} />
      <label className="label mt-4" htmlFor="note">Note (optional)</label>
      <input id="note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="I’ll be in a navy shirt" maxLength={120} />
      <button className="btn-primary mt-6 w-full py-4" onClick={() => onSend(note.trim() || 'Meetup', { spot_id: spot, at: new Date(at).toISOString() })}>
        Send plan
      </button>
    </Sheet>
  )
}

function HeaderBtn({ children, label, onClick }: { children: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <motion.button whileTap={{ scale: 0.88 }} onClick={onClick} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white/85 transition-colors hover:bg-white/5 hover:text-white sm:h-11 sm:w-11" aria-label={label} title={label}>
      {children}
    </motion.button>
  )
}

function ComposerBtn({ children, label, onClick }: { children: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={onClick} className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-white/[0.05] text-mist hover:text-gold" aria-label={label} title={label}>
      {children}
    </motion.button>
  )
}

function MenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left font-medium hover:bg-white/[0.05] ${danger ? 'text-ember' : ''}`}>
      {icon} {label}
    </button>
  )
}
