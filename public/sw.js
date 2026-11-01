// dorcmeet service worker: fast repeat loads and an offline screen.
// Only same-origin GETs are handled; Supabase (data, realtime, auth) always goes to the network.
const VERSION = 'dm-v10'
const SHELL = ['/index.html', '/offline.html', '/manifest.json', '/icons/icon-192.png', '/icon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
  if (url.origin !== self.location.origin && !fonts) return

  // pages: always try the network for the latest app, fall back to the cached shell, then the offline page
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          // only a real page becomes the offline shell (never an error page)
          if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) caches.open(VERSION).then((c) => c.put('/index.html', copy))
          return res
        })
        .catch(async () => (await caches.match('/index.html')) || caches.match('/offline.html')),
    )
    return
  }

  // hashed build files never change: cache first
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)) }
        return res
      })),
    )
    return
  }

  // icons, fonts and other static files: serve cached, refresh in the background
  event.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)) }
        return res
      }).catch(() => hit)
      return hit || net
    }),
  )
})

// ---------- push notifications ----------
// Safari (iPhone and Mac) requires a visible notification for every push and can cancel the
// subscription over silent ones, so WebKit always shows it
const ua = self.navigator.userAgent
const mustShow = /iPhone|iPad|iPod/.test(ua) || (/Safari\//.test(ua) && !/Chrome|Chromium|Android|Edg\//.test(ua))

self.addEventListener('push', (event) => {
  let d = {}
  try {
    d = event.data ? event.data.json() : {}
  } catch {
    d = {}
  }
  const title = d.title || 'dorcmeet'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      // dorcmeet is open and in front: the in-app toast already covers it (test pushes always show)
      if (!mustShow && !d.test && wins.some((w) => w.focused && w.visibilityState === 'visible')) return
      return self.registration.showNotification(title, {
        body: d.body || 'You have a new message',
        icon: d.icon || '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        tag: d.tag || 'dorcmeet',
        renotify: true,
        requireInteraction: !!d.call,
        vibrate: d.call ? [200, 100, 200, 100, 200] : [80, 40, 80],
        data: { url: d.url || '/app/chats' },
      })
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/app/chats', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const win = wins.find((w) => new URL(w.url).origin === self.location.origin)
      if (win) {
        // an open app routes in place (a full page load would drop a call in progress)
        if (new URL(win.url).pathname.startsWith('/app')) {
          win.postMessage({ type: 'dm:navigate', url: new URL(url).pathname + new URL(url).search })
          return win.focus()
        }
        return win.focus().then((w) => (w && 'navigate' in w ? w.navigate(url) : undefined))
      }
      return self.clients.openWindow(url)
    }),
  )
})

// the browser rotated this device's push subscription: tell the app to save the new one next time it opens
self.addEventListener('pushsubscriptionchange', () => {})
