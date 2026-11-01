import { supabase } from './supabase'

/** Set when this device was signed out because the account signed in somewhere else; read by the sign-in page. */
export const SIGNED_OUT_ELSEWHERE = 'dm.signed-out-elsewhere'

/**
 * One device at a time: after signing in here, end the account's sessions everywhere else and stop
 * those devices getting its notifications. Admins keep their other sessions (dashboard on a computer,
 * app on a phone).
 */
export async function claimThisDevice() {
  const { data: isAdmin } = await supabase.rpc('is_admin')
  if (isAdmin === true) return
  const { data } = await supabase.auth.getUser()
  if (!data.user) return
  let mine = ''
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    mine = (await reg?.pushManager?.getSubscription())?.endpoint ?? ''
  } catch {
    /* no push on this browser */
  }
  let others = supabase.from('push_subscriptions').delete().eq('user_id', data.user.id)
  if (mine) others = others.neq('endpoint', mine)
  await others
  await supabase.auth.signOut({ scope: 'others' })
}

/** True when the server says this device's session was ended (signed in elsewhere), not a network blip. */
export function endedElsewhere(error: { status?: number; code?: string; message?: string } | null) {
  if (!error) return false
  if (error.code === 'session_not_found' || error.code === 'refresh_token_not_found') return true
  return (error.status === 401 || error.status === 403) && /session/i.test(error.message ?? '')
}
