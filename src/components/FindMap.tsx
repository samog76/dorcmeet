import { MapContainer, TileLayer, CircleMarker, Tooltip, useMap } from 'react-leaflet'
import { useEffect } from 'react'
import 'leaflet/dist/leaflet.css'
import { CAMPUS_CENTER, SPOTS } from '../lib/campus'

interface Pt { lat: number; lng: number }

function Fit({ points }: { points: Pt[] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length >= 2) map.fitBounds(points.map((p) => [p.lat, p.lng]) as [number, number][], { padding: [60, 60], maxZoom: 19 })
    else if (points.length === 1) map.setView([points[0].lat, points[0].lng], 18)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(points.map((p) => [p.lat.toFixed(5), p.lng.toFixed(5)]))])
  return null
}

export default function FindMap({ me, peer, spotId, peerName }: { me: Pt | null; peer: Pt | null; spotId?: string | null; peerName: string }) {
  const spot = SPOTS.find((s) => s.id === spotId)
  const pts = [me, peer, spot].filter(Boolean) as Pt[]
  return (
    <MapContainer center={CAMPUS_CENTER} zoom={16} className="h-full w-full" zoomControl={false} attributionControl>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" maxZoom={19} />
      {SPOTS.map((s) => (
        <CircleMarker key={s.id} center={[s.lat, s.lng]} radius={s.id === spotId ? 10 : 5} pathOptions={{ color: '#FFB547', fillColor: '#FFB547', fillOpacity: s.id === spotId ? 0.9 : 0.4, weight: s.id === spotId ? 3 : 1 }}>
          <Tooltip direction="top" offset={[0, -6]}>{s.emoji} {s.name}</Tooltip>
        </CircleMarker>
      ))}
      {me && (
        <CircleMarker center={[me.lat, me.lng]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#FF6B5B', fillOpacity: 1 }}>
          <Tooltip permanent direction="bottom" offset={[0, 8]}>You</Tooltip>
        </CircleMarker>
      )}
      {peer && (
        <CircleMarker center={[peer.lat, peer.lng]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#8B7CFF', fillOpacity: 1 }}>
          <Tooltip permanent direction="bottom" offset={[0, 8]}>{peerName}</Tooltip>
        </CircleMarker>
      )}
      <Fit points={pts} />
    </MapContainer>
  )
}
