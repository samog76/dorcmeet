// Sends Web Push notifications for a new message. Called by the on_message_push database trigger
// (pg_net) with a shared secret; keys come from Vault via push_config().
//
// Test pushes: a signed-in user can send { test: true } with their own access token to ping their
// own devices (the "Send test notification" button); the hook secret plus { test_user_id } does the
// same for one account from the database.
//
// Announcements: an admin sends { announce: <announcement id> } with their own access token to push a
// published announcement to every student's devices, once (pushed_at is claimed atomically). The hook
// secret plus { announce_id } does the same from the database.
//
// Matches: the on_match_push trigger sends { match_id, notify: [user ids] } when two people both said
// yes; each of them gets "It's mutual" and the notification opens their chats, where it celebrates.
//
// Likes: the on_like_push trigger sends { liked_user, pending } when someone swiped right on a student
// (at most every 3 hours). It never says who: that stays secret unless it's mutual or they have Plus.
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

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

type Sub = { endpoint: string; p256dh: string; auth: string; disguise: boolean; show_preview: boolean; last_sent_at: string | null }

// only real browser push services (the database checks this too); never POST to arbitrary URLs
const PUSH_HOST = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]+\.push\.apple\.com)\//

/** Sends one payload to one device; forgets devices the browser has thrown away. */
async function sendOne(s: Sub, payload: Record<string, unknown>, ttl: number, urgency: 'high' | 'normal' = 'high') {
  try {
    await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: ttl, urgency })
    return true
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    // the browser threw this subscription away (uninstalled, permission revoked): forget it
    if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
    else console.error('push failed', status, (e as Error).message)
    return false
  }
}

/** Push one payload to each of one student's devices. */
async function deliver(subs: Sub[], payloadFor: (s: Sub) => Record<string, unknown>, ttl: number) {
  let sent = 0
  await Promise.all(
    subs.filter((s) => PUSH_HOST.test(s.endpoint)).slice(0, 8).map(async (s) => {
      if (await sendOne(s, payloadFor(s), ttl)) {
        sent++
        await admin.from('push_subscriptions').update({ last_sent_at: new Date().toISOString() }).eq('endpoint', s.endpoint)
      }
    }),
  )
  return sent
}

/** An admin pushes a published announcement to every student, once. */
// adminId null: sent from the database with the hook secret (by the dorcmeet team, not a student)
async function sendAnnouncement(adminId: string | null, id: string) {
  if (adminId) {
    const { data: isAdmin } = await admin.from('admins').select('user_id').eq('user_id', adminId).maybeSingle()
    if (!isAdmin) return json(403, { error: 'not_allowed' })
  }
  // claim it first, so two clicks (or two admins) can never send the same post twice
  const { data: ann } = await admin.from('announcements').update({ pushed_at: new Date().toISOString() })
    .eq('id', id).eq('published', true).is('pushed_at', null).select('id, title, body').maybeSingle()
  if (!ann) return json(409, { error: 'already_sent_or_hidden' })

  // every device of every active student, at most 8 per student
  const subs: (Sub & { user_id: string })[] = []
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from('push_subscriptions').select('*, profiles!inner(onboarded, suspended)')
      .eq('profiles.onboarded', true).eq('profiles.suspended', false).range(from, from + 999)
    if (!data?.length) break
    subs.push(...(data as (Sub & { user_id: string })[]))
    if (data.length < 1000) break
  }
  const perUser = new Map<string, number>()
  const targets = subs.filter((s) => {
    // devices disguised as the Planner never get dorcmeet news: it would give the disguise away
    if (s.disguise || !PUSH_HOST.test(s.endpoint)) return false
    const n = (perUser.get(s.user_id) ?? 0) + 1
    perUser.set(s.user_id, n)
    return n <= 8
  })
  const payload = (s: Sub) => ({
    title: 'dorcmeet',
    body: s.show_preview && ann.body ? clip(`${ann.title} — ${ann.body}`, 140) : clip(ann.title, 120),
    icon: '/icons/icon-192.png',
    url: '/app?news=1',
    tag: `news-${ann.id}`,
  })
  let sent = 0
  for (let i = 0; i < targets.length; i += 25) {
    const results = await Promise.all(targets.slice(i, i + 25).map((s) => sendOne(s, payload(s), 60 * 60 * 72, 'normal')))
    sent += results.filter(Boolean).length
  }
  return json(200, { sent, devices: targets.length, students: perUser.size })
}

async function sendTest(userId: string) {
  const { data: subs } = await admin.from('push_subscriptions').select('*').eq('user_id', userId)
  if (!subs?.length) return json(200, { sent: 0, devices: 0 })
  // one test every 10 seconds per account is plenty
  if (subs.some((s) => s.last_sent_at && Date.now() - new Date(s.last_sent_at).getTime() < 10_000)) return json(429, { error: 'wait' })
  // stamp before sending, so endpoints that fail can't be hammered with repeated tests
  await admin.from('push_subscriptions').update({ last_sent_at: new Date().toISOString() }).eq('user_id', userId)
  const sent = await deliver(
    subs,
    (s) =>
      s.disguise
        ? { title: 'Planner', body: 'Test reminder — notifications are working', icon: '/icons/planner-192.png', url: '/app/me?disguise=1', tag: 'test', test: true }
        : { title: 'dorcmeet', body: 'Notifications are working ✓ You’ll hear about new messages and calls here.', icon: '/icons/icon-192.png', url: '/app/me', tag: 'test', test: true },
    600,
  )
  return json(200, { sent, devices: subs.length })
}

