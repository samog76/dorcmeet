// Sends Web Push notifications for a new message. Called by the on_message_push database trigger
// (pg_net) with a shared secret; keys come from Vault via push_config().
//
// Privacy: by default a notification only says "You have a new message". Devices that turned on
// previews get the sender's name and text; devices installed with the disguised Planner icon get
// "You have a new note" and open into the planner.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import webpush from 'npm:web-push@3.6.7'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

interface Config { vapid_public: string; vapid_private: string; push_hook_secret: string }
let config: Config | null = null
async function getConfig() {
  if (!config) {
    const { data, error } = await admin.rpc('push_config')
    if (error || !data) throw new Error('push config unavailable')
    config = data as Config
    webpush.setVapidDetails('mailto:noreply@dorcmeet.com', config.vapid_public, config.vapid_private)
  }
  return config
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 })
  const cfg = await getConfig()
  if (!timingSafeEqual(req.headers.get('x-hook-secret') ?? '', cfg.push_hook_secret)) return new Response('forbidden', { status: 401 })

  const { message_id } = await req.json().catch(() => ({}))
  const { data: msg } = await admin.from('messages').select('id, match_id, sender_id, kind, body, meta').eq('id', message_id).maybeSingle()
  if (!msg) return new Response('no message', { status: 200 })
  const { data: match } = await admin.from('matches').select('user_a, user_b').eq('id', msg.match_id).maybeSingle()
  if (!match) return new Response('no match', { status: 200 })
  const recipient = match.user_a === msg.sender_id ? match.user_b : match.user_a

  const [{ data: sender }, { data: subs }] = await Promise.all([
    admin.from('profiles').select('first_name, alias').eq('id', msg.sender_id).maybeSingle(),
    admin.from('push_subscriptions').select('*').eq('user_id', recipient),
  ])
  if (!subs?.length) return new Response('no devices', { status: 200 })

  const name = sender?.first_name || sender?.alias || 'Someone'
  const isCall = msg.kind === 'call'
  const video = isCall && (msg.meta as { video?: boolean })?.video
  const chatUrl = `/app/chat/${msg.match_id}`
  const previewText =
    msg.kind === 'meetup' ? '📍 Sent a meetup plan' : msg.kind === 'icebreaker' ? `✦ ${clip(msg.body, 110)}` : clip(msg.body, 120)

  let sent = 0
  await Promise.all(
    subs.map(async (s) => {
      const payload = s.disguise
        ? { title: 'Planner', body: isCall ? 'Reminder: you have a call' : 'You have a new note', icon: '/icons/planner-192.png', url: `${chatUrl}?disguise=1` }
        : s.show_preview
          ? { title: isCall ? `${name} is calling` : name, body: isCall ? (video ? 'Incoming video call' : 'Incoming voice call') : previewText, icon: '/icons/icon-192.png', url: chatUrl }
          : { title: 'dorcmeet', body: isCall ? 'Incoming call' : 'You have a new message', icon: '/icons/icon-192.png', url: chatUrl }
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ ...payload, tag: isCall ? `call-${msg.id}` : `chat-${msg.match_id}`, call: isCall }),
          { TTL: isCall ? 40 : 60 * 60 * 24, urgency: 'high' },
        )
        sent++
        await admin.from('push_subscriptions').update({ last_sent_at: new Date().toISOString() }).eq('endpoint', s.endpoint)
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        // the browser threw this subscription away (uninstalled, permission revoked): forget it
        if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
        else console.error('push failed', status, (e as Error).message)
      }
    }),
  )
  return new Response(JSON.stringify({ sent, devices: subs.length }), { status: 200, headers: { 'content-type': 'application/json' } })
})
