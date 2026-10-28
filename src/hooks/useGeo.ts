import { useEffect, useRef, useState } from 'react'

export interface Fix { lat: number; lng: number; acc: number; at: number }

/** High-accuracy watchPosition, only while `enabled`. */
export function useGeo(enabled: boolean) {
  const [fix, setFix] = useState<Fix | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!enabled) return
    if (!('geolocation' in navigator)) {
      setError('Location is not available on this device')
      return
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setError(null)
        setFix({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() })
      },
      (e) => setError(e.code === 1 ? 'Location permission was denied' : 'Could not get your location'),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [enabled])
  return { fix, error }
}

type OrientationCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

/** Compass heading in degrees (0 = north) where the device supports it. */
export function useHeading() {
  const [heading, setHeading] = useState<number | null>(null)
  const [enabled, setEnabled] = useState(false)
  const smooth = useRef<number | null>(null)

  useEffect(() => {
    if (!enabled) return
    const handler = (e: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
      let h: number | null = null
      if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading
      else if (e.absolute && typeof e.alpha === 'number') h = (360 - e.alpha) % 360
      if (h === null) return
      // low-pass filter across the 0/360 seam
      const prev = smooth.current
      if (prev === null) smooth.current = h
      else {
        const diff = ((h - prev + 540) % 360) - 180
        smooth.current = (prev + diff * 0.25 + 360) % 360
      }
      setHeading(smooth.current)
    }
    const evt = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'
    window.addEventListener(evt, handler as EventListener)
    return () => window.removeEventListener(evt, handler as EventListener)
  }, [enabled])

  const request = async () => {
    const Ctor = (window as unknown as { DeviceOrientationEvent?: OrientationCtor }).DeviceOrientationEvent
    if (Ctor?.requestPermission) {
      try {
        if ((await Ctor.requestPermission()) !== 'granted') return
      } catch {
        return
      }
    }
    setEnabled(true)
  }

  return { heading, request }
}
