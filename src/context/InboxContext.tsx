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
  /** matches this device just created by swiping */
  ownMatches: React.MutableRefObject<Set<string>>
  /** the "It's mutual" celebration being shown, if any */
  celebration: Celebration | null
  /** show the celebration for a new match (ignored if it's already been shown) */
  celebrate: (c: Celebration) => void
  /** close the celebration (the next waiting one, if any, follows) */
  endCelebration: () => void
}

export interface Celebration {
  peer: Profile
  matchId: string
  crush: boolean
}

// matches this device has already celebrated, per account. v2: v1 marked every existing match as seen
// on first open, so the matches students missed before every match celebrated never showed.
const seenKey = (me: string) => `dm.matches.seen.v2.${me}`
const oldKey = (me: string) => `dm.matches.seen.${me}`
function loadSeen(me: string, key = seenKey(me)): Set<string> | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? new Set(JSON.parse(raw) as string[]) : null
  } catch {
    return null
  }
}
function saveSeen(me: string, seen: Set<string>) {
  try {
    localStorage.setItem(seenKey(me), JSON.stringify([...seen].slice(-300)))
    localStorage.removeItem(oldKey(me))
  } catch {
    /* private mode: they may see a celebration again, that's all */
  }
}

// before this moment only the swiper of a Discover match saw the celebration
const EVERY_MATCH_SINCE = Date.parse('2026-11-01T18:34:00Z')
// until then, a device starting fresh replays the matches its student missed (all but their first)
const REPLAY_UNTIL = Date.parse('2026-11-15T00:00:00Z')

/** What a device that has never tracked matches counts as already seen. */
function firstSeen(me: string, list: MatchWithPeer[]): Set<string> {
  if (Date.now() > REPLAY_UNTIL) return new Set(list.map((m) => m.id))
  const seen = new Set<string>()
  const first = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at))[0]
  if (first) seen.add(first.id) // they saw their first match celebrate
  // matches since every match celebrates were already shown by the version before this one
  const before = loadSeen(me, oldKey(me))
  for (const m of list) if (before?.has(m.id) && Date.parse(m.created_at) >= EVERY_MATCH_SINCE) seen.add(m.id)
  return seen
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
  const [celebration, setCelebration] = useState<Celebration | null>(null)
  const waiting = useRef<Celebration[]>([])
  const seen = useRef<Set<string> | null>(null)
  // celebrations shown or waiting in this session
  const shown = useRef(new Set<string>())

  const celebrate = useCallback(
    (c: Celebration) => {
      if (!me) return
      seen.current ??= loadSeen(me)
      if (seen.current) {
        if (seen.current.has(c.matchId)) return
        seen.current.add(c.matchId)
        saveSeen(me, seen.current)
      } else {
        // the list hasn't loaded yet: the match list's first load leaves out ownMatches, so remember it there
        if (ownMatches.current.has(c.matchId) && shown.current.has(c.matchId)) return
        ownMatches.current.add(c.matchId)
      }
      shown.current.add(c.matchId)
      setCelebration((cur) => {
        if (!cur) return c
        waiting.current.push(c)
        return cur
      })
    },
    [me],
  )
  const endCelebration = useCallback(() => setCelebration(waiting.current.shift() ?? null), [])

  // celebrate matches this device hasn't shown yet (e.g. the other person matched while we were away)
  const announceNew = useCallback(
    (list: MatchWithPeer[]) => {
      // ignore a stale list left over from another account
      if (!me || list.some((m) => m.user_a !== me && m.user_b !== me)) return
      const stored = seen.current ?? loadSeen(me) ?? firstSeen(me, list)
      seen.current = stored
      // in discreet mode nothing pops up; they're celebrated once it's switched off
      if (discreetRef.current) return
      // matches made on this device celebrated as they happened
      for (const m of list) if (ownMatches.current.has(m.id)) stored.add(m.id)
      const fresh = list.filter((m) => !stored.has(m.id))
      fresh.sort((a, b) => a.created_at.localeCompare(b.created_at))
      // a long time away shouldn't mean a long line of pop-ups: the newest three, the rest just appear in Chats
      for (const m of fresh.slice(0, -3)) stored.add(m.id)
      for (const m of fresh.slice(-3)) celebrate({ peer: m.peer, matchId: m.id, crush: m.via_crush })
      saveSeen(me, stored)
    },
    [me, celebrate],
  )
  const refresh = useCallback(async () => {
    if (!me) return
    const { data: ms, error: msError } = await supabase.from('matches').select('*').order('last_message_at', { ascending: false })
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
    // a failed load must not count as "no matches yet"
    if (!msError) announceNew(enriched)
    setCrushCount(typeof crushes === 'number' ? crushes : 0)
    setLoading(false)
  }, [me, announceNew])

  // matches that arrived while discreet mode was on pop up once it's switched off
  useEffect(() => {
    if (!discreet && !loading) announceNew(matchesRef.current)
  }, [discreet, loading, announceNew])

  // another account signing in on this device starts with its own list
  useEffect(() => {
    seen.current = null
    shown.current = new Set()
    waiting.current = []
    setCelebration(null)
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
        const id = (p.new as Match).id
        // the swipe RPC usually returns before this event; wait a moment so a match made on this
        // device celebrates from the swipe, then the refreshed list pops up anything new
        setTimeout(() => {
          if (discreetRef.current && !ownMatches.current.has(id)) toast('Planner synced', 'success')
          refresh()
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
    <Ctx.Provider value={{ matches, loading, unreadTotal, crushCount, refresh, onMessage, markRead, activeMatch, ownMatches, celebration, celebrate, endCelebration }}>
      {children}
    </Ctx.Provider>
  )
}

export function useInbox() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useInbox outside provider')
  return v
}
