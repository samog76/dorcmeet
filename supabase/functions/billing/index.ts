// dorcmeet Plus checkout via Paystack.
//   checkout: creates a pending payment for the signed-in user and returns Paystack's hosted checkout URL
//   verify:   asks Paystack whether that payment succeeded and, if so, grants Plus (idempotent with the webhook)
//   cancel:   turns off auto-renew (Plus already paid for stays until it runs out)
//   resume:   turns it back on before the paid month ends
//   card:     a Paystack link where the student can change the card used for auto-renew
//   admin_cancel: an admin turns off a student's auto-renew (from the admin dashboard)
// Secret: PAYSTACK_SECRET_KEY (sk_test_... or sk_live_...)
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const ALLOWED_RETURN = [/^https:\/\/(www\.)?dorcmeet\.com$/, /^https:\/\/dorcmeet\.onrender\.com$/, ...(Deno.env.get('ALLOW_LOCALHOST') ? [/^http:\/\/localhost:\d+$/] : [])]

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

async function paystack(path: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${Deno.env.get('PAYSTACK_SECRET_KEY')}`, 'content-type': 'application/json' },
  })
  const body = await res.json().catch(() => ({}))
  return { ok: res.ok && body.status === true, body }
}

function returnBase(origin: unknown) {
  const o = typeof origin === 'string' ? origin.replace(/\/$/, '') : ''
  return ALLOWED_RETURN.some((r) => r.test(o)) ? o : 'https://dorcmeet.com'
}

/** The Paystack plan behind an auto-renewing dorcmeet plan, created on first use and remembered. */
async function planCode(plan: { id: string; name: string; amount_kobo: number; paystack_plan_code: string | null }) {
  if (plan.paystack_plan_code) return plan.paystack_plan_code
  const made = await paystack('/plan', {
    method: 'POST',
    body: JSON.stringify({ name: `dorcmeet Plus (${plan.name})`, interval: 'monthly', amount: plan.amount_kobo, currency: 'NGN', send_invoices: true, send_sms: false }),
  })
  if (!made.ok) {
    console.error('plan create failed', made.body)
    return null
  }
  const code = String(made.body.data.plan_code)
  await admin.from('plans').update({ paystack_plan_code: code }).eq('id', plan.id)
  return code
}

const LIVE = ['active', 'non-renewing', 'attention']

async function checkout(userId: string, email: string, planId: string, origin: unknown) {
  const { data: plan } = await admin.from('plans').select('*').eq('id', planId).eq('active', true).maybeSingle()
  if (!plan) return json(400, { error: 'bad_plan' })
  const { data: profile } = await admin.from('profiles').select('suspended').eq('id', userId).maybeSingle()
  if (!profile || profile.suspended) return json(403, { error: 'not_allowed' })

  let code: string | null = null
  if (plan.recurring) {
    const { data: sub } = await admin.from('subscriptions').select('status').eq('user_id', userId).maybeSingle()
    if (sub && LIVE.includes(sub.status)) return json(409, { error: 'already_subscribed' })
    code = await planCode(plan)
    if (!code) return json(502, { error: 'paystack_failed' })
  }

  const reference = `dm_${crypto.randomUUID().replaceAll('-', '')}`
  const { error } = await admin.from('payments').insert({ reference, user_id: userId, plan_id: plan.id, amount_kobo: plan.amount_kobo })
  if (error) return json(500, { error: 'store_failed' })

  const base = returnBase(origin)
  const init = await paystack('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email,
      amount: plan.amount_kobo,
      currency: 'NGN',
      reference,
      callback_url: `${base}/app/plus`,
      // Paystack can only renew from a saved card, so auto-renew is card-only
      ...(code ? { plan: code, channels: ['card'] } : { channels: ['card', 'bank_transfer', 'ussd', 'bank'] }),
      metadata: { user_id: userId, plan_id: plan.id, cancel_action: `${base}/app/plus?cancelled=1` },
    }),
  })
  if (!init.ok) {
    console.error('initialize failed', init.body)
    return json(502, { error: 'paystack_failed' })
  }
  return json(200, { authorization_url: init.body.data.authorization_url, reference })
}

async function verify(userId: string, reference: string) {
  const { data: pay } = await admin.from('payments').select('*').eq('reference', reference).maybeSingle()
  if (!pay || pay.user_id !== userId) return json(404, { error: 'not_found' })
  if (pay.status === 'success') return json(200, { status: 'success', plus_until: pay.plus_until })

  const res = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`)
  if (!res.ok) return json(502, { error: 'paystack_failed' })
  const tx = res.body.data
  if (tx.status !== 'success') return json(200, { status: tx.status })
  if (tx.currency !== 'NGN' || !(Number(tx.amount) >= pay.amount_kobo)) {
    console.error('amount/currency mismatch', reference, tx.amount, tx.currency)
    return json(400, { error: 'mismatch' })
  }
  const { data: until, error } = await admin.rpc('grant_plus', { p_reference: reference, p_amount: tx.amount })
  if (error) {
    console.error('grant failed', error)
    return json(500, { error: 'grant_failed' })
  }
  const { data: plan } = await admin.from('plans').select('recurring').eq('id', pay.plan_id).maybeSingle()
  if (plan?.recurring && tx.customer?.customer_code) await rememberSubscriber(userId, pay.plan_id, tx.customer.customer_code)
  return json(200, { status: 'success', plus_until: until })
}

