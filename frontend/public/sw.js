/* eslint-disable no-restricted-globals */
/**
 * Kulüp Kulüp PWA servis worker'ı.
 * - Uygulama kabuğu (index.html) cache-first + arka planda tazele
 * - /assets/* (hash'li dosyalar) cache-first (sürüm değişince yeni ad gelir)
 * - API istekleri ASLA cache'lenmez (stok verisi bayatlamamalı)
 */
const CACHE = 'klup-v2'
const SHELL = [
  '/', '/index.html', '/manifest.webmanifest', '/favicon.svg',
  '/icon-192.png', '/icon-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  // API veya başka origin: dokunma (veri her zaman taze kalmalı).
  if (url.pathname.startsWith('/api/') || url.origin !== self.location.origin) return

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((res) => {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(request, copy))
        return res
      })),
    )
    return
  }

  // Gezinme istekleri: cache-first, sonra arka planda tazele.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('/index.html').then((hit) => {
        const fresh = fetch(request)
          .then((res) => {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put('/index.html', copy))
            return res
          })
          .catch(() => hit)
        return hit || fresh
      }),
    )
  }
})

// Bildirimlere tıklanınca uygulamayı öne getir.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus()
      }
      return self.clients.openWindow('/')
    }),
  )
})
