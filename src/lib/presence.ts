import { supabase } from './supabase'

/**
 * "Share my spot": connections see which campus place you're at (never coordinates), refreshed while
 * dorcmeet is open. The server hides a spot two hours after its last update.
 */
const KEY = 'dm.presence'
const EVENT = 'dm:presence'

export interface FriendSpot { userId: string; placeId: string; at: string }

export function sharingSpot() {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export async function setSharingSpot(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    /* private mode: the toggle just won't survive a reload */
  }
  window.dispatchEvent(new Event(EVENT))
  if (!on) await clearSpot()
}

export function onSharingChange(fn: () => void) {
  window.addEventListener(EVENT, fn)
  return () => window.removeEventListener(EVENT, fn)
}

export async function publishSpot(userId: string, placeId: string) {
  await supabase.from('campus_presence').upsert({ user_id: userId, place_id: placeId })
}

export async function clearSpot() {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (id) await supabase.from('campus_presence').delete().eq('user_id', id)
}

/** Spots of connections who are sharing (row-level security returns only those). */
export async function friendSpots(me: string): Promise<FriendSpot[]> {
  const { data } = await supabase.from('campus_presence').select('user_id, place_id, updated_at').neq('user_id', me)
  return (data ?? []).map((r) => ({ userId: r.user_id, placeId: r.place_id, at: r.updated_at }))
}
