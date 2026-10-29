import { supabase } from './supabase'
import { getHomeIcon, isIOS, isStandalone } from './install'

const PREVIEW_KEY = 'dm.push.preview'

export type PushState = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on'

export function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function keyBytes(base64url: string) {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export function showPreviews() {
  try {
    return localStorage.getItem(PREVIEW_KEY) === '1'
  } catch {
    return false
  }
}

async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

export async function pushState(): Promise<PushState> {
  // iPhones only allow web push for apps added to the home screen
  if (isIOS && !isStandalone()) return 'needs-install'
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission !== 'granted') return 'off'
  return (await currentSubscription()) ? 'on' : 'off'
}

/** Save (or move to this account) the device's subscription with its privacy settings. */
async function save(sub: PushSubscription) {
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_show_preview: showPreviews(),
    p_disguise: getHomeIcon() === 'planner',
    p_user_agent: navigator.userAgent,
  })
  if (error) throw error
}

/** Must be called from a tap: browsers only show the permission prompt for a user gesture. */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off'
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'))
  await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(import.meta.env.VITE_VAPID_PUBLIC_KEY) }))
  await save(sub)
  return 'on'
}

export async function disablePush() {
  const sub = await currentSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

/** Re-save after sign-in or a settings change (previews, disguised icon). Silent if push is off. */
export async function syncPush(previews?: boolean) {
  if (previews !== undefined) {
    try {
      localStorage.setItem(PREVIEW_KEY, previews ? '1' : '0')
    } catch {
      /* ignore */
    }
  }
  if (!pushSupported() || Notification.permission !== 'granted') return
  const sub = await currentSubscription()
  if (sub) await save(sub).catch(() => {})
}

/** Ask the server to ping every device on this account. */
export async function sendTestPush(): Promise<'sent' | 'none' | 'wait' | 'error'> {
  const { data, error } = await supabase.functions.invoke('push-send', { body: { test: true } })
  if (error) return (error as { context?: Response }).context?.status === 429 ? 'wait' : 'error'
  return (data as { sent?: number })?.sent ? 'sent' : 'none'
}
