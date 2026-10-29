import { CAMPUSES, type CampusId } from './campus'
import { distance } from './geo'

/**
 * The 3D campus. OpenStreetMap has the roads, paths and a named point for each building at Babcock,
 * but almost no building outlines, so each place gets a stylised footprint at its real position.
 * Sizes are approximate; heights are storeys × ~3.5 m.
 */
export type PlaceKind = 'hall' | 'study' | 'food' | 'social' | 'admin' | 'worship' | 'sport' | 'park'
type Shape = 'rect' | 'half-disc' | 'stadium' | 'courtyard' | 'flat'

export interface Place {
  id: string
  name: string
  short: string
  kind: PlaceKind
  emoji: string
  lat: number
  lng: number
  /** footprint in metres: width (east-west before rotation), depth, height */
  w: number
  d: number
  h: number
  rot?: number
  shape?: Shape
  /** shown at every zoom; the rest appear as you zoom in */
  landmark?: boolean
  /** which Babcock campus it is on (main unless said otherwise) */
  campus?: CampusId
}

const hall = (id: string, name: string, lat: number, lng: number, rot = 0): Place => ({
  id, name: `${name} Hall`, short: name, kind: 'hall', emoji: '🏠', lat, lng, w: 44, d: 15, h: 13, rot,
})

/**
 * Iperu campus (Law & Security Studies), on the Iperu–Ilishan road. Nothing there is mapped on
 * OpenStreetMap, so positions and footprints are traced from satellite imagery; the buildings
 * line up with the road (about 29° off east-west). Which hostel block is which hall is a best guess.
 */
const IPERU_ROT = -29
const iperu = (p: Omit<Place, 'campus' | 'rot'> & { rot?: number }): Place => ({ rot: IPERU_ROT, ...p, campus: 'iperu' })
const IPERU: Place[] = [
  iperu({ id: 'iperu-law', name: 'School of Law & Security Studies', short: 'Law School', kind: 'study', emoji: '📚', lat: 6.90579, lng: 3.68464, w: 72, d: 24, h: 15, rot: IPERU_ROT + 90, landmark: true }),
  iperu({ id: 'iperu-hall', name: 'Iperu Auditorium', short: 'Auditorium', kind: 'social', emoji: '🏛️', lat: 6.90646, lng: 3.68327, w: 38, d: 36, h: 11, landmark: true }),
  iperu({ id: 'iperu-block', name: 'Lecture Block', short: 'Lecture Block', kind: 'study', emoji: '🎓', lat: 6.90525, lng: 3.68371, w: 110, d: 18, h: 7 }),
  iperu({ id: 'iperu-field', name: 'Iperu Sports Field', short: 'Field', kind: 'sport', emoji: '🏟️', lat: 6.90598, lng: 3.68397, w: 110, d: 95, h: 0.3, shape: 'flat', landmark: true }),
  iperu({ id: 'iperu-courts', name: 'Iperu Courts', short: 'Courts', kind: 'sport', emoji: '🏀', lat: 6.90659, lng: 3.68295, w: 36, d: 34, h: 0.4 }),
  iperu({ id: 'iperu-gate', name: 'Iperu Campus Gate', short: 'Gate', kind: 'admin', emoji: '🏢', lat: 6.90702, lng: 3.68401, w: 14, d: 8, h: 5 }),
  iperu({ id: 'gamaliel', name: 'Gamaliel Hall', short: 'Gamaliel', kind: 'hall', emoji: '🏠', lat: 6.90497, lng: 3.68313, w: 56, d: 46, h: 10, shape: 'courtyard', landmark: true }),
  iperu({ id: 'justice-deborah', name: 'Justice Deborah Hall', short: 'Justice Deborah', kind: 'hall', emoji: '🏠', lat: 6.90473, lng: 3.68356, w: 56, d: 46, h: 10, shape: 'courtyard', landmark: true }),
]