async function sendMatch(matchId: string, notify: unknown[] | null) {
  const { data: match } = await admin.from('matches').select('id, user_a, user_b, via_crush').eq('id', matchId).maybeSingle()
  if (!match) return new Response('no match', { status: 200 })
  const people = [match.user_a, match.user_b] as string[]
  const to = notify ? people.filter((u) => notify.includes(u)) : people
  let sent = 0
  for (const user of to) {
    const other = user === match.user_a ? match.user_b : match.user_a
    const [{ data: peer }, { data: subs }] = await Promise.all([
      admin.from('profiles').select('first_name, alias').eq('id', other).maybeSingle(),
      admin.from('push_subscriptions').select('*').eq('user_id', user),
    ])
    if (!subs?.length) continue
    const name = peer?.first_name || peer?.alias || 'Someone'
    const headline = match.via_crush ? 'Mutual secret crush ✦' : 'It’s mutual ✦'
    sent += await deliver(
      subs,
      (s) => {
        const payload = s.disguise
          ? { title: 'Planner', body: 'A new contact was added', icon: '/icons/planner-192.png', url: '/app/chats?disguise=1' }
          : s.show_preview
            ? { title: headline, body: `You and ${name} both said yes. Say hi 👋`, icon: '/icons/icon-192.png', url: '/app/chats' }
            : { title: 'dorcmeet', body: `${headline} You have a new match. Say hi 👋`, icon: '/icons/icon-192.png', url: '/app/chats' }
        return { ...payload, tag: `match-${match.id}` }
      },
      60 * 60 * 24 * 3,
    )
  }
  return json(200, { sent })
}

async function sendLike(userId: string, pending: number) {
  const [{ data: me }, { data: subs }] = await Promise.all([
    admin.from('profiles').select('plus_until').eq('id', userId).maybeSingle(),
    admin.from('push_subscriptions').select('*').eq('user_id', userId).eq('disguise', false),
  ])
  if (!subs?.length) return json(200, { sent: 0 })
  // Plus shows who on "Wants to connect"; everyone else finds them by swiping
  const url = me?.plus_until && new Date(me.plus_until) > new Date() ? '/app/likes' : '/app'
  const who = pending > 1 ? `${pending} people said yes to you` : 'Someone said yes to you'
  const sent = await deliver(
    subs,
    (s) => ({
      ...(s.show_preview
        ? { title: `${who} 💛`, body: 'Keep swiping. If you say yes to them too, it’s a match.' }
        : { title: 'dorcmeet', body: 'Someone new is interested 👀' }),
      icon: '/icons/icon-192.png',
      url,
      tag: 'likes',
    }),
    60 * 60 * 6,
  )
  return json(200, { sent })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return new Response('method', { status: 405 })
  const cfg = await getConfig()
  const body = await req.json().catch(() => ({}))

  if (body.test === true || typeof body.announce === 'string') {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data } = await admin.auth.getUser(token)
    if (!data.user) return json(401, { error: 'signed_out' })
    return body.test === true ? sendTest(data.user.id) : sendAnnouncement(data.user.id, body.announce)
  }

  if (!cfg.push_hook_secret || !timingSafeEqual(req.headers.get('x-hook-secret') ?? '', cfg.push_hook_secret)) return new Response('forbidden', { status: 401 })
  if (typeof body.test_user_id === 'string') return sendTest(body.test_user_id)
  if (typeof body.announce_id === 'string') return sendAnnouncement(null, body.announce_id)

  if (typeof body.liked_user === 'string') return sendLike(body.liked_user, Math.max(1, Number(body.pending) || 1))
  if (typeof body.match_id === 'string') return sendMatch(body.match_id, Array.isArray(body.notify) ? body.notify : null)

  const { message_id } = body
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
    msg.kind === 'meetup' ? '📍 Sent a meetup plan' : msg.kind === 'sticker' ? 'Sent a sticker' : msg.kind === 'icebreaker' ? `✦ ${clip(msg.body, 110)}` : clip(msg.body, 120)

  const sent = await deliver(
    subs,
    (s) => {
      const payload = s.disguise
        ? { title: 'Planner', body: isCall ? 'Reminder: you have a call' : 'You have a new note', icon: '/icons/planner-192.png', url: `${chatUrl}?disguise=1` }
        : s.show_preview
          ? { title: isCall ? `${name} is calling` : name, body: isCall ? (video ? 'Incoming video call' : 'Incoming voice call') : previewText, icon: '/icons/icon-192.png', url: chatUrl }
          : { title: 'dorcmeet', body: isCall ? 'Incoming call' : 'You have a new message', icon: '/icons/icon-192.png', url: chatUrl }
      return { ...payload, tag: isCall ? `call-${msg.id}` : `chat-${msg.match_id}`, call: isCall }
    },
    isCall ? 40 : 60 * 60 * 24,
  )
  return json(200, { sent, devices: subs.length })
})
