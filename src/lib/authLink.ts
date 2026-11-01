import type { EmailOtpType } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { claimThisDevice } from './session'

/**
 * Sign in from a pasted email link, or from the address a used link redirected to.
 * Works while the project's email template still sends links instead of codes
 * (and while the Site URL still points somewhere like localhost).
 */
export async function signInWithPastedLink(raw: string): Promise<string | null> {
  const text = raw.trim()
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return 'That doesn’t look like a link. Copy the whole link from your email.'
  }
  const params = new URLSearchParams(url.hash.replace(/^#/, ''))
  url.searchParams.forEach((v, k) => params.set(k, v))

  // 1) the page the link opened (e.g. localhost:3000/#access_token=…&refresh_token=…)
  const access = params.get('access_token')
  const refresh = params.get('refresh_token')
  if (access && refresh) {
    const { error } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh })
    if (error) return 'That sign-in link has expired. Request a new code.'
    await claimThisDevice().catch(() => {})
    return null
  }

  // 2) the link inside the email (…/auth/v1/verify?token=…&type=signup|magiclink)
  const token = params.get('token') ?? params.get('token_hash')
  if (token) {
    const t = params.get('type')
    const type: EmailOtpType = t === 'signup' ? 'signup' : t === 'invite' ? 'invite' : 'email'
    const { error } = await supabase.auth.verifyOtp({ token_hash: token, type })
    if (error) return 'That link was already used or has expired. Request a new code and paste the newest link.'
    await claimThisDevice().catch(() => {})
    return null
  }

  if (params.get('error_description')) return params.get('error_description')!.replace(/\+/g, ' ')
  return 'Couldn’t find sign-in details in that link. Copy the full link from the email.'
}