export const PLACES: Place[] = [
  { id: 'library', name: 'Laz Otti Library', short: 'Library', kind: 'study', emoji: '📚', lat: 6.89216, lng: 3.72233, w: 52, d: 38, h: 20, landmark: true },
  { id: 'cafeteria', name: 'School Cafeteria', short: 'Cafeteria', kind: 'food', emoji: '🍽️', lat: 6.89268, lng: 3.7236, w: 42, d: 28, h: 9, landmark: true },
  { id: 'busa', name: 'BUSA House', short: 'BUSA', kind: 'social', emoji: '🏛️', lat: 6.89205, lng: 3.72376, w: 30, d: 22, h: 11, landmark: true },
  { id: 'amphitheatre', name: 'Amphitheatre', short: 'Amphitheatre', kind: 'social', emoji: '🎭', lat: 6.89088, lng: 3.72242, w: 44, d: 44, h: 4, shape: 'half-disc', landmark: true },
  { id: 'stadium', name: 'Babcock Stadium', short: 'Stadium', kind: 'sport', emoji: '🏟️', lat: 6.89472, lng: 3.7277, w: 150, d: 100, h: 6, shape: 'stadium', landmark: true },
  { id: 'eah', name: 'EAH', short: 'EAH', kind: 'study', emoji: '🎓', lat: 6.89023, lng: 3.72055, w: 56, d: 24, h: 14, landmark: true },
  { id: 'senate', name: 'Senate Building', short: 'Senate', kind: 'admin', emoji: '🏢', lat: 6.88884, lng: 3.72189, w: 48, d: 28, h: 22, landmark: true },
  { id: 'church', name: 'Pioneer SDA Church', short: 'Church', kind: 'worship', emoji: '⛪', lat: 6.88961, lng: 3.7196, w: 42, d: 28, h: 18, rot: 4, landmark: true },
  { id: 'bbs', name: 'Babcock Business School', short: 'BBS', kind: 'study', emoji: '💼', lat: 6.89082, lng: 3.72391, w: 38, d: 30, h: 14 },
  { id: 'new-horizon', name: 'New Horizon', short: 'New Horizon', kind: 'study', emoji: '💻', lat: 6.89034, lng: 3.72318, w: 28, d: 26, h: 12 },
  { id: 'bursary', name: 'Bursary', short: 'Bursary', kind: 'admin', emoji: '🧾', lat: 6.8901, lng: 3.72289, w: 20, d: 14, h: 9 },
  { id: 'science', name: 'Science & Technology', short: 'Sci & Tech', kind: 'study', emoji: '🔬', lat: 6.88872, lng: 3.72255, w: 46, d: 22, h: 16 },
  { id: 'mall', name: 'BU Mall', short: 'BU Mall', kind: 'food', emoji: '🛍️', lat: 6.89124, lng: 3.72044, w: 34, d: 20, h: 8, landmark: true },
  { id: 'banks', name: 'Banks Cluster', short: 'Banks', kind: 'admin', emoji: '🏦', lat: 6.8908, lng: 3.72073, w: 28, d: 14, h: 8 },
  { id: 'guest-house', name: 'Babcock Guest House', short: 'Guest House', kind: 'admin', emoji: '🛎️', lat: 6.89051, lng: 3.71992, w: 30, d: 16, h: 12 },
  { id: 'high-school', name: 'BU High School', short: 'High School', kind: 'study', emoji: '🏫', lat: 6.89011, lng: 3.71897, w: 38, d: 22, h: 10 },
  { id: 'basketball', name: 'Basketball Court', short: 'Basketball', kind: 'sport', emoji: '🏀', lat: 6.89393, lng: 3.72842, w: 28, d: 15, h: 0.4 },
  { id: 'andrews-park', name: 'Andrews Park', short: 'Andrews Park', kind: 'park', emoji: '🌳', lat: 6.88747, lng: 3.72134, w: 60, d: 40, h: 0.3 },
  hall('adeleke', 'Adeleke', 6.8928, 3.72115, 6),
  hall('ameyo', 'Ameyo Adadevoh', 6.89494, 3.72493, -4),
  hall('bethel', 'Bethel Splendor', 6.89461, 3.72307, 3),
  hall('crystal', 'Crystal', 6.89286, 3.72774, 90),
  hall('diamond', 'Diamond', 6.89211, 3.72719, -6),
  hall('emerald', 'Emerald', 6.8937, 3.71999, 4),
  hall('fad', 'FAD', 6.89368, 3.72498, 0),
  hall('gideon', 'Gideon Troopers', 6.89443, 3.72249, -5),
  hall('havilah', 'Havilah Gold', 6.89488, 3.72608, 2),
  hall('neal-wilson', 'Neal Wilson', 6.89305, 3.72172, 5),
  hall('mandela', 'Nelson Mandela', 6.89347, 3.72304, -3),
  hall('nyberg', 'Nyberg', 6.8926, 3.72538, 4),
  hall('ogden', 'Ogden', 6.89283, 3.72638, -2),
  hall('platinum', 'Platinum', 6.89245, 3.72742, 0),
  hall('queen-esther', 'Queen Esther', 6.89298, 3.7247, 3),
  hall('samuel-akande', 'Samuel Akande', 6.89413, 3.72364, -6),
  hall('topaz', 'Topaz', 6.89346, 3.72061, 2),
  hall('welch', 'Welch', 6.89175, 3.72144, -4),
  hall('white', 'White', 6.89377, 3.72633, 5),
  hall('winslow', 'Winslow', 6.89401, 3.72166, 0),
  ...IPERU,
]

