// The first yes a student sends that isn't a match yet gets the full "How matching works" sheet.
const FIRST_KEY = 'dm.howmatch.v1'

/** True the first time this device sends a yes that isn't a match yet (and remembers it). */
export function firstYes(): boolean {
  try {
    if (localStorage.getItem(FIRST_KEY)) return false
    localStorage.setItem(FIRST_KEY, '1')
    return true
  } catch {
    return false
  }
}
