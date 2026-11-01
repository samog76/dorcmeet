import { useCallback, useEffect, useRef, useState } from 'react'
import { type Announcement, lastSeen, loadAnnouncements, markSeen, unreadCount } from '../lib/announcements'

/** The bell's feed: loads on sign-in and again when the app comes back to the foreground. */
export function useAnnouncements(userId: string | undefined) {
  const [items, setItems] = useState<Announcement[]>([])
  const [seen, setSeen] = useState(lastSeen)
  const [open, setOpen] = useState(false)
  // what counted as new when the sheet opened, so "New" tags stay put while reading
  const [newSince, setNewSince] = useState('')
  const fetchedAt = useRef(0)

  const refresh = useCallback(() => {
    if (!userId || Date.now() - fetchedAt.current < 60_000) return
    fetchedAt.current = Date.now()
    loadAnnouncements().then(setItems).catch(() => { fetchedAt.current = 0 })
  }, [userId])

  useEffect(() => {
    refresh()
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const show = () => {
    setNewSince(seen)
    setOpen(true)
    markSeen(items)
    setSeen(lastSeen())
  }

  return { items, unread: unreadCount(items, seen), open, show, close: () => setOpen(false), newSince }
}
