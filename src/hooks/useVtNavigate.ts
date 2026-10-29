import { useCallback } from 'react'
import { useLocation, useNavigate, type NavigateOptions } from 'react-router-dom'
import { kindFor, withViewTransition, type VtKind } from '../lib/viewTransition'

/** navigate() with the 2026 screen transition (push into a chat, pop back out, rise between tabs) */
export function useVtNavigate() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return useCallback(
    (to: string, opts?: NavigateOptions & { kind?: VtKind }) =>
      withViewTransition(opts?.kind ?? kindFor(pathname, to), () => navigate(to, opts)),
    [navigate, pathname],
  )
}
