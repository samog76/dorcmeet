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
/** warm photo stand-ins from the 2026 palette, picked per person so a card always looks the same */
export const TONES = [
  'radial-gradient(120% 90% at 30% 15%, hsl(12 85% 62%), hsl(352 60% 32%) 60%, hsl(345 40% 14%))',
  'radial-gradient(120% 90% at 70% 15%, hsl(38 95% 62%), hsl(16 70% 40%) 58%, hsl(350 40% 15%))',
  'radial-gradient(120% 90% at 30% 20%, hsl(168 55% 52%), hsl(195 45% 26%) 60%, hsl(220 30% 13%))',
  'radial-gradient(120% 90% at 65% 12%, hsl(330 70% 64%), hsl(350 55% 34%) 58%, hsl(345 40% 14%))',
  'radial-gradient(120% 90% at 40% 15%, hsl(24 90% 60%), hsl(40 80% 38%) 60%, hsl(20 40% 13%))',
]
export const toneFor = (id: string) => TONES[hueFor(id) % TONES.length]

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

/** Babcock student addresses only (…@student.babcock.edu.ng). Mirrors the DB check. */
export const STUDENT_DOMAIN = 'student.babcock.edu.ng'
export function isBabcockEmail(email: string) {
  return /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?@student\.babcock\.edu\.ng$/.test(email.normalize('NFKC').trim().toLowerCase())
}
