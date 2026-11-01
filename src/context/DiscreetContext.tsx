import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

interface DiscreetState {
  hidden: boolean
  hide: () => void
  reveal: () => void
  discreet: boolean
  setDiscreet: (v: boolean) => void
}

const Ctx = createContext<DiscreetState | null>(null)
const KEY = 'dm.discreet'
// the page's real title (index.html), restored when Quick Hide ends
const TITLE = document.title

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Discreet mode disguises the tab (title + icon) and hides message previews.
 * Quick Hide swaps the whole UI for a plain study planner until it is unlocked.
 */
export function DiscreetProvider({ children }: { children: ReactNode }) {
  // launched from the disguised "Planner" home-screen icon: open straight into the planner
  const [hidden, setHidden] = useState(() => new URLSearchParams(window.location.search).get('disguise') === '1')
  const [discreet, setDiscreetState] = useState(read)

  const setDiscreet = useCallback((v: boolean) => {
    setDiscreetState(v)
    try {
      localStorage.setItem(KEY, v ? '1' : '0')
    } catch {
      /* storage unavailable */
    }
  }, [])

  useEffect(() => {
    const disguise = discreet || hidden
    document.title = disguise ? 'Study Planner' : TITLE
    // every favicon (ico, png, svg) turns into the notes icon, and back to its own file after
    for (const icon of document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')) {
      icon.dataset.href ??= icon.getAttribute('href') ?? ''
      icon.dataset.type ??= icon.type
      icon.href = disguise ? '/notes.svg' : icon.dataset.href
      icon.type = disguise ? 'image/svg+xml' : icon.dataset.type
    }
  }, [discreet, hidden])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Esc closes an open sheet/call first; only hide when nothing modal is on screen
      if (e.key === 'Escape' && !hidden && !document.querySelector('[role="dialog"]')) setHidden(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hidden])

  return (
    <Ctx.Provider value={{ hidden, hide: () => setHidden(true), reveal: () => setHidden(false), discreet, setDiscreet }}>
      {children}
    </Ctx.Provider>
  )
}

export function useDiscreet() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useDiscreet outside provider')
  return v
}
