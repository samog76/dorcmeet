import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { claimThisDevice } from './session'

/** Talks to the `email-code` edge function, which emails our own 6-digit code. */
async function call(body: Record<string, string>): Promise<{ data?: Record<string, unknown>; error?: string; status?: number; extra?: Record<string, unknown> }> {
  const { data, error } = await supabase.functions.invoke('email-code', { body })
  if (!error) return { data }
  if (error instanceof FunctionsHttpError) {
    const res = error.context as Response
    const payload = await res.json().catch(() => ({}))
    return { error: payload.error ?? 'unknown', status: res.status, extra: payload }
  }
  return { error: 'network' }
}

const MESSAGES: Record<string, string> = {
  not_babcock: 'Use your Babcock student email — it ends in @student.babcock.edu.ng.',
  too_many: 'Too many codes requested. Try again in an hour.',
  blocked: 'Sign-ups from this network are blocked for misuse. If you’re a Babcock student, try mobile data or contact dorcmeet.',
  send_failed: 'We couldn’t send the email just now. Try again in a minute.',
  expired: 'That code has expired. Send a new one.',
  locked: 'Too many wrong tries. Send a new code.',
  network: 'Can’t reach dorcmeet. Check your connection.',
}

export type SendResult = { ok: true; retryIn?: number } | { ok: false; fallback: true } | { ok: false; fallback?: false; message: string }

export async function sendEmailCode(email: string): Promise<SendResult> {
  const r = await call({ action: 'send', email })
  if (!r.error) return { ok: true }
  if (r.error === 'not_configured') return { ok: false, fallback: true }
  // a code went out moments ago: let them enter that one instead of blocking
  if (r.error === 'wait') return { ok: true, retryIn: Number(r.extra?.retry_in ?? 60) }
  return { ok: false, message: MESSAGES[r.error] ?? 'Something went wrong. Try again.' }
}

/** Checks the code, then turns the one-time token into a normal Supabase session. */
export async function verifyEmailCode(email: string, code: string): Promise<string | null> {
  const r = await call({ action: 'verify', email, code })
  if (r.error) {
    if (r.error === 'wrong') {
      const left = Number(r.extra?.remaining)
      return Number.isFinite(left) && left > 0 ? `That code isn’t right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'That code isn’t right.'
    }
    return MESSAGES[r.error] ?? 'Something went wrong. Try again.'
  }
  const token_hash = String(r.data?.token_hash ?? '')
  let { error } = await supabase.auth.verifyOtp({ token_hash, type: 'email' })
  if (error) ({ error } = await supabase.auth.verifyOtp({ token_hash, type: 'magiclink' }))
  if (error) return /banned/i.test(error.message) ? 'This account has been suspended.' : 'Sign-in failed. Send a new code and try again.'
  // signed in here: any other device on this account is signed out
  await claimThisDevice().catch(() => {})
  return null
}
