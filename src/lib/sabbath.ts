/**
 * Sabbath runs from Friday sunset to Saturday sunset. Ilishan-Remo sits ~7°N, so sunset
 * stays close to 18:45 WAT (UTC+1) all year — good enough for a gentle reminder.
 */
const SUNSET_MINUTES_UTC = 17 * 60 + 45

export function isSabbath(now = new Date()) {
  const day = now.getUTCDay()
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes()
  return (day === 5 && mins >= SUNSET_MINUTES_UTC) || (day === 6 && mins < SUNSET_MINUTES_UTC)
}
