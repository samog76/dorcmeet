import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { Match, MatchWithPeer, Message, Profile } from '../lib/types'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'
import { useDiscreet } from './DiscreetContext'
import { displayName } from '../lib/util'
import { syncPush } from '../lib/push'

type MessageListener = (m: Message) => void

interface InboxState {
  matches: MatchWithPeer[]
  loading: boolean
  unreadTotal: number
  crushCount: number
  refresh: () => Promise<void>
  onMessage: (cb: MessageListener) => () => void
  markRead: (matchId: string) => void
  activeMatch: React.MutableRefObject<string | null>
  /** matches this device just created by swiping (it shows its own celebration) */
  ownMatches: React.MutableRefObject<Set<string>>
}

const Ctx = createContext<InboxState | null>(null)

export function InboxProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const me = session?.user.id
  const toast = useToast()
  const { discreet } = useDiscreet()
  const discreetRef = useRef(discreet)
  discreetRef.current = discreet
  const [matches, setMatches] = useState<MatchWithPeer[]>([])
  const [loading, setLoading] = useState(true)
  const [crushCount, setCrushCount] = useState(0)
  const listeners = useRef(new Set<MessageListener>())
  const activeMatch = useRef<string | null>(null)
  const ownMatches = useRef(new Set<string>())
  const matchesRef = useRef(matches)
  matchesRef.current = matches

  const refresh = useCallback(async () => {
    if (!me) return
    const { data: ms } = await supabase.from('matches').select('*').order('last_message_at', { ascending: false })
    const list = (ms ?? []) as Match[]
    const peerIds = list.map((m) => (m.user_a === me ? m.user_b : m.user_a))
    const [{ data: peers }, { data: summary }, { data: crushes }] = await Promise.all([
      peerIds.length ? supabase.from('profiles').select('*').in('id', peerIds) : Promise.resolve({ data: [] }),
      // each chat's newest message and unread count, however many messages the other chats have
      list.length ? supabase.rpc('inbox_summary') : Promise.resolve({ data: [] }),
      supabase.rpc('crush_count'),
    ])
    const byId = new Map(((peers ?? []) as Profile[]).map((p) => [p.id, p]))
    const sums = new Map(((summary ?? []) as { match_id: string; last: Message | null; unread: number }[]).map((x) => [x.match_id, x]))
    const enriched: MatchWithPeer[] = list
      .map((m) => {
        const peer = byId.get(m.user_a === me ? m.user_b : m.user_a)
        if (!peer) return null
        const sum = sums.get(m.id)
        return { ...m, peer, last: sum?.last ?? null, unread: sum?.unread ?? 0 }
      })
      .filter(Boolean) as MatchWithPeer[]
    setMatches(enriched)
    setCrushCount(typeof crushes === 'number' ? crushes : 0)
    setLoading(false)
  }, [me])

  useEffect(() => {
    if (!me) {
      setMatches([])
      return
    }
    refresh()
    const ch = supabase
      .channel(`inbox:${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => {
        const m = p.new as Message
        listeners.current.forEach((l) => l(m))
        const known = matchesRef.current.find((x) => x.id === m.match_id)
        if (!known) {
          refresh()
          return
        }
        const isActive = activeMatch.current === m.match_id
        setMatches((all) =>
          all
            .map((x) =>
              x.id === m.match_id
                ? { ...x, last: m, last_message_at: m.created_at, unread: x.unread + (m.sender_id !== me && !isActive ? 1 : 0) }
                : x,
            )
            .sort((a, b) => +new Date(b.last_message_at) - +new Date(a.last_message_at)),
        )
        if (m.sender_id !== me && !isActive && m.kind !== 'call') {
          toast(discreetRef.current ? 'New note in your planner' : `${displayName(known.peer)}: ${m.kind === 'sticker' ? 'sent a sticker' : m.body.slice(0, 60)}`)
          if (navigator.vibrate) navigator.vibrate(30)
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'matches' }, (p) => {
        refresh()
        const id = (p.new as Match).id
        // the swipe RPC usually returns before this event; give it a moment before deciding
        setTimeout(() => {
          if (!ownMatches.current.has(id)) toast(discreetRef.current ? 'Planner synced' : 'You have a new connection', 'success')
        }, 800)
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'matches' }, () => refresh())
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
    // discreet is read through a ref: toggling it must not tear down the live connection
  }, [me, refresh, toast])

  const onMessage = useCallback((cb: MessageListener) => {
    listeners.current.add(cb)
    return () => {
      listeners.current.delete(cb)
    }
  }, [])

  const markRead = useCallback((matchId: string) => {
    setMatches((all) => all.map((x) => (x.id === matchId ? { ...x, unread: 0 } : x)))
    supabase.rpc('mark_read', { m: matchId }).then(() => {})
  }, [])

  const unreadTotal = useMemo(() => matches.reduce((n, m) => n + m.unread, 0), [matches])

  // home-screen icon badge with the unread count, where supported
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    if (unreadTotal > 0) nav.setAppBadge?.(unreadTotal).catch(() => {})
    else nav.clearAppBadge?.().catch(() => {})
  }, [unreadTotal])

  // this device's notifications follow whoever is signed in on it
  useEffect(() => {
    if (me) syncPush()
  }, [me])

  return (
    <Ctx.Provider value={{ matches, loading, unreadTotal, crushCount, refresh, onMessage, markRead, activeMatch, ownMatches }}>
      {children}
    </Ctx.Provider>
  )
}

export function useInbox() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useInbox outside provider')
  return v
}