export const placeById = new Map(PLACES.map((p) => [p.id, p]))
export const campusOf = (p: Place): CampusId => p.campus ?? 'main'

/** Colours on the midnight map: a muted body and a lit "hot" colour for places with friends or a target. */
export const KIND_STYLE: Record<PlaceKind, { color: string; hot: string; label: string }> = {
  hall: { color: '#47302C', hot: '#FFB79F', label: 'Halls' },
  study: { color: '#3B2E25', hot: '#FFB547', label: 'Academic' },
  food: { color: '#40242A', hot: '#FF6B5B', label: 'Food' },
  social: { color: '#40242A', hot: '#FF8F6B', label: 'Social' },
  admin: { color: '#382B2A', hot: '#E0CFC2', label: 'Admin' },
  worship: { color: '#1F3833', hot: '#4FE3C1', label: 'Worship' },
  sport: { color: '#1D3127', hot: '#4FE3C1', label: 'Sport' },
  park: { color: '#14261C', hot: '#4FE3C1', label: 'Park' },
}

// ---------- geometry ----------
const M_PER_DEG = 111320
type Ring = [number, number][]

function toLngLat(p: Place, x: number, y: number): [number, number] {
  const r = ((p.rot ?? 0) * Math.PI) / 180
  const ex = x * Math.cos(r) - y * Math.sin(r)
  const ny = x * Math.sin(r) + y * Math.cos(r)
  return [p.lng + ex / (M_PER_DEG * Math.cos((p.lat * Math.PI) / 180)), p.lat + ny / M_PER_DEG]
}

function ellipse(p: Place, rx: number, ry: number, from = 0, to = Math.PI * 2, steps = 40): Ring {
  const ring: Ring = []
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps
    ring.push(toLngLat(p, Math.cos(a) * rx, Math.sin(a) * ry))
  }
  return ring
}

