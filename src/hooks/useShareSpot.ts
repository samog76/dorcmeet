import { useEffect, useRef, useState } from 'react'
import { useGeo } from './useGeo'
import { placeFor } from '../lib/places'
import { onSharingChange, publishSpot, sharingSpot } from '../lib/presence'

const REFRESH_MS = 5 * 60 * 1000

/** While "Share my spot" is on and the app is in front, keep the user's campus place up to date. */
export function useShareSpot(userId: string | undefined) {
  const [on, setOn] = useState(sharingSpot)
  const [visible, setVisible] = useState(document.visibilityState === 'visible')
  const { fix } = useGeo(on && visible && !!userId)
  const last = useRef<{ place: string; at: number } | null>(null)

  useEffect(() => onSharingChange(() => setOn(sharingSpot())), [])
  useEffect(() => {
    const v = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', v)
    return () => document.removeEventListener('visibilitychange', v)
  }, [])

  useEffect(() => {
    if (!on) last.current = null
  }, [on])

  useEffect(() => {
    if (!on || !fix || !userId) return
    // a fix worse than ±150 m can't tell buildings apart; wait for a better one
    if (fix.acc > 150) return
    const place = placeFor(fix)
    const prev = last.current
    if (prev && prev.place === place && Date.now() - prev.at < REFRESH_MS) return
    last.current = { place, at: Date.now() }
    publishSpot(userId, place)
  }, [on, fix, userId])

  return on
}
