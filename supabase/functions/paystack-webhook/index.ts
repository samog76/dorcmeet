// Paystack webhook: grants Plus when Paystack reports a successful charge, even if the student
// closed the browser before returning to dorcmeet. Requests are authenticated by Paystack's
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

  let event: { event?: string; data?: { reference?: string; amount?: number; currency?: string; status?: string } }
  try {
    event = JSON.parse(raw)
  } catch {
    return new Response('bad json', { status: 400 })
  }

  if (event.event === 'charge.success' && event.data?.status === 'success' && event.data.reference) {
    const { reference, amount = 0, currency } = event.data
    const { data: pay } = await admin.from('payments').select('amount_kobo, status').eq('reference', reference).maybeSingle()
    if (pay && pay.status !== 'success' && currency === 'NGN' && amount >= pay.amount_kobo) {
      const { error } = await admin.rpc('grant_plus', { p_reference: reference, p_amount: amount })
      if (error) {
        console.error('grant failed', reference, error)
        return new Response('retry', { status: 500 }) // Paystack retries non-200s
      }
    }
  }
  // acknowledge everything else so Paystack stops retrying
  return new Response('ok', { status: 200 })
})
