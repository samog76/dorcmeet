import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Profile } from './types'

export interface Plan { id: string; name: string; amount_kobo: number; days: number; sort: number; recurring: boolean }
export type SubStatus = 'pending' | 'active' | 'non-renewing' | 'attention' | 'cancelled' | 'completed'
export interface Subscription { plan_id: string; status: SubStatus; next_payment_at: string | null; card: string | null; subscription_code: string | null }
export interface CrushHint { level: number | null; faculty: string | null; since: string }

export const FREE_DAILY_SWIPES = 30
export const FREE_CRUSHES = 3
export const PLUS_CRUSHES = 10

export function isPlus(p: Pick<Profile, 'plus_until'> | null | undefined) {
  return !!p?.plus_until && new Date(p.plus_until).getTime() > Date.now()
}

export const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`

export async function loadPlans() {
  const { data } = await supabase.from('plans').select('*').order('sort')
  return (data ?? []) as Plan[]
}

async function billing(body: Record<string, string>) {
  const { data, error } = await supabase.functions.invoke('billing', { body })
  if (!error) return { data: data as Record<string, unknown> }
  if (error instanceof FunctionsHttpError) {
    const payload = await (error.context as Response).json().catch(() => ({}))
    return { error: String(payload.error ?? 'unknown') }
  }
  return { error: 'network' }
}

const MESSAGES: Record<string, string> = {
  not_configured: 'Payments are being set up. Check back soon.',
  paystack_failed: 'Paystack is having a moment. Try again shortly.',
  not_allowed: 'This account can’t make payments.',
  network: 'Can’t reach dorcmeet. Check your connection.',
  already_subscribed: 'Auto-renew is already on for your account.',
  no_subscription: 'There’s no auto-renew to change.',
  cannot_resume: 'That subscription has ended — start auto-renew again below.',
}

/** Starts Paystack checkout; on success the browser leaves for Paystack's hosted page. */
export async function startCheckout(planId: string): Promise<string | null> {
  const r = await billing({ action: 'checkout', plan: planId, origin: window.location.origin })
  if (r.error) return MESSAGES[r.error] ?? 'Couldn’t start checkout. Try again.'
  window.location.assign(String(r.data?.authorization_url))
  return null
}

export async function verifyPayment(reference: string) {
  const r = await billing({ action: 'verify', reference })
  if (r.error) return { status: 'error' as const, message: MESSAGES[r.error] ?? 'We couldn’t confirm that payment yet.' }
  return { status: String(r.data?.status), plusUntil: (r.data?.plus_until as string) ?? null }
}

export async function paymentsReady() {
  const r = await billing({ action: 'status' })
  return !!r.data?.configured
}

/** The student's auto-renew subscription, if they ever turned it on. */
export async function loadSubscription() {
  const { data } = await supabase.from('subscriptions').select('plan_id, status, next_payment_at, card, subscription_code').maybeSingle()
  return (data as Subscription | null) ?? null
}

async function subAction(action: 'cancel' | 'resume') {
  const r = await billing({ action })
  return r.error ? MESSAGES[r.error] ?? 'Couldn’t change auto-renew. Try again.' : null
}
export const cancelAutoRenew = () => subAction('cancel')
export const resumeAutoRenew = () => subAction('resume')

/** Goes to Paystack's page for changing the card auto-renew charges (same tab: popups opened after a
 *  network call are blocked on iPhone). */
export async function openCardUpdate(): Promise<string | null> {
  const r = await billing({ action: 'card' })
  if (r.error) return MESSAGES[r.error] ?? 'Couldn’t open card settings. Try again.'
  window.location.assign(String(r.data?.link))
  return null
}
