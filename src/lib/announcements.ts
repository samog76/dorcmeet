import { supabase } from './supabase'
import { compress } from './photos'

/** A poster or piece of news from the dorcmeet team, shown in the bell. */
export interface Announcement {
  id: string
  title: string
  body: string
  image_url: string | null
  link_url: string | null
  pinned: boolean
  published: boolean
  created_at: string
  /** when it went out as a phone notification (each post can only be pushed once) */
  pushed_at: string | null
}

const SEEN = 'dm.ann.seen'

/** Published announcements, pinned first then newest (admins also get their drafts). */
export async function loadAnnouncements() {
  const { data, error } = await supabase.from('announcements').select('*').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(50)
  if (error) throw error
  return (data ?? []) as Announcement[]
}

/** When this device last opened the bell; everything newer counts as unread. */
export function lastSeen() {
  try {
    return localStorage.getItem(SEEN) ?? ''
  } catch {
    return ''
  }
}

export function markSeen(items: Announcement[]) {
  const newest = items.reduce((m, a) => (a.created_at > m ? a.created_at : m), lastSeen())
  try {
    localStorage.setItem(SEEN, newest)
  } catch {
    /* storage unavailable: the dot just comes back next time */
  }
}

export const unreadCount = (items: Announcement[], seen: string) => items.filter((a) => a.published && a.created_at > seen).length

// ---------- admin ----------

export type AnnouncementDraft = Pick<Announcement, 'title' | 'body' | 'image_url' | 'link_url' | 'pinned' | 'published'>

export async function createAnnouncement(d: AnnouncementDraft) {
  const { data, error } = await supabase.from('announcements').insert(d).select('id').single()
  if (error) throw new Error(error.message)
  return (data as { id: string }).id
}

/** Sends a published announcement to every student's phone, once. Returns how many devices got it. */
export async function pushAnnouncement(id: string) {
  const { data, error } = await supabase.functions.invoke('push-send', { body: { announce: id } })
  if (error) {
    const status = (error as { context?: Response }).context?.status
    throw new Error(status === 409 ? 'Already sent (or hidden), so it wasn’t sent again.' : 'Couldn’t send the notification. Try again.')
  }
  return data as { sent: number; devices: number; students: number }
}

export async function updateAnnouncement(id: string, patch: Partial<AnnouncementDraft>) {
  const { error } = await supabase.from('announcements').update(patch).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deleteAnnouncement(a: Announcement) {
  const { error } = await supabase.from('announcements').delete().eq('id', a.id)
  if (error) throw new Error(error.message)
  const marker = '/object/public/announcements/'
  const i = a.image_url?.indexOf(marker) ?? -1
  if (a.image_url && i !== -1) await supabase.storage.from('announcements').remove([a.image_url.slice(i + marker.length)])
}

/** Uploads a poster (resized like profile photos) and returns its public URL. */
export async function uploadAnnouncementImage(file: File) {
  const blob = await compress(file)
  const path = `${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`
  const { error } = await supabase.storage.from('announcements').upload(path, blob, { contentType: blob.type, upsert: false })
  if (error) throw new Error(error.message)
  return supabase.storage.from('announcements').getPublicUrl(path).data.publicUrl
}
