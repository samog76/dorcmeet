import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion'
import { ArrowBendUpLeft, ArrowLeft, CalendarPlus, Camera, Plus, Crosshair, DotsThreeVertical, Flag, MapPin, PaperPlaneRight, Phone, PhoneIncoming, PhoneOutgoing, Sparkle, Sticker, Trash, User, UserMinus, VideoCamera, X } from '@phosphor-icons/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useVtNavigate } from '../hooks/useVtNavigate'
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
import { Glyph } from '../components/Glyph'
import { StickerSheet } from '../components/StickerSheet'

// Delete chat needs migration 0026 (clear_chat) on the database; switch on once it's applied
const DELETE_CHAT_READY = false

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

/** One line describing a message, for reply quotes. */
const snippet = (m: Message) => (m.kind === 'sticker' ? 'Sticker' : m.kind === 'meetup' ? 'Meetup plan' : m.body)

export default function Chat() {
  const { matchId = '' } = useParams()
  const { session, profile } = useAuth()
  const me = session?.user.id ?? ''
  const { matches, onMessage, markRead, activeMatch, refresh, loading: inboxLoading } = useInbox()
  const call = useCall()
  const toast = useToast()
  const { discreet } = useDiscreet()
  const navigate = useVtNavigate()
  const match = matches.find((m) => m.id === matchId)
  const peer = match?.peer

  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [peerTyping, setPeerTyping] = useState(false)
  const [peerHere, setPeerHere] = useState(false)
  const [sheet, setSheet] = useState<null | 'menu' | 'profile' | 'meetup' | 'ice' | 'report' | 'stickers'>(null)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  // the message a tapped quote points at, briefly highlighted
  const [flash, setFlash] = useState<string | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  // phones fold the composer tools behind one + button
  const [tools, setTools] = useState(false)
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
      // the newest 500, shown oldest first
      .order('created_at', { ascending: false })
      .limit(500)
      .then(({ data }) => {
        if (!alive) return
        const loaded = ((data ?? []) as Message[]).reverse()
        history.current = new Set(loaded.map((m) => m.id))
        // keep anything that arrived live while history was loading
        setMessages((live) => [...loaded, ...live.filter((m) => !history.current.has(m.id) && !m.id.startsWith('tmp'))])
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
    async (body: string, kind: Message['kind'] = 'text', meta: Record<string, unknown> = {}, replyId: string | null = null) => {
      const clean = body.trim()
      if (!clean || !me) return false
      const tmp: Message = { id: `tmp-${Date.now()}`, match_id: matchId, sender_id: me, kind, body: clean, meta, reply_to: replyId, read_at: null, created_at: new Date().toISOString() }
      setMessages((m) => [...m, tmp])
      const row = { match_id: matchId, sender_id: me, kind, body: clean, meta, ...(replyId ? { reply_to: replyId } : {}) }
      const { data, error } = await supabase.from('messages').insert(row).select('*').single()
      if (error) {
        toast('Message not sent', 'error')
        setMessages((m) => m.filter((x) => x.id !== tmp.id))
        return false
      }
      history.current.add(data.id)
      setMessages((m) => (m.some((x) => x.id === data.id) ? m.filter((x) => x.id !== tmp.id) : m.map((x) => (x.id === tmp.id ? (data as Message) : x))))
      return true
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

  // Screenshots: phones never tell a website, but on a computer the screenshot keys reach the page,
  // so the other person sees "took a screenshot" in the chat (at most once every 20 seconds)
  const lastShot = useRef(0)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      // Print Screen; Cmd+Shift+3/4/5 on a Mac; Win+Shift+S (the Snipping Tool) on Windows
      const shot = e.key === 'PrintScreen' || (e.metaKey && e.shiftKey && (['3', '4', '5', '#', '$', '%'].includes(k) || (k === 's' && /Windows/.test(navigator.userAgent))))
      if (!shot || Date.now() - lastShot.current < 20_000) return
      lastShot.current = Date.now()
      send('Took a screenshot', 'screenshot')
    }
    window.addEventListener('keyup', onKey)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('keydown', onKey)
    }
  }, [send])

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages])

  const startReply = (m: Message) => {
    setReplyTo(m)
    input.current?.focus()
  }

  const jumpTo = (id: string) => {
    document.getElementById(`msg-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    setFlash(id)
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 1400)
  }

  const sendText = () => {
    const draft = text
    const reply = replyTo
    setText('')
    setReplyTo(null)
    send(draft, 'text', {}, reply?.id ?? null).then((ok) => {
      if (ok) return
      setText((t) => t || draft)
      setReplyTo((r) => r ?? reply)
    })
  }

  // deletes the messages for you only; you stay connected and they keep their copy
  const deleteChat = async () => {
    if (!confirm(`Delete this chat? The messages disappear for you only — ${name} keeps theirs, and you stay connected. To remove it for both of you, unmatch instead.`)) return
    setSheet(null)
    const { error } = await supabase.rpc('clear_chat', { m: matchId })
    if (error) return toast('Couldn’t delete the chat — check your connection and try again.', 'error')
    setMessages([])
    setReplyTo(null)
    refresh()
    toast('Chat deleted', 'success')
  }

  const unmatch = async () => {
    if (!confirm(`Unmatch ${discreet ? peer?.alias || displayName(peer) : displayName(peer)}? Your chat will be deleted for both of you.`)) return
    const { error } = await supabase.from('matches').delete().eq('id', matchId)
    if (error) return toast('Couldn’t unmatch — check your connection and try again.', 'error')
    await refresh()
    navigate('/app/chats', { replace: true })
  }

  const block = async (reason: string, details: string) => {
    if (!peer) return
    // the server blocks, files the report and ends the match in one step
    const { error } = await supabase.rpc('block_user', { target: peer.id, reason, details })
    if (error) return toast('Couldn’t block — check your connection and try again.', 'error')
    toast('Blocked and reported. Thank you for keeping dorcmeet safe.', 'success')
    await refresh()
    navigate('/app/chats', { replace: true })
  }

  if (!match || !peer) {
    return inboxLoading ? (
      <Spinner />
    ) : (
      <div className="p-10 text-center text-mist">
        This conversation isn’t available. <Link className="text-ember" to="/app/chats">Back to chats</Link>
      </div>
    )
  }

  const name = discreet ? peer.alias || displayName(peer) : displayName(peer)
  const status = peerTyping ? 'typing…' : peerHere ? 'in this chat' : isOnline(peer) ? 'online' : `seen ${ago(peer.last_seen)}`
  const lastMineRead = [...messages].reverse().find((m) => m.sender_id === me && m.kind !== 'screenshot')

  return (
    <div className="flex h-dvh flex-col lg:h-dvh">
      {/* header */}
      <header className="relative z-20 flex shrink-0 items-center gap-1 bg-ink/80 px-2 pb-2 pt-[calc(var(--safe-top)+6px)] backdrop-blur-xl sm:px-4">
        <button onClick={() => navigate('/app/chats', { kind: 'pop' })} className="btn-icon border-0 bg-transparent" aria-label="Back">
          <ArrowLeft size={19} />
        </button>
        <button onClick={() => setSheet('profile')} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[14px] px-1 py-1 text-left transition hover:bg-cream/[0.03]">
          <Avatar profile={peer} size={38} blur={discreet} vt />
          <div className="min-w-0">
            <p className="truncate font-medium">{name}</p>
            <AnimatePresence mode="wait">
              <motion.p key={status} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className={`truncate text-xs ${peerTyping || peerHere || isOnline(peer) ? 'text-ember-300' : 'text-dusk-500'}`}>
                {status}
              </motion.p>
            </AnimatePresence>
          </div>
        </button>
        <div className="flex shrink-0 items-center">
          <HeaderBtn label="Precision Find" accent onClick={() => navigate(`/app/find/${matchId}`)}><Crosshair size={19} /></HeaderBtn>
          <HeaderBtn label="Voice call" onClick={() => call.start(matchId, peer, false)}><Phone size={19} /></HeaderBtn>
          <HeaderBtn label="Video call" onClick={() => call.start(matchId, peer, true)}><VideoCamera size={19} /></HeaderBtn>
          <HeaderBtn label="More" onClick={() => setSheet('menu')}><DotsThreeVertical size={19} /></HeaderBtn>
        </div>
        <div className="rule-fade absolute inset-x-0 bottom-0" />
      </header>

      {/* messages */}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-4 pt-2 sm:px-6">
        <div className="mx-auto flex max-w-[640px] flex-col">
          {loading ? (
            <Spinner />
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center pb-2.5 pt-9 text-center">
              <div className="flex">
                {profile && <span className="rounded-full shadow-[0_0_0_3px_#1F1517,0_0_0_4.5px_#FF6B5B]" style={{ animation: 'ringL .8s cubic-bezier(.2,.9,.2,1) both' }}><Avatar profile={profile} size={76} /></span>}
                <span className="-ml-4 rounded-full shadow-[0_0_0_3px_#1F1517,0_0_0_4.5px_#FFB79F]" style={{ animation: 'ringR .8s cubic-bezier(.2,.9,.2,1) both' }}><Avatar profile={peer} size={76} /></span>
              </div>
              <h3 className="mt-[18px] font-display text-[28px] font-normal leading-[1.02] tracking-[-0.01em]">{match.via_crush ? 'A mutual crush' : 'You two connected'}</h3>
              <p className="mt-1 text-sm text-dusk-400">Break the ice — pick one of these or write your own.</p>
              <div className="mt-[18px] flex w-full max-w-[340px] flex-col gap-2">
                {ICEBREAKERS.slice(0, 3).map((q, i) => (
                  <button key={q} style={{ animation: `rise .5s ${0.3 + i * 0.08}s both` }} onClick={() => send(q, 'icebreaker')} className="rounded-[14px] bg-surface px-3.5 py-3 text-left text-sm shadow-[inset_0_0_0_1px_#433632] transition-shadow hover:shadow-[inset_0_0_0_1px_#FF6B5B]">
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, i) => {
              const mine = m.sender_id === me
              const prev = messages[i - 1]
              const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString()
              const grouped = prev && prev.sender_id === m.sender_id && !newDay && +new Date(m.created_at) - +new Date(prev.created_at) < 120000
              if (m.kind === 'screenshot') {
                return (
                  <div key={m.id}>
                    {newDay && <p className="mb-1 mt-2.5 text-center text-[10px] uppercase tracking-[0.12em] text-dusk-600">{dayLabel(m.created_at)}</p>}
                    <p className="my-2.5 flex items-center justify-center gap-1.5 text-[12px] text-dusk-400">
                      <Camera size={14} weight="fill" className="text-ember-300" />
                      {mine ? 'You' : name} took a screenshot · {clockTime(m.created_at)}
                    </p>
                  </div>
                )
              }
              return (
                <div key={m.id}>
                  {newDay && <p className="mb-1 mt-2.5 text-center text-[10px] uppercase tracking-[0.12em] text-dusk-600">{dayLabel(m.created_at)}</p>}
                  <motion.div
                    initial={history.current.has(m.id) ? false : { opacity: 0, y: 14, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                    style={{ originX: mine ? 1 : 0, originY: 1 }}
                    className={`flex ${mine ? 'justify-end' : 'justify-start'} ${grouped ? 'mt-[3px]' : 'mt-2.5'}`}
                  >
                    <SwipeReply mine={mine} disabled={m.id.startsWith('tmp') || m.kind === 'call'} onReply={() => startReply(m)} flash={flash === m.id} id={`msg-${m.id}`}>
                      <Bubble
                        m={m}
                        mine={mine}
                        matchId={matchId}
                        quote={m.reply_to ? { m: byId.get(m.reply_to) ?? null, name: byId.get(m.reply_to)?.sender_id === me ? 'You' : name } : null}
                        onQuote={jumpTo}
                      />
                    </SwipeReply>
                  </motion.div>
                  {mine && m.id === lastMineRead?.id && m.read_at && (
                    <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-[3px] text-right text-[11px] text-dusk-500">Seen</motion.p>
                  )}
                </div>
              )
            })
          )}
          <AnimatePresence>
            {peerTyping && (
              <motion.div initial={{ opacity: 0, y: 14, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 22 }} className="mt-3 flex gap-1 self-start rounded-[18px_18px_18px_6px] bg-surface px-3.5 py-3">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="h-1.5 w-1.5 rounded-full bg-dusk-400" style={{ animation: `dot .9s ${i * 0.15}s infinite` }} />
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
          sendText()
        }}
        className="shrink-0 px-3 pb-[calc(var(--safe-bottom)+14px)] pt-2 sm:px-6"
      >
        <AnimatePresence>
          {replyTo && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mx-auto max-w-[680px] overflow-hidden">
              <div className="mb-2 flex items-center gap-2.5 rounded-[14px] bg-surface py-2 pl-3 pr-1.5 shadow-[inset_3px_0_0_#FF6B5B]">
                <ArrowBendUpLeft size={16} className="shrink-0 text-ember" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-medium text-ember-300">Replying to {replyTo.sender_id === me ? 'yourself' : name}</p>
                  <p className="truncate text-[13px] text-dusk-300">{snippet(replyTo)}</p>
                </div>
                <button type="button" onClick={() => setReplyTo(null)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-dusk-400 hover:bg-cream/[0.07]" aria-label="Cancel reply"><X size={15} /></button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {tools && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mx-auto max-w-[680px] overflow-hidden sm:hidden">
              <div className="mb-2 grid grid-cols-3 gap-2">
                {([['Stickers', 'stickers', Sticker], ['Icebreaker', 'ice', Sparkle], ['Meetup', 'meetup', CalendarPlus]] as const).map(([label, to, Icon]) => (
                  <button key={to} type="button" onClick={() => { setSheet(to); setTools(false) }} className="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-surface text-[13px] font-medium shadow-[inset_0_0_0_1px_rgba(255,236,220,.08)] active:scale-[.97]">
                    <Icon size={18} className="text-ember" /> {label}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mx-auto flex max-w-[680px] items-end gap-1.5">
          <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={() => setTools((v) => !v)} className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full transition-[color,background-color,transform] sm:hidden ${tools ? 'rotate-45 bg-cream/[0.08] text-ember' : 'text-dusk-400'}`} aria-label={tools ? 'Close tools' : 'Stickers, icebreakers and meetups'} aria-expanded={tools}>
            <Plus size={20} />
          </motion.button>
          <span className="hidden sm:contents">
            <ComposerBtn label="Icebreakers" onClick={() => setSheet('ice')}><Sparkle size={19} /></ComposerBtn>
            <ComposerBtn label="Plan a meetup" onClick={() => setSheet('meetup')}><CalendarPlus size={19} /></ComposerBtn>
            <ComposerBtn label="Stickers" onClick={() => setSheet('stickers')}><Sticker size={19} /></ComposerBtn>
          </span>
          <textarea
            ref={input}
            value={text}
            onChange={(e) => onType(e.target.value)}
            onFocus={() => setTools(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                sendText()
              }
              if (e.key === 'Escape' && replyTo) {
                e.stopPropagation()
                setReplyTo(null)
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder="Message"
            className="input max-h-32 min-h-[42px] flex-1 resize-none rounded-[21px] px-3.5 py-2.5"
          />
          <motion.button whileTap={{ scale: 0.85, rotate: -12 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }} disabled={!text.trim()} className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full bg-ember-grad text-cocoa shadow-[0_8px_22px_-8px_rgba(255,107,91,.8)] transition-opacity disabled:opacity-40" aria-label="Send">
            <PaperPlaneRight size={18} weight="fill" />
          </motion.button>
        </div>
      </form>

      {/* sheets */}
      <Sheet open={sheet === 'menu'} onClose={() => setSheet(null)} title={name}>
        <div className="flex flex-col gap-1">
          <MenuItem icon={<User size={18} />} label="View profile" onClick={() => setSheet('profile')} />
          <MenuItem icon={<Crosshair size={18} />} label="Precision Find" onClick={() => navigate(`/app/find/${matchId}`)} />
          {DELETE_CHAT_READY && <MenuItem icon={<Trash size={18} />} label="Delete chat" onClick={deleteChat} />}
          <MenuItem icon={<UserMinus size={18} />} label="Unmatch" onClick={unmatch} />
          <MenuItem icon={<Flag size={18} />} label="Block & report" danger onClick={() => setSheet('report')} />
        </div>
      </Sheet>

      <ReportSheet open={sheet === 'report'} name={name} onClose={() => setSheet(null)} onSubmit={block} />

      <Sheet open={sheet === 'profile'} onClose={() => setSheet(null)} wide>
        {peer.photos.length > 0 && (
          <div className="scrollbar-none -mx-5 mb-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5">
            {peer.photos.map((src) => (
              <img key={src} src={src} alt="" className="aspect-[3/4] w-[70%] shrink-0 snap-center rounded-card object-cover sm:w-[45%]" />
            ))}
          </div>
        )}
        <ProfileDetails profile={peer} shared={peer.interests.filter((i) => profile?.interests.includes(i))} />
      </Sheet>

      <Sheet open={sheet === 'ice'} onClose={() => setSheet(null)} title="Icebreakers">
        <div className="flex flex-col gap-2">
          {ICEBREAKERS.map((q, i) => (
            <motion.button key={q} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} onClick={() => { send(q, 'icebreaker'); setSheet(null) }} className="w-full rounded-[14px] bg-cream/[0.03] px-3.5 py-3 text-left text-sm shadow-[inset_0_0_0_1px_#433632] transition-shadow hover:shadow-[inset_0_0_0_1px_#FF6B5B]">
              {q}
            </motion.button>
          ))}
        </div>
      </Sheet>

      <StickerSheet
        open={sheet === 'stickers'}
        uid={me}
        onClose={() => setSheet(null)}
        onPick={(src) => {
          send('Sticker', 'sticker', { src }, replyTo?.id ?? null)
          setReplyTo(null)
          setSheet(null)
        }}
      />

      <MeetupSheet open={sheet === 'meetup'} onClose={() => setSheet(null)} onSend={(body, meta) => { send(body, 'meetup', meta); setSheet(null) }} />
    </div>
  )
}

