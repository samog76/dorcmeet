import { useCallback, useEffect, useRef, useState } from 'react'

// the build's own entry file, e.g. /assets/index-AbC123.js; a new deploy has a different name
const current = () => document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')?.getAttribute('src') ?? ''

async function latest() {
  try {
    const html = await (await fetch('/', { cache: 'no-store', headers: { accept: 'text/html' } })).text()
    return html.match(/\/assets\/index-[\w-]+\.js/)?.[0] ?? ''
  } catch {
    return ''
  }
}

/**
 * Keeps an installed app (which phones resume from memory instead of reloading) on the newest version.
 * When a new deploy is out: if the app was in the background for a while it reloads straight away on
 * return; otherwise it offers a Refresh button. Never reloads during a call.
 */
export function useAppUpdate() {
  const [ready, setReady] = useState(false)
  const hiddenAt = useRef(0)
  const mine = useRef(current())

  const check = useCallback(async (resumed: boolean) => {
    if (!mine.current || !import.meta.env.PROD) return
    const next = await latest()
    if (!next || next === mine.current) return
    navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {})
    if (resumed && !(window as Window & { dmInCall?: boolean }).dmInCall) location.reload()
    else setReady(true)
  }, [])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now()
        return
      }
      // back after a minute or more away: nothing is mid-typing, so a quiet reload is fine
      check(hiddenAt.current > 0 && Date.now() - hiddenAt.current > 60_000)
    }
    document.addEventListener('visibilitychange', onVisible)
    const t = setInterval(() => document.visibilityState === 'visible' && check(false), 10 * 60_000)
    const first = setTimeout(() => check(false), 15_000)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(t)
      clearTimeout(first)
    }
  }, [check])

  return { ready, reload: () => location.reload() }
}
