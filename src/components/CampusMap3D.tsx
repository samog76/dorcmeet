import maplibregl, { type ExpressionSpecification, type GeoJSONSource, type LngLatLike, type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CAMPUSES, type CampusId } from '../lib/campus'
import { KIND_STYLE, PLACES, campusGeoJSON, campusOf } from '../lib/places'
import { Glyph } from './Glyph'

export interface Pt { lat: number; lng: number }

export interface MapMarker {
  id: string
  lat: number
  lng: number
  node: ReactNode
  anchor?: 'center' | 'bottom'
  /** glide between positions instead of jumping (live GPS) */
  smooth?: boolean
  /** compass degrees; the marker then turns with the map, like a heading beam */
  rotation?: number
}

export interface CampusMapHandle {
  flyTo: (pt: Pt, zoom?: number) => void
  overview: () => void
  set3D: (on: boolean) => void
  /** resume camera follow after the user panned away */
  recenter: () => void
}

interface Props {
  markers?: MapMarker[]
  /** place ids to light up */
  hot?: string[]
  /** place ids whose label is replaced by a marker */
  hideLabelsFor?: string[]
  route?: { from: Pt; to: Pt } | null
  /** which campus the overview frames (both are always drawn) */
  campus?: CampusId
  /** Precision Find: keep these points framed, rotated to `bearing` */
  follow?: { points: Pt[]; bearing: number | null } | null
  intro?: boolean
  onPlaceClick?: (id: string) => void
  /** the user dragged or rotated the map themselves (camera follow pauses) */
  onUserMove?: () => void
  /** px of UI covering the bottom of the map; keeps the map credits visible above it */
  insetBottom?: number
  className?: string
}

const centerOf = (c: CampusId): [number, number] => [CAMPUSES[c].center[1], CAMPUSES[c].center[0]]
const VIEW_3D = { zoom: 16.25, pitch: 58, bearing: -20 }
// both campuses and the road between them
const BOUNDS: [[number, number], [number, number]] = [[3.668, 6.872], [3.748, 6.918]]
const DETAIL_ZOOM = 16.6
const lngLat = (p: Pt): [number, number] => [p.lng, p.lat]

const roadWidth = (min: number, max: number): ExpressionSpecification => ['interpolate', ['exponential', 1.6], ['zoom'], 14, min, 19, max]

