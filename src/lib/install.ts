/** Add-to-Home-Screen support. Captures Chrome's install prompt as early as possible. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e as BeforeInstallPromptEvent
  notify()
})
let installed = false
window.addEventListener('appinstalled', () => {
  deferred = null
  installed = true
  notify()
})
/** True after this tab installed the app (Chrome stays in the browser tab afterwards). */
export const justInstalled = () => installed

export const ua = navigator.userAgent
export const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isAndroid = /Android/i.test(ua)
/** Instagram, Facebook, Snapchat, TikTok etc. open links in their own browser, which can't install apps. */
export const inAppBrowser = /Instagram|FBAN|FBAV|Snapchat|TikTok|Line\/|Twitter|LinkedInApp/i.test(ua)

/**
 * Android browsers that really install dorcmeet as an app (it then opens full-screen on its own).
 * Others, like the HiBrowser and Phoenix that come on Infinix, Tecno and itel phones, only make a
 * shortcut that opens back in the browser, so the install screen would come straight back.
 */
export const androidCanInstall =
  isAndroid &&
  (/SamsungBrowser|EdgA/.test(ua) ||
    (/Chrome\/\d/.test(ua) &&
      !/; wv\)|Version\/\d|HiBrowser|PHX|Phoenix|UCBrowser|UCWEB|OPR\/|Opera|MiuiBrowser|XiaoMi|HeyTap|VivoBrowser|OppoBrowser|YaBrowser|GSA\/|DuckDuckGo|Firefox|AlohaBrowser|Puffin|Kiwi/.test(ua)))

/** Opens dorcmeet in Chrome on Android (or Chrome's Play Store page if it isn't installed). */
export const CHROME_INTENT =
  'intent://dorcmeet.com/app#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' +
  encodeURIComponent('https://play.google.com/store/apps/details?id=com.android.chrome') +
  ';end'

/** Phones only: iPhone, or Android with "Mobile" in its user agent (Android tablets leave it out). iPads and computers keep the browser. */
export const isPhone = /iPhone|iPod/i.test(ua) || (/Android/i.test(ua) && /Mobile/i.test(ua))

/** On a phone, dorcmeet only runs as the installed Home Screen app. */
export function mustInstall() {
  return isPhone && !isStandalone()
}

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function canPrompt() {
  return !!deferred
}

export async function promptInstall() {
  if (!deferred) return false
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  notify()
  return outcome === 'accepted'
}

export function onInstallChange(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export type HomeIcon = 'dorcmeet' | 'planner'
export function getHomeIcon(): HomeIcon {
  try {
    return localStorage.getItem('dm.icon') === 'planner' ? 'planner' : 'dorcmeet'
  } catch {
    return 'dorcmeet'
  }
}
/** Switch the icon/name the phone will use when added to the home screen. */
export function setHomeIcon(icon: HomeIcon) {
  try {
    localStorage.setItem('dm.icon', icon)
  } catch {
    /* storage unavailable */
  }
  const planner = icon === 'planner'
  document.getElementById('dm-manifest')?.setAttribute('href', planner ? '/manifest-planner.json' : '/manifest.json')
  document.getElementById('dm-touch-icon')?.setAttribute('href', planner ? '/icons/planner-apple-touch-icon.png' : '/apple-touch-icon.png')
  document.getElementById('dm-app-title')?.setAttribute('content', planner ? 'Planner' : 'dorcmeet')
  // notifications should match the icon (disguised ones read like notes)
  import('./push').then((m) => m.syncPush())
}

const DISMISS_KEY = 'dm.install.dismissed'
export function installDismissedRecently() {
  try {
    return Date.now() - Number(localStorage.getItem(DISMISS_KEY) || 0) < 7 * 86400_000
  } catch {
    return false
  }
}
export function dismissInstall() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
  } catch {
    /* ignore */
  }
}
