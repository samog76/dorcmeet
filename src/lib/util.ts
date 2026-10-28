import type { Profile } from './types'

export function age(p: Pick<Profile, 'birth_year'>) {
  return p.birth_year ? new Date().getFullYear() - p.birth_year : null
}

export function displayName(p: Pick<Profile, 'first_name' | 'alias'> | null | undefined) {
  if (!p) return 'Someone'
  return p.first_name || p.alias || 'Someone'
}

export function initials(p: Pick<Profile, 'first_name' | 'alias'> | null | undefined) {
  return displayName(p).slice(0, 1).toUpperCase()
}

export function isOnline(p: Pick<Profile, 'last_seen'>) {
  return Date.now() - new Date(p.last_seen).getTime() < 5 * 60 * 1000
}

export function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  if (s < 604800) return `${Math.floor(s / 86400)}d`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** "5m ago", or "just now" when it's under a minute. */
export function ago(iso: string) {
  const t = timeAgo(iso)
  return t === 'now' ? 'just now' : /^\d/.test(t) ? `${t} ago` : `on ${t}`
}

export function clockTime(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** Deterministic gradient for avatar fallbacks. */
export function hueFor(id: string) {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360
  return h
}

const ADJ = ['Quiet', 'Golden', 'Midnight', 'Velvet', 'Lunar', 'Amber', 'Indigo', 'Gentle', 'Silver', 'Cosmic']
const NOUN = ['Owl', 'Comet', 'Lily', 'Falcon', 'Sparrow', 'Orchid', 'Fox', 'Willow', 'Nova', 'Heron']
export function randomAlias() {
  return `${ADJ[Math.floor(Math.random() * ADJ.length)]} ${NOUN[Math.floor(Math.random() * NOUN.length)]}`
}

/** babcock.edu.ng or any subdomain of it (e.g. student.babcock.edu.ng). Mirrors the DB check. */
export function isBabcockEmail(email: string) {
  return /^[^\s@]+@([a-z0-9-]+\.)*babcock\.edu\.ng$/i.test(email.trim())
}
