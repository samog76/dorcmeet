import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import App from './App'
import './index.css'
import './lib/install'

// never run inside someone else's frame (clickjacking); a meta tag can't set frame-ancestors
if (window.top !== window.self) {
  try {
    window.top!.location.href = window.location.href
  } catch {
    document.documentElement.innerHTML = ''
  }
  throw new Error('dorcmeet refuses to load in a frame')
}

// offline shell + fast repeat loads; when a new version activates, swap it in the next time the app is reopened
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const hadController = !!navigator.serviceWorker.controller
  navigator.serviceWorker.register('/sw.js').catch(() => {})
  // never reload mid-call: wait until the call is over (CallContext sets dmInCall)
  const reloadWhenFree = () => {
    if ((window as Window & { dmInCall?: boolean }).dmInCall) setTimeout(reloadWhenFree, 5000)
    else location.reload()
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return
    if (document.visibilityState === 'hidden') reloadWhenFree()
    else document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reloadWhenFree(), { once: true })
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
)