function buildStyle(): StyleSpecification {
  const campus = campusGeoJSON()
  const points = {
    type: 'FeatureCollection' as const,
    features: PLACES.map((p, i) => ({
      type: 'Feature' as const,
      id: i,
      properties: { id: p.id, hot: KIND_STYLE[p.kind].hot, r: Math.max(p.w, p.d) },
      geometry: { type: 'Point' as const, coordinates: lngLat(p) },
    })),
  }
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      buildings: { type: 'geojson', data: campus.buildings },
      grounds: { type: 'geojson', data: campus.grounds },
      halos: { type: 'geojson', data: points },
      route: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    // fade the horizon into the app's midnight instead of a hard map edge
    sky: {
      'sky-color': '#1F1517',
      'horizon-color': '#3A1A18',
      'fog-color': '#1F1517',
      'fog-ground-blend': 0.55,
      'horizon-fog-blend': 0.6,
      'sky-horizon-blend': 0.7,
      'atmosphere-blend': 0,
    },
    light: { anchor: 'map', position: [1.4, 205, 38], color: '#ffffff', intensity: 0.42 },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#1F1517' } },
      { id: 'landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse', paint: { 'fill-color': ['match', ['get', 'class'], ['university', 'school', 'college'], '#2A1C1E', '#221719'], 'fill-opacity': 0.9 } },
      { id: 'landcover', type: 'fill', source: 'omt', 'source-layer': 'landcover', paint: { 'fill-color': '#1F1D17', 'fill-opacity': 0.7 } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#201F18', 'fill-opacity': 0.8 } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#1A1F26' } },
      {
        id: 'paths', type: 'line', source: 'omt', 'source-layer': 'transportation',
        filter: ['match', ['get', 'class'], ['path', 'track'], true, false],
        paint: { 'line-color': '#5C4D46', 'line-width': roadWidth(0.8, 3), 'line-dasharray': [1.5, 1.2] },
      },
      {
        id: 'roads-minor', type: 'line', source: 'omt', 'source-layer': 'transportation',
        filter: ['match', ['get', 'class'], ['minor', 'service', 'tertiary', 'secondary'], true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#3A2B2C', 'line-width': roadWidth(1.5, 12) },
      },
      {
        id: 'roads-major', type: 'line', source: 'omt', 'source-layer': 'transportation',
        filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#4A3634', 'line-width': roadWidth(3, 22) },
      },
      { id: 'grounds', type: 'fill', source: 'grounds', paint: { 'fill-color': ['get', 'color'] } },
      {
        id: 'halos', type: 'circle', source: 'halos',
        paint: {
          'circle-color': ['get', 'hot'],
          'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 15, ['*', ['get', 'r'], 0.45], 19, ['*', ['get', 'r'], 6]],
          'circle-blur': 1,
          'circle-opacity': ['case', ['boolean', ['feature-state', 'hot'], false], 0.5, 0],
          'circle-pitch-alignment': 'map',
        },
      },
      { id: 'route-glow', type: 'line', source: 'route', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#FFB547', 'line-width': 14, 'line-blur': 10, 'line-opacity': 0.35 } },
      { id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#FFB547', 'line-width': 3.5, 'line-dasharray': [0.4, 1.6] } },
      {
        id: 'road-names', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 15.5,
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11 },
        paint: { 'text-color': '#9E897C', 'text-halo-color': '#1F1517', 'text-halo-width': 1.4 },
      },
      {
        id: 'buildings', type: 'fill-extrusion', source: 'buildings',
        paint: {
          'fill-extrusion-color': ['case', ['boolean', ['feature-state', 'hot'], false], ['get', 'hot'], ['get', 'color']],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.5, ['get', 'h']],
          'fill-extrusion-opacity': 0.94,
          'fill-extrusion-vertical-gradient': true,
        },
      },
    ],
  }
}

// every place on a campus, so the overview frames it whatever the screen size
const campusBounds = (c: CampusId) =>
  PLACES.filter((p) => campusOf(p) === c).reduce((b, p) => b.extend([p.lng, p.lat]), new maplibregl.LngLatBounds([centerOf(c), centerOf(c)]))

function overviewCamera(map: maplibregl.Map, campus: CampusId) {
  const cam = map.cameraForBounds(campusBounds(campus), { padding: { top: 130, bottom: 190, left: 0, right: 0 }, bearing: VIEW_3D.bearing })
  // tilting shrinks the far (northern, hall) side, so the flat fit leaves room to zoom in;
  // the small Iperu campus needs the opposite: a little more room around it
  const zoom = cam?.zoom ?? VIEW_3D.zoom
  const fit = campus === 'iperu' ? Math.min(17.1, zoom - 0.15) : Math.min(16.7, zoom + 0.45)
  return { center: cam?.center ?? centerOf(campus), zoom: fit, pitch: VIEW_3D.pitch, bearing: VIEW_3D.bearing }
}

type Rect = { x: number; y: number; w: number; h: number }
/** Places a label may slide to, nearest first: up/down a row at a time, then half a label sideways. */
const NUDGES = (w: number, h: number): [number, number][] =>
  [0, -1, 1, -2, 2, -3, 3, -4, 4]
    .flatMap((r) => [0, -0.55, 0.55, -1.1, 1.1].map((c): [number, number] => [c * w, r * h]))
    .sort((a, b) => Math.hypot(a[0] / 2, a[1]) - Math.hypot(b[0] / 2, b[1]))
const overlapArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export const CampusMap3D = forwardRef<CampusMapHandle, Props>(function CampusMap3D(
  { markers = [], hot = [], hideLabelsFor = [], route = null, follow = null, intro = false, campus = 'main', onPlaceClick, onUserMove, insetBottom = 0, className = '' },
  ref,
) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [detail, setDetail] = useState(false)
  const pins = useRef(new Map<string, { marker: maplibregl.Marker; el: HTMLDivElement; tween?: number }>())
  const [, rerender] = useState(0)
  const pausedUntil = useRef(0)
  const lastFollow = useRef(0)
  /**
   * Keep every place name readable: labels that would overlap one already placed slide up or down a
   * step instead of being hidden. Pins (people, hangouts) are placed first and never move.
   */
  const declutter = useRef(() => {})
  declutter.current = () => {
    const map = mapRef.current
    if (!map) return
    const placed: Rect[] = []
    const labels: { pin: { marker: maplibregl.Marker; el: HTMLDivElement }; el: HTMLElement; pt: maplibregl.Point; rank: number }[] = []
    for (const [id, pin] of pins.current) {
      const el = pin.el.firstElementChild as HTMLElement | null
      if (!el) continue
      if (!id.startsWith('place:')) {
        const r = pin.el.getBoundingClientRect()
        const c = map.getContainer().getBoundingClientRect()
        placed.push({ x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height })
        continue
      }
      if (el.classList.contains('opacity-0')) {
        pin.marker.setOffset([0, 0])
        continue
      }
      const place = id.slice(6)
      const rank = hotRef.current.has(place) ? 0 : PLACES.find((p) => p.id === place)?.landmark ? 1 : 2
      labels.push({ pin, el, pt: map.project(pin.marker.getLngLat()), rank })
    }
    labels.sort((a, b) => a.rank - b.rank || b.pt.y - a.pt.y)
    for (const { pin, el, pt } of labels) {
      const w = el.offsetWidth + 4
      const h = el.offsetHeight + 2
      const at = ([dx, dy]: [number, number]): Rect => ({ x: pt.x - w / 2 + dx, y: pt.y - h + dy, w, h })
      const options = NUDGES(w, h)
      // the nearest clear spot; if the area is packed, the one that covers the least
      const spot =
        options.find((o) => !placed.some((q) => overlaps(q, at(o)))) ??
        options.reduce((best, o) => {
          const cost = (c: [number, number]) => placed.reduce((n, q) => n + overlapArea(q, at(c)), 0)
          return cost(o) < cost(best) ? o : best
        })
      placed.push(at(spot))
      pin.marker.setOffset(spot)
      leader(pin.el, spot)
    }
  }
  const hotRef = useRef(new Set<string>())
  hotRef.current = new Set(hot)

  const cb = useRef({ onPlaceClick, onUserMove })
  cb.current = { onPlaceClick, onUserMove }
  const campusRef = useRef(campus)
  campusRef.current = campus

  // ---- create the map once ----
  useEffect(() => {
    if (!box.current) return
    let map: maplibregl.Map
    try {
      const calm = !intro || prefersReducedMotion()
      map = new maplibregl.Map({
        container: box.current,
        style: buildStyle(),
        center: centerOf(campus),
        ...(calm ? VIEW_3D : { zoom: 15, pitch: 0, bearing: 0 }),
        minZoom: 14.5,
        maxZoom: 19.5,
        maxPitch: 72,
        maxBounds: BOUNDS,
        attributionControl: { compact: true },
        antialias: true,
      })
    } catch {
      setFailed(true)
      return
    }
    mapRef.current = map
    // style.load, not load: sources and layers exist now, while 'load' waits for every tile and font
    map.once('style.load', () => {
      setReady(true)
      if (intro && !prefersReducedMotion()) map.easeTo({ ...overviewCamera(map, campusRef.current), duration: 2600, easing: (t) => 1 - Math.pow(1 - t, 3) })
      else if (intro) map.jumpTo(overviewCamera(map, campusRef.current))
    })
    map.on('moveend', () => declutter.current())
    map.on('zoom', () => setDetail(map.getZoom() >= DETAIL_ZOOM))
    map.on('click', 'buildings', (e) => {
      const id = e.features?.[0]?.properties?.id
      if (id) cb.current.onPlaceClick?.(id)
    })
    map.on('mouseenter', 'buildings', () => (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', 'buildings', () => (map.getCanvas().style.cursor = ''))
    // only gestures carry an originalEvent; our own camera moves don't pause follow mode
    const userMoved = (e: { originalEvent?: unknown }) => {
      if (!e.originalEvent) return
      pausedUntil.current = Date.now() + 12000
      cb.current.onUserMove?.()
    }
    map.on('dragstart', userMoved)
    map.on('rotatestart', userMoved)
    map.on('pitchstart', userMoved)
    map.on('zoomstart', userMoved)
    const pinMap = pins.current
    return () => {
      pinMap.forEach((p) => p.marker.remove())
      pinMap.clear()
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useImperativeHandle(ref, () => ({
    flyTo: (pt, zoom = 17.6) => mapRef.current?.flyTo({ center: lngLat(pt), zoom, pitch: 60, duration: prefersReducedMotion() ? 0 : 1400, essential: true }),
    overview: () => mapRef.current && mapRef.current.flyTo({ ...overviewCamera(mapRef.current, campusRef.current), duration: prefersReducedMotion() ? 0 : 1400 }),
    set3D: (on) => mapRef.current?.easeTo({ pitch: on ? VIEW_3D.pitch : 0, bearing: on ? VIEW_3D.bearing : 0, duration: 900 }),
    recenter: () => {
      pausedUntil.current = 0
      lastFollow.current = 0
    },
  }))

  // ---- switching campus flies across (the 5 km between them) ----
  const shownCampus = useRef(campus)
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || shownCampus.current === campus) return
    shownCampus.current = campus
    map.flyTo({ ...overviewCamera(map, campus), duration: prefersReducedMotion() ? 0 : 2200, curve: 1.6, essential: true })
  }, [campus, ready])

  // ---- lit buildings ----
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const set = new Set(hot)
    PLACES.forEach((p, i) => {
      map.setFeatureState({ source: 'buildings', id: i }, { hot: set.has(p.id) })
      map.setFeatureState({ source: 'halos', id: i }, { hot: set.has(p.id) })
    })
  }, [ready, hot])

  // ---- route line ----
  useEffect(() => {
    const src = ready ? (mapRef.current?.getSource('route') as GeoJSONSource | undefined) : undefined
    src?.setData(
      route
        ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [lngLat(route.from), lngLat(route.to)] } }
        : { type: 'FeatureCollection', features: [] },
    )
  }, [ready, route?.from.lat, route?.from.lng, route?.to.lat, route?.to.lng, route])

  // ---- camera follow (Precision Find) ----
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !follow || !follow.points.length) return
    const now = Date.now()
    if (now < pausedUntil.current || now - lastFollow.current < 1200) return
    lastFollow.current = now
    const bearing = follow.bearing ?? map.getBearing()
    if (follow.points.length === 1) {
      map.easeTo({ center: lngLat(follow.points[0]), zoom: 18.2, pitch: 55, bearing, duration: 1000 })
      return
    }
    const b = new maplibregl.LngLatBounds()
    follow.points.forEach((p) => b.extend(lngLat(p)))
    map.fitBounds(b, { padding: { top: 140, bottom: 240, left: 70, right: 70 }, pitch: 55, bearing, maxZoom: 18.8, duration: 1000 })
  }, [ready, follow])

  // ---- labels + markers rendered through portals ----
  const labelMarkers = useMemo<MapMarker[]>(() => {
    const hidden = new Set(hideLabelsFor)
    const lit = new Set(hot)
    return PLACES.filter((p) => !hidden.has(p.id)).map((p, i) => ({
      id: `place:${p.id}`,
      lat: p.lat,
      lng: p.lng,
      anchor: 'bottom' as const,
      node:
        p.kind === 'hall' && !lit.has(p.id) ? (
          // every hall is always named, in a compact tag so the dense hall area stays readable
          <button
            onClick={() => cb.current.onPlaceClick?.(p.id)}
            className="-translate-y-0.5 whitespace-nowrap rounded-md bg-surface/85 px-1.5 py-px text-[10px] font-medium leading-4 text-dusk-200 shadow-[inset_0_0_0_1px_#5C4D46,0_6px_14px_rgba(0,0,0,.4)] backdrop-blur"
            style={{ animation: `pinDrop .7s ${0.2 + Math.min(i, 20) * 0.07}s cubic-bezier(.3,1.4,.5,1) both` }}
          >
            {p.short}
          </button>
        ) : (
          <button
            onClick={() => cb.current.onPlaceClick?.(p.id)}
            className={`flex -translate-y-1 items-center gap-[5px] whitespace-nowrap rounded-[14px] bg-surface/[0.92] py-1 pl-[7px] pr-[9px] text-[11px] font-medium backdrop-blur transition-opacity duration-300 ${
              lit.has(p.id) ? 'text-cream shadow-[inset_0_0_0_1px_#FF6B5B,0_8px_20px_rgba(0,0,0,.5)]' : 'text-dusk-200 shadow-[inset_0_0_0_1px_#5C4D46,0_8px_20px_rgba(0,0,0,.5)]'
            } ${p.landmark || lit.has(p.id) || detail ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
            style={{ animation: `pinDrop .7s ${0.2 + Math.min(i, 20) * 0.07}s cubic-bezier(.3,1.4,.5,1) both` }}
          >
            <Glyph e={p.emoji} size={14} className="text-ember-300" />
            {p.short}
          </button>
        ),
    }))
  }, [hideLabelsFor, hot, detail])

  const all = useMemo(() => [...labelMarkers, ...markers], [labelMarkers, markers])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const seen = new Set<string>()
    let created = false
    for (const m of all) {
      seen.add(m.id)
      const existing = pins.current.get(m.id)
      if (!existing) {
        const el = document.createElement('div')
        const marker = new maplibregl.Marker({ element: el, anchor: m.anchor ?? 'center', rotationAlignment: m.rotation === undefined ? 'viewport' : 'map', pitchAlignment: 'viewport', rotation: m.rotation ?? 0 })
          .setLngLat(lngLat(m))
          .addTo(map)
        pins.current.set(m.id, { marker, el })
        created = true
      } else {
        if (m.smooth) glide(existing, lngLat(m))
        else existing.marker.setLngLat(lngLat(m))
        if (m.rotation !== undefined) existing.marker.setRotation(m.rotation)
      }
    }
    for (const [id, p] of pins.current) {
      if (!seen.has(id)) {
        if (p.tween) cancelAnimationFrame(p.tween)
        p.marker.remove()
        pins.current.delete(id)
      }
    }
    if (created) rerender((n) => n + 1)
    // measure once the portals have rendered their labels
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => declutter.current()))
    return () => cancelAnimationFrame(raf)
  }, [ready, all])

  if (failed) {
    return (
      <div className={`grid place-items-center bg-night p-8 text-center text-sm text-dusk-400 ${className}`}>
        This device can’t draw the 3D map. Everything else still works.
      </div>
    )
  }

  return (
    // callers position the map (absolute/relative + size); the canvas fills it
    <div className={className || 'relative h-full w-full'} style={{ '--map-inset': `${insetBottom}px` } as React.CSSProperties}>
      {/* sized, not absolutely positioned: maplibre's stylesheet forces .maplibregl-map to position: relative */}
      <div ref={box} className="dm-map h-full w-full" />
      {all.map((m) => {
        const pin = pins.current.get(m.id)
        return pin ? createPortal(m.node, pin.el, m.id) : null
      })}
    </div>
  )
})

/** A hairline from a nudged label back to its building, so it still reads as that building's name. */
function leader(el: HTMLDivElement, [dx, dy]: [number, number]) {
  let line = el.querySelector<HTMLElement>(':scope > i.dm-leader')
  if (!dx && !dy) {
    line?.remove()
    return
  }
  if (!line) {
    line = document.createElement('i')
    line.className = 'dm-leader'
    el.appendChild(line)
  }
  // the building's point sits at (-dx, -dy) from the label's bottom centre
  line.style.height = `${Math.hypot(dx, dy)}px`
  line.style.transform = `rotate(${Math.atan2(dx, -dy)}rad)`
}

/** Ease a marker to its new position over ~0.7 s so live GPS updates look like walking, not teleporting. */
function glide(pin: { marker: maplibregl.Marker; tween?: number }, to: [number, number]) {
  const from = pin.marker.getLngLat()
  if (pin.tween) cancelAnimationFrame(pin.tween)
  const start = performance.now()
  const step = (t: number) => {
    const k = Math.min(1, (t - start) / 700)
    const e = 1 - Math.pow(1 - k, 3)
    pin.marker.setLngLat([from.lng + (to[0] - from.lng) * e, from.lat + (to[1] - from.lat) * e] as LngLatLike)
    pin.tween = k < 1 ? requestAnimationFrame(step) : undefined
  }
  pin.tween = requestAnimationFrame(step)
}

