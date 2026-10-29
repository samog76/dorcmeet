// Paystack webhook: grants Plus when Paystack reports a successful charge, even if the student
// closed the browser before returning to dorcmeet, and keeps auto-renew subscriptions in step
// (renewal charges, cancellations, failed card charges). Requests are authenticated by Paystack's
// HMAC-SHA512 signature of the raw body using PAYSTACK_SECRET_KEY.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function hmacSha512(secret: string, body: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('')
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 })
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')
  if (!secret) return new Response('not configured', { status: 503 })

  const raw = await req.text()
  const signature = req.headers.get('x-paystack-signature') ?? ''
  if (!timingSafeEqual(await hmacSha512(secret, raw), signature)) return new Response('bad signature', { status: 401 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let event: { event?: string; data?: any }
  try {
    event = JSON.parse(raw)
  } catch {
    return new Response('bad json', { status: 400 })
  }
  const d = event.data ?? {}

  if (event.event === 'charge.success' && d.status === 'success' && d.reference) {
    const ok = await chargeSucceeded(d)
    if (!ok) return new Response('retry', { status: 500 }) // Paystack retries non-200s
  } else if (event.event === 'subscription.create') {
    await saveSubscription(d, statusOf(d.status), true)
  } else if (event.event === 'subscription.not_renew') {
    await saveSubscription(d, 'non-renewing')
  } else if (event.event === 'subscription.disable') {
    await saveSubscription(d, d.status === 'complete' ? 'completed' : 'cancelled')
  } else if (event.event === 'invoice.payment_failed') {
    await saveSubscription(d.subscription ? { ...d.subscription, customer: d.customer, plan: d.plan ?? d.subscription.plan } : d, 'attention')
  } else if (event.event === 'invoice.update' && d.paid && d.subscription) {
    await saveSubscription({ ...d.subscription, customer: d.customer, plan: d.plan ?? d.subscription.plan }, 'active')
  }
  // acknowledge everything else so Paystack stops retrying
  return new Response('ok', { status: 200 })
})

const statusOf = (s: unknown) => (s === 'non-renewing' ? 'non-renewing' : s === 'attention' ? 'attention' : s === 'cancelled' ? 'cancelled' : s === 'complete' || s === 'completed' ? 'completed' : 'active')

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function chargeSucceeded(d: any) {
  const { reference, amount = 0, currency } = d
  let { data: pay } = await admin.from('payments').select('amount_kobo, status, plan_id, user_id').eq('reference', reference).maybeSingle()
  // an auto-renewal: Paystack made this charge itself, so there is no checkout row yet
  if (!pay && d.plan?.plan_code) {
    const { data: plan } = await admin.from('plans').select('id, amount_kobo').eq('paystack_plan_code', d.plan.plan_code).maybeSingle()
    const { data: userId } = await admin.rpc('user_id_for_email', { p_email: d.customer?.email ?? '' })
    if (!plan || !userId) {
      console.error('renewal without a match', reference, d.plan.plan_code)
      return true
    }
    await admin.from('payments').upsert({ reference, user_id: userId, plan_id: plan.id, amount_kobo: plan.amount_kobo }, { onConflict: 'reference', ignoreDuplicates: true })
    pay = { amount_kobo: plan.amount_kobo, status: 'pending', plan_id: plan.id, user_id: userId }
  }
  if (pay && pay.status !== 'success' && currency === 'NGN' && amount >= pay.amount_kobo) {
    const { error } = await admin.rpc('grant_plus', { p_reference: reference, p_amount: amount })
    if (error) {
      console.error('grant failed', reference, error)
      return false
    }
  }
  if (pay && d.plan?.plan_code) {
    const { data: sub } = await admin.from('subscriptions').select('status').eq('user_id', pay.user_id).maybeSingle()
    await admin.from('subscriptions').upsert({
      user_id: pay.user_id,
      plan_id: pay.plan_id,
      customer_code: d.customer?.customer_code ?? null,
      // first payment: pending until subscription.create; a renewal after a failed charge: active again
      status: !sub || sub.status === 'cancelled' || sub.status === 'completed' ? 'pending' : sub.status === 'attention' ? 'active' : sub.status,
      card: d.authorization?.last4 ? `${cap(d.authorization.brand)} ••${d.authorization.last4}` : undefined,
      updated_at: new Date().toISOString(),
    })
  }
  return true
}

const cap = (s: unknown) => (typeof s === 'string' && s ? s[0].toUpperCase() + s.slice(1) : 'Card')

/** Keep our copy of the subscription in step with Paystack (matched by the customer's email). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function saveSubscription(d: any, status: string, isCreate = false) {
  const email = d.customer?.email
  const { data: userId } = await admin.rpc('user_id_for_email', { p_email: email ?? '' })
  if (!userId) return console.error('subscription for unknown customer', d.subscription_code)
  // a late event about an older subscription (after cancelling and subscribing again) must not
  // overwrite the current one; only a create may replace the code
  const { data: current } = await admin.from('subscriptions').select('subscription_code').eq('user_id', userId).maybeSingle()
  if (!isCreate && current?.subscription_code && d.subscription_code && current.subscription_code !== d.subscription_code) {
    return console.warn('stale subscription event ignored', d.subscription_code)
  }
  const { data: plan } = d.plan?.plan_code ? await admin.from('plans').select('id').eq('paystack_plan_code', d.plan.plan_code).maybeSingle() : { data: null }
  const row: Record<string, unknown> = { user_id: userId, status, updated_at: new Date().toISOString() }
  if (plan) row.plan_id = plan.id
  if (d.subscription_code) row.subscription_code = d.subscription_code
  if (d.email_token) row.email_token = d.email_token
  if (d.customer?.customer_code) row.customer_code = d.customer.customer_code
  if (d.next_payment_date !== undefined) row.next_payment_at = status === 'cancelled' || status === 'completed' ? null : d.next_payment_date
  if (d.authorization?.last4) row.card = `${cap(d.authorization.brand)} ••${d.authorization.last4}`
  const { data: existing } = await admin.from('subscriptions').select('plan_id').eq('user_id', userId).maybeSingle()
  if (!existing && !row.plan_id) row.plan_id = 'monthly_auto'
  const { error } = await admin.from('subscriptions').upsert(row)
  if (error) console.error('subscription save failed', error)
}