type QuoteRef = { m: Message | null; name: string } | null

/** Swipe a message left or right (or use the hover arrow on a computer) to reply to it. */
function SwipeReply({ children, mine, disabled, onReply, flash, id }: { children: React.ReactNode; mine: boolean; disabled: boolean; onReply: () => void; flash: boolean; id: string }) {
  const x = useMotionValue(0)
  const fromLeft = useTransform(x, [0, 56], [0, 1])
  const fromRight = useTransform(x, [-56, 0], [1, 0])
  const leftScale = useTransform(x, [0, 56], [0.5, 1])
  const rightScale = useTransform(x, [-56, 0], [1, 0.5])
  const armed = useRef(false)
  return (
    <div id={id} className={`group relative flex w-full items-center rounded-[20px] transition-colors duration-500 ${mine ? 'justify-end' : 'justify-start'} ${flash ? 'bg-ember/[0.12]' : ''}`}>
      <motion.span style={{ opacity: fromLeft, scale: leftScale }} className="pointer-events-none absolute left-1 grid h-8 w-8 place-items-center rounded-full bg-cream/[0.08] text-ember-300">
        <ArrowBendUpLeft size={16} />
      </motion.span>
      <motion.span style={{ opacity: fromRight, scale: rightScale }} className="pointer-events-none absolute right-1 grid h-8 w-8 place-items-center rounded-full bg-cream/[0.08] text-ember-300">
        <ArrowBendUpLeft size={16} />
      </motion.span>
      {!disabled && mine && (
        <button type="button" onClick={onReply} className="mr-1 hidden h-8 w-8 shrink-0 place-items-center rounded-full text-dusk-500 hover:bg-cream/[0.07] hover:text-cream [@media(hover:hover)]:group-hover:grid" aria-label="Reply"><ArrowBendUpLeft size={16} /></button>
      )}
      <motion.div
        drag={disabled ? false : 'x'}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.5}
        dragSnapToOrigin
        style={{ x }}
        onDragStart={() => { armed.current = false }}
        onDrag={(_, info) => {
          // a light buzz the moment the swipe is far enough (Android; iPhones ignore it)
          if (!armed.current && Math.abs(info.offset.x) > 56) {
            armed.current = true
            navigator.vibrate?.(12)
          }
        }}
        onDragEnd={(_, info) => Math.abs(info.offset.x) > 56 && onReply()}
        className={`flex min-w-0 max-w-[82%] touch-pan-y select-none sm:select-text ${mine ? 'justify-end' : 'justify-start'}`}
      >
        {children}
      </motion.div>
      {!disabled && !mine && (
        <button type="button" onClick={onReply} className="ml-1 hidden h-8 w-8 shrink-0 place-items-center rounded-full text-dusk-500 hover:bg-cream/[0.07] hover:text-cream [@media(hover:hover)]:group-hover:grid" aria-label="Reply"><ArrowBendUpLeft size={16} /></button>
      )}
    </div>
  )
}

