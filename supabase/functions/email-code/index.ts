// dorcmeet sign-in codes: we generate and email our own 6-digit code, then mint a Supabase
// session token with auth.admin.generateLink (which never sends an email itself).
//
// Mail providers, tried in this order using whichever secrets are set:
//   RESEND_API_KEY (+ optional MAIL_FROM)  -> Resend, from noreply@dorcmeet.com (free, 3,000/month)
//   GMAIL_USER + GMAIL_APP_PASSWORD        -> Gmail SMTP (free, ~500/day), shown as noreply@dorcmeet.com
//                                             once that is a verified "Send mail as" alias (GMAIL_FROM overrides)
//   BREVO_API_KEY + MAIL_FROM              -> Brevo API (free, 300/day)
// If one fails the next is tried, so a provider outage doesn't block sign-in.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
// student addresses only: …@student.babcock.edu.ng, plain local parts (no "+tag" aliases of one inbox)
const BABCOCK = /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?@student\.babcock\.edu\.ng$/

const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const admin = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

async function hashCode(email: string, code: string) {
  const bytes = new TextEncoder().encode(`${email}:${code}:${SERVICE_KEY}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function newCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000
  return n.toString().padStart(6, '0')
}

type Provider = 'resend' | 'gmail' | 'brevo'

function providers(): Provider[] {
  const list: Provider[] = []
  if (Deno.env.get('RESEND_API_KEY')) list.push('resend')
  if (Deno.env.get('GMAIL_USER') && Deno.env.get('GMAIL_APP_PASSWORD')) list.push('gmail')
  if (Deno.env.get('BREVO_API_KEY') && Deno.env.get('MAIL_FROM')) list.push('brevo')
  return list
}

function emailHtml(code: string) {
  const digits = code.split('').map((d) => `<td style="width:44px;height:56px;background:#36262A;border-radius:12px;font:700 30px/56px Georgia,serif;color:#FFF4EA;text-align:center">${d}</td>`).join('<td style="width:8px"></td>')
  return `<!doctype html><html><body style="margin:0;background:#1F1517;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1F1517;padding:32px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#2C1F21;border:1px solid #433632;border-radius:24px;padding:32px">
<tr><td style="font:italic 28px Georgia,serif;color:#FFF4EA">dorc<span style="color:#FF8F6B">meet</span></td></tr>
<tr><td style="padding-top:20px;font-size:16px;line-height:24px;color:#E0CFC2">Here’s your sign-in code. It expires in 10 minutes.</td></tr>
<tr><td style="padding-top:24px"><table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr>${digits}</tr></table></td></tr>
<tr><td style="padding-top:24px;font-size:13px;line-height:20px;color:#9E897C">If you didn’t try to sign in, you can ignore this email. Never share this code with anyone.</td></tr>
<tr><td style="padding-top:16px;border-top:1px solid #433632;font-size:12px;line-height:18px;color:#7C695E">This is an automated message from a no-reply address. Replies are not received.</td></tr>
</table></td></tr></table></body></html>`
}

async function sendVia(p: Provider, to: string, subject: string, text: string, html: string) {
  if (p === 'resend') {
    const from = Deno.env.get('MAIL_FROM') || 'noreply@dorcmeet.com'
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'content-type': 'application/json' },
      // unique ref id stops Gmail from collapsing consecutive code emails into one thread
      body: JSON.stringify({ from: `dorcmeet <${from}>`, to: [to], subject, html, text, headers: { 'X-Entity-Ref-ID': crypto.randomUUID() } }),
    })
    if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`)
    return
  }
  if (p === 'gmail') {
    const user = Deno.env.get('GMAIL_USER')!
    const client = new SMTPClient({
      connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: user, password: Deno.env.get('GMAIL_APP_PASSWORD')!.replace(/\s+/g, '') } },
    })
    try {
      // Gmail only honours this From if the address is a verified "Send mail as" alias of the account;
      // otherwise it silently falls back to the Gmail address, so sending never breaks.
      const from = Deno.env.get('GMAIL_FROM') || 'noreply@dorcmeet.com'
      await client.send({ from: `dorcmeet <${from}>`, to, subject, content: text, html })
    } finally {
      await client.close()
    }
    return
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': Deno.env.get('BREVO_API_KEY')!, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'dorcmeet', email: Deno.env.get('MAIL_FROM') }, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
  })
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`)
}

async function sendMail(to: string, code: string) {
  const subject = `${code} is your dorcmeet code`
  const text = `Your dorcmeet sign-in code is ${code}. It expires in 10 minutes. If you didn't try to sign in, ignore this email.\n\nThis is an automated message from a no-reply address. Replies are not received.`
  const html = emailHtml(code)
  let lastError: unknown = new Error('no mail provider configured')
  for (const p of providers()) {
    try {
      await sendVia(p, to, subject, text, html)
      return p
    } catch (e) {
      console.error(`send via ${p} failed`, e)
      lastError = e
    }
  }
  throw lastError
}

