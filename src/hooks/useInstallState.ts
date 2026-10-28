import { useEffect, useState } from 'react'
import { canPrompt, isStandalone, onInstallChange } from '../lib/install'

/** Re-renders when the browser's install prompt becomes (un)available. */
export function useInstallState() {
  const [, force] = useState(0)
  useEffect(() => onInstallChange(() => force((n) => n + 1)), [])
  return { standalone: isStandalone(), promptable: canPrompt() }
}