function footprint(p: Place): Ring[] {
  if (p.shape === 'half-disc') {
    const ring = ellipse(p, p.w / 2, p.d / 2, 0, Math.PI, 24)
    ring.push(ring[0])
    return [ring]
  }
  if (p.shape === 'stadium') return [ellipse(p, p.w / 2, p.d / 2), ellipse(p, p.w / 2 - 12, p.d / 2 - 10).reverse()]
  const rect = (hw: number, hd: number): Ring => {
    const ring: Ring = [toLngLat(p, -hw, -hd), toLngLat(p, hw, -hd), toLngLat(p, hw, hd), toLngLat(p, -hw, hd)]
    ring.push(ring[0])
    return ring
  }
  // a hostel built round an open courtyard: outer wall plus the hole in the middle
  if (p.shape === 'courtyard') return [rect(p.w / 2, p.d / 2), rect(p.w / 2 - 12, p.d / 2 - 12).reverse()]
  return [rect(p.w / 2, p.d / 2)]
}

/** GeoJSON for the extruded buildings, plus flat grounds (pitch, lawn) drawn underneath. */
export function campusGeoJSON() {
  const buildings = PLACES.filter((p) => p.shape !== 'flat').map((p) => ({
    type: 'Feature' as const,
    id: PLACES.indexOf(p),
    properties: { id: p.id, h: p.h, color: KIND_STYLE[p.kind].color, hot: KIND_STYLE[p.kind].hot },
    geometry: { type: 'Polygon' as const, coordinates: footprint(p) },
  }))
  const stadium = placeById.get('stadium')!
  const grounds = [
    { type: 'Feature' as const, properties: { color: '#163223' }, geometry: { type: 'Polygon' as const, coordinates: [ellipse(stadium, stadium.w / 2 - 12, stadium.d / 2 - 10)] } },
    // flat places (the Iperu field) are drawn as ground, not buildings
    ...PLACES.filter((p) => p.shape === 'flat').map((p) => ({ type: 'Feature' as const, properties: { color: '#163223' }, geometry: { type: 'Polygon' as const, coordinates: footprint(p) } })),
  ]
  return {
    buildings: { type: 'FeatureCollection' as const, features: buildings },
    grounds: { type: 'FeatureCollection' as const, features: grounds },
  }
}

// ---------- where am I? ----------
const ROUGHLY_HERE_M = 35

/** Which campus a point is on, or null when it is on neither. */
export function campusAt(pt: { lat: number; lng: number }): CampusId | null {
  for (const id of Object.keys(CAMPUSES) as CampusId[]) {
    const c = CAMPUSES[id]
    if (distance(pt, { lat: c.center[0], lng: c.center[1] }) <= c.radius) return id
  }
  return null
}

/**
 * Snap a GPS fix to the campus place it is at. Returns a place id, 'campus' (or 'iperu') when on a
 * campus but not at a known building, or 'off' when away from both. Only this id is ever shared.
 */
export function placeFor(fix: { lat: number; lng: number; acc?: number }): string {
  const campus = campusAt(fix)
  if (!campus) return 'off'
  let best: Place | null = null
  let bestScore = Infinity
  for (const p of PLACES) {
    if (campusOf(p) !== campus) continue
    const reach = Math.max(p.w, p.d) / 2 + ROUGHLY_HERE_M + Math.min(fix.acc ?? 0, 40)
    const d = distance(fix, p)
    if (d < reach && d / reach < bestScore) {
      best = p
      bestScore = d / reach
    }
  }
  return best?.id ?? (campus === 'iperu' ? 'iperu' : 'campus')
}

export function placeLabel(id: string) {
  if (id === 'campus') return 'Around campus'
  if (id === 'iperu') return 'Around Iperu campus'
  if (id === 'off') return 'Off campus'
  return placeById.get(id)?.name ?? 'On campus'
}

/** The named place nearest a point, for "near the Library" hints. */
export function nearestPlace(pt: { lat: number; lng: number }) {
  let best = PLACES[0]
  let bd = Infinity
  for (const p of PLACES) {
    const d = distance(pt, p)
    if (d < bd) {
      best = p
      bd = d
    }
  }
  return { place: best, distance: bd }
}