/** First auto-renew payment: note the customer; the webhook fills in the subscription when Paystack creates it. */
async function rememberSubscriber(userId: string, planId: string, customerCode: string) {
  const { data: sub } = await admin.from('subscriptions').select('status, subscription_code').eq('user_id', userId).maybeSingle()
  if (sub?.subscription_code && sub.status !== 'cancelled') return
  // a fresh start (or a restart after cancelling): the old codes no longer apply
  await admin.from('subscriptions').upsert({ user_id: userId, plan_id: planId, customer_code: customerCode, subscription_code: null, email_token: null, status: 'pending', updated_at: new Date().toISOString() })
}

async function cancel(userId: string) {
  const { data: sub } = await admin.from('subscriptions').select('*').eq('user_id', userId).maybeSingle()
  if (!sub?.subscription_code || !LIVE.includes(sub.status)) return json(404, { error: 'no_subscription' })
  const res = await paystack('/subscription/disable', { method: 'POST', body: JSON.stringify({ code: sub.subscription_code, token: sub.email_token }) })
  if (!res.ok) {
    console.error('disable failed', res.body)
    return json(502, { error: 'paystack_failed' })
  }
  await admin.from('subscriptions').update({ status: 'cancelled', next_payment_at: null, updated_at: new Date().toISOString() }).eq('user_id', userId)
  return json(200, { status: 'cancelled' })
}

async function resume(userId: string) {
  const { data: sub } = await admin.from('subscriptions').select('*').eq('user_id', userId).maybeSingle()
  if (!sub?.subscription_code || !sub.email_token || !['non-renewing', 'cancelled'].includes(sub.status)) return json(404, { error: 'no_subscription' })
  const res = await paystack('/subscription/enable', { method: 'POST', body: JSON.stringify({ code: sub.subscription_code, token: sub.email_token }) })
  if (!res.ok) {
    console.error('enable failed', res.body)
    return json(409, { error: 'cannot_resume' })
  }
  await admin.from('subscriptions').update({ status: 'active', updated_at: new Date().toISOString() }).eq('user_id', userId)
  return json(200, { status: 'active' })
}

async function cardLink(userId: string) {
  const { data: sub } = await admin.from('subscriptions').select('subscription_code, status').eq('user_id', userId).maybeSingle()
  if (!sub?.subscription_code || !LIVE.includes(sub.status)) return json(404, { error: 'no_subscription' })
  const res = await paystack(`/subscription/${encodeURIComponent(sub.subscription_code)}/manage/link`)
  if (!res.ok) return json(502, { error: 'paystack_failed' })
  return json(200, { link: res.body.data.link })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json(405, { error: 'method' })

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: auth } = await admin.auth.getUser(token)
  const user = auth?.user
  if (!user?.email) return json(401, { error: 'sign_in' })

  let body: { action?: string; plan?: string; reference?: string; origin?: string; target?: string }
  try {
    body = await req.json()
  } catch {
    return json(400, { error: 'bad_request' })
  }
  if (body.action === 'status') return json(200, { configured: !!Deno.env.get('PAYSTACK_SECRET_KEY') })
  if (!Deno.env.get('PAYSTACK_SECRET_KEY')) return json(503, { error: 'not_configured' })
  if (body.action === 'checkout') return checkout(user.id, user.email, String(body.plan ?? ''), body.origin)
  if (body.action === 'verify') return verify(user.id, String(body.reference ?? ''))
  if (body.action === 'cancel') return cancel(user.id)
  if (body.action === 'resume') return resume(user.id)
  if (body.action === 'card') return cardLink(user.id)
  if (body.action === 'admin_cancel') {
    const { data: isAdmin } = await admin.from('admins').select('user_id').eq('user_id', user.id).maybeSingle()
    if (!isAdmin) return json(403, { error: 'not_allowed' })
    const res = await cancel(String(body.target ?? ''))
    if (res.status === 200) await admin.from('admin_actions').insert({ admin_id: user.id, action: 'renew_cancelled', target_user: body.target })
    return res
  }
  return json(400, { error: 'bad_action' })
})