/** The message being answered, shown small at the top of a reply. */
function Quote({ q, mine, onQuote }: { q: NonNullable<QuoteRef>; mine: boolean; onQuote: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => q.m && onQuote(q.m.id)}
      className={`mb-1.5 block w-full min-w-[120px] rounded-[10px] px-2.5 py-1.5 text-left text-[12.5px] leading-snug ${mine ? 'bg-cocoa/[0.12] text-cocoa/80 shadow-[inset_2px_0_0_rgba(42,18,16,.45)]' : 'bg-cream/[0.06] text-dusk-300 shadow-[inset_2px_0_0_#FF6B5B]'}`}
    >
      <span className={`block font-semibold ${mine ? 'text-cocoa' : 'text-ember-300'}`}>{q.name}</span>
      <span className="line-clamp-2">{q.m ? snippet(q.m) : 'Original message'}</span>
    </button>
  )
}

/** Stickers from the other person's own photos stay blurred until tapped (pack stickers never are). */
function StickerBubble({ m, mine, quote, onQuote }: { m: Message; mine: boolean; quote: QuoteRef; onQuote: (id: string) => void }) {
  const custom = !!m.meta.custom
  const [shown, setShown] = useState(mine || !custom)
  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${m.id.startsWith('tmp') ? 'opacity-70' : ''}`}>
      {quote && <div className="w-[170px]"><Quote q={quote} mine={false} onQuote={onQuote} /></div>}
      <button type="button" onClick={() => setShown(true)} disabled={shown} className="relative h-[150px] w-[150px] overflow-hidden rounded-[18px]" aria-label={shown ? 'Sticker' : 'Tap to view sticker'}>
        <img src={String(m.meta.src ?? '')} alt="Sticker" draggable={false} className={`h-full w-full object-contain ${shown ? '' : 'scale-110 blur-xl'}`} />
        {!shown && <span className="absolute inset-0 grid place-items-center bg-ink/30 text-[12px] font-medium text-cream">Tap to view</span>}
      </button>
      <span className="mt-0.5 text-[10px] text-dusk-500">{clockTime(m.created_at)}</span>
    </div>
  )
}

function Bubble({ m, mine, matchId, quote, onQuote }: { m: Message; mine: boolean; matchId: string; quote: QuoteRef; onQuote: (id: string) => void }) {
  if (m.kind === 'sticker') return <StickerBubble m={m} mine={mine} quote={quote} onQuote={onQuote} />
  if (m.kind === 'call') {
    const Icon = mine ? PhoneOutgoing : PhoneIncoming
    return (
      <div className="flex items-center gap-2.5 rounded-card bg-surface px-3.5 py-2.5 text-sm">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-dusk-800"><Icon size={16} /></span>
        <div>
          <p className="font-medium">{m.body}</p>
          <p className="text-[11px] text-dusk-500">{clockTime(m.created_at)}</p>
        </div>
      </div>
    )
  }
  if (m.kind === 'meetup') {
    const spot = SPOTS.find((s) => s.id === m.meta.spot_id)
    const at = m.meta.at ? new Date(String(m.meta.at)) : null
    return (
      <div className="w-[270px] overflow-hidden rounded-card bg-[radial-gradient(120%_140%_at_0%_0%,color-mix(in_srgb,#FF6B5B_22%,#2C1F21),#2C1F21_70%)] shadow-[inset_0_0_0_1px_#A8402F]">
        <div className="p-3.5">
          <p className="text-[10px] uppercase tracking-[0.12em] text-ember">Meetup plan</p>
          <p className="mt-1 flex items-center gap-1.5 text-[19px] font-medium">{spot && <Glyph e={spot.emoji} size={18} className="text-ember-300" />}{spot ? spot.name : 'Somewhere on campus'}</p>
          {at && <p className="mt-0.5 text-[13px] text-dusk-300">{at.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>}
          {m.body && m.body !== 'Meetup' && <p className="mt-1.5 text-[13px] text-dusk-400">“{m.body}”</p>}
        </div>
        <Link to={`/app/find/${matchId}${spot ? `?spot=${spot.id}` : ''}`} className="flex items-center justify-center gap-1.5 border-t border-ember-800 py-[11px] text-[13px] font-medium text-ember transition hover:bg-ember/10">
          <MapPin size={16} /> Find each other there
        </Link>
      </div>
    )
  }
  return (
    <div className={`max-w-full whitespace-pre-wrap break-words px-[13px] py-[9px] text-[14.5px] leading-[1.45] ${mine ? 'rounded-[18px_18px_6px_18px] bg-ember-grad text-cocoa' : 'rounded-[18px_18px_18px_6px] bg-surface text-cream shadow-[inset_0_0_0_1px_rgba(255,236,220,.06)]'} ${m.id.startsWith('tmp') ? 'opacity-70' : ''}`}>
      {quote && <Quote q={quote} mine={mine} onQuote={onQuote} />}
      {m.kind === 'icebreaker' && <span className={`mb-0.5 flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] ${mine ? 'text-cocoa/70' : 'text-ember-300'}`}><Sparkle size={11} weight="fill" /> Icebreaker</span>}
      {m.body}
      <span className={`ml-2 inline-block text-[10px] ${mine ? 'text-cocoa/60' : 'text-dusk-500'}`}>{clockTime(m.created_at)}</span>
    </div>
  )
}

/** Pick a reason, say what happened, then block and report in one step. */
function ReportSheet({ open, name, onClose, onSubmit }: { open: boolean; name: string; onClose: () => void; onSubmit: (reason: string, details: string) => Promise<void> }) {
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const needsDetails = reason === 'Something else'
  const ready = !!reason && (!needsDetails || details.trim().length >= 5)
  return (
    <Sheet open={open} onClose={onClose} title="Block & report">
      <p className="mb-4 text-sm text-dusk-400">{name} won’t be able to see you or message you again. They won’t be told who reported them.</p>
      <p className="label">What happened?</p>
      <div className="space-y-2">
        {REPORT_REASONS.map((r) => (
          <button key={r} type="button" onClick={() => setReason(r)} className={`w-full rounded-[14px] px-3.5 py-3 text-left font-medium transition-shadow ${reason === r ? 'bg-[color-mix(in_srgb,#FF6B5B_10%,#2C1F21)] text-ember shadow-[inset_0_0_0_1px_#FF6B5B]' : 'bg-cream/[0.03] shadow-[inset_0_0_0_1px_#433632] hover:shadow-[inset_0_0_0_1px_#A8402F]'}`}>
            {r}
          </button>
        ))}
      </div>
      <label className="label mt-5" htmlFor="report-details">Tell us more {needsDetails ? '' : '(optional)'}</label>
      <textarea
        id="report-details"
        className="input min-h-[96px] py-3"
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        maxLength={1000}
        placeholder="What did they say or do? Anything that helps the dorcmeet team look into it."
      />
      <p className="mt-1 text-right text-[11px] text-dusk-500">{details.length}/1000</p>
      <button
        type="button"
        className="btn mt-3 h-12 w-full border border-ember/40 bg-ember/15 text-[15px] text-ember hover:bg-ember/25"
        disabled={!ready || busy}
        onClick={async () => {
          setBusy(true)
          await onSubmit(reason, details.trim())
          setBusy(false)
        }}
      >
        {busy ? 'Reporting…' : `Block & report ${name}`}
      </button>
      {needsDetails && details.trim().length < 5 && <p className="mt-2 text-center text-xs text-dusk-500">Please describe what happened.</p>}
    </Sheet>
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
      <p className="mb-4 text-sm text-dusk-400">Busy, public spots are best for a first meet.</p>
      <div className="grid grid-cols-2 gap-2">
        {SPOTS.map((s) => (
          <button key={s.id} onClick={() => setSpot(s.id)} className={`rounded-[14px] p-3 text-left transition-[box-shadow,background-color] duration-300 ${spot === s.id ? 'bg-[color-mix(in_srgb,#FF6B5B_10%,#2C1F21)] shadow-[inset_0_0_0_1px_#FF6B5B]' : 'bg-cream/[0.03] shadow-[inset_0_0_0_1px_#433632]'}`}>
            <Glyph e={s.emoji} size={20} className={spot === s.id ? 'text-ember' : 'text-dusk-400'} />
            <p className={`mt-1 text-sm font-medium ${spot === s.id ? 'text-ember' : ''}`}>{s.name}</p>
            <p className="text-xs text-dusk-500">{s.hint}</p>
          </button>
        ))}
      </div>
      <label className="label mt-5" htmlFor="at">When</label>
      <input id="at" type="datetime-local" className="input h-11" value={at} onChange={(e) => setAt(e.target.value)} />
      <label className="label mt-4" htmlFor="note">Note (optional)</label>
      <input id="note" className="input h-11" value={note} onChange={(e) => setNote(e.target.value)} placeholder="I’ll be in a navy shirt" maxLength={120} />
      <button className="btn-primary mt-5 h-12 w-full text-[15px]" disabled={!at || isNaN(+new Date(at))} onClick={() => onSend(note.trim() || 'Meetup', { spot_id: spot, at: new Date(at).toISOString() })}>
        Send plan
      </button>
    </Sheet>
  )
}

function HeaderBtn({ children, label, onClick, accent }: { children: React.ReactNode; label: string; onClick: () => void; accent?: boolean }) {
  return (
    <motion.button whileTap={{ scale: 0.88 }} onClick={onClick} className={`grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full transition-colors hover:bg-cream/[0.07] ${accent ? 'text-ember' : 'text-cream'}`} aria-label={label} title={label}>
      {children}
    </motion.button>
  )
}

function ComposerBtn({ children, label, onClick }: { children: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={onClick} className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full text-dusk-400 transition-colors hover:bg-cream/[0.07] hover:text-ember" aria-label={label} title={label}>
      {children}
    </motion.button>
  )
}

function MenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-[14px] px-3.5 py-3 text-left font-medium transition hover:bg-cream/[0.05] ${danger ? 'text-ember' : ''}`}>
      {icon} {label}
    </button>
  )
}
