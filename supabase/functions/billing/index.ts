// dorcmeet Plus checkout via Paystack.
//   checkout: creates a pending payment for the signed-in user and returns Paystack's hosted checkout URL
//   verify:   asks Paystack whether that payment succeeded and, if so, grants Plus (idempotent with the webhook)
// Secret: PAYSTACK_SECRET_KEY (sk_test_... or sk_live_...)
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const ALLOWED_RETURN = [/^https:\/\/(www\.)?dorcmeet\.com$/, /^https:\/\/dorcmeet\.onrender\.com$/, /^http:\/\/localhost:\d+$/]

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

async function checkout(userId: string, email: string, planId: string, origin: unknown) {
  const { data: plan } = await admin.from('plans').select('*').eq('id', planId).eq('active', true).maybeSingle()
  if (!plan) return json(400, { error: 'bad_plan' })
  const { data: profile } = await admin.from('profiles').select('suspended').eq('id', userId).maybeSingle()
  if (!profile || profile.suspended) return json(403, { error: 'not_allowed' })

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
      channels: ['card', 'bank_transfer', 'ussd', 'bank'],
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
  if (tx.currency !== 'NGN' || tx.amount < pay.amount_kobo) {
    console.error('amount/currency mismatch', reference, tx.amount, tx.currency)
    return json(400, { error: 'mismatch' })
  }
  const { data: until, error } = await admin.rpc('grant_plus', { p_reference: reference, p_amount: tx.amount })
  if (error) {
    console.error('grant failed', error)
    return json(500, { error: 'grant_failed' })
  }
  return json(200, { status: 'success', plus_until: until })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json(405, { error: 'method' })

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: auth } = await admin.auth.getUser(token)
  const user = auth?.user
  if (!user?.email) return json(401, { error: 'sign_in' })

  let body: { action?: string; plan?: string; reference?: string; origin?: string }
  try {
    body = await req.json()
  } catch {
    return json(400, { error: 'bad_request' })
  }
  if (body.action === 'status') return json(200, { configured: !!Deno.env.get('PAYSTACK_SECRET_KEY') })
  if (!Deno.env.get('PAYSTACK_SECRET_KEY')) return json(503, { error: 'not_configured' })
  if (body.action === 'checkout') return checkout(user.id, user.email, String(body.plan ?? ''), body.origin)
  if (body.action === 'verify') return verify(user.id, String(body.reference ?? ''))
  return json(400, { error: 'bad_action' })
})