async function handleSend(email: string, ip: string) {
  if (!providers().length) return json(503, { error: 'not_configured' })
  const code = newCode()
  // one atomic claim in the database: resend spacing, per-address and per-IP limits, and a daily budget
  const { data: claim, error } = await admin.rpc('claim_email_send', { p_email: email, p_hash: await hashCode(email, code), p_ip: ip })
  if (error) return json(500, { error: 'store_failed' })
  if (typeof claim === 'string' && claim.startsWith('wait:')) return json(429, { error: 'wait', retry_in: Number(claim.slice(5)) || 55 })
  if (claim === 'busy') return json(503, { error: 'send_failed' })
  if (claim === 'blocked') return json(403, { error: 'blocked' })
  if (claim !== 'ok') return json(429, { error: 'too_many' })
  try {
    await sendMail(email, code)
  } catch (e) {
    console.error('send failed', e)
    return json(502, { error: 'send_failed' })
  }
  return json(200, { ok: true })
}

async function handleVerify(email: string, code: string) {
  // the attempt is counted before comparing, in one locked statement, so parallel guesses can't
  // share an attempt: 5 tries per code and 15 wrong tries per address per day
  const { data: result, error: checkError } = await admin.rpc('consume_email_code', { p_email: email, p_hash: await hashCode(email, code) })
  if (checkError) return json(500, { error: 'store_failed' })
  if (result === 'expired') return json(400, { error: 'expired' })
  if (result === 'locked') return json(429, { error: 'locked' })
  if (result !== 'ok') return json(400, { error: 'wrong', remaining: Number(String(result).split(':')[1]) || 0 })

  // first sign-in creates the account (the Babcock-only trigger still applies)
  const created = await admin.auth.admin.createUser({ email, email_confirm: true })
  if (created.error && !/already|exists|registered/i.test(created.error.message)) {
    console.error('create failed', created.error)
    return json(500, { error: 'create_failed' })
  }
  // dorcmeet never uses passwords. If someone pre-registered this address with a password (via the
  // plain Supabase signup endpoint), proving the inbox here must not hand them the account: replace
  // any password with a random one nobody knows.
  if (created.error) {
    const { data: uid } = await admin.rpc('user_id_for_email', { p_email: email })
    if (uid) {
      const scrub = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')
      const { error } = await admin.auth.admin.updateUserById(String(uid), { password: scrub })
      if (error) console.error('password scrub failed', error)
    }
  }
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  if (link.error || !link.data.properties?.hashed_token) {
    console.error('link failed', link.error)
    return json(500, { error: 'session_failed' })
  }
  return json(200, { token_hash: link.data.properties.hashed_token })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json(405, { error: 'method' })
  let body: { action?: string; email?: string; code?: string }
  try {
    body = await req.json()
  } catch {
    return json(400, { error: 'bad_request' })
  }
  const email = String(body.email ?? '').normalize('NFKC').trim().toLowerCase()
  if (email.length > 254 || !BABCOCK.test(email)) return json(400, { error: 'not_babcock' })
  if (body.action === 'status') return json(200, { configured: providers().length > 0 })
  // best effort: the first address the platform's proxy saw
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim().slice(0, 64)
  if (body.action === 'send') return handleSend(email, ip)
  if (body.action === 'verify') {
    const code = String(body.code ?? '').replace(/\D/g, '')
    if (code.length !== 6) return json(400, { error: 'wrong' })
    return handleVerify(email, code)
  }
  return json(400, { error: 'bad_action' })
})
