/* eslint-disable no-restricted-globals */
/**
 * Kulüp Kulüp PWA servis worker'ı.
 * - Uygulama kabuğu (index.html) ağ-öncelikli (ağ hızlıysa taze döner)
 * - /assets/* (hash'li dosyalar) cache-first (sürüm değişince yeni ad gelir)
 * - API istekleri ASLA cache'lenmez (stok verisi bayatlamamalı)
 *
 * ── SÜRÜM KURALI (ESKİ ARAYÜZ SORUNU) ──────────────────────────────
 * Bu dosya her değiştiğinde `VERSION` değerini ARTIR. Değer `sw.js` dosyasının
 * İÇİNDE tanımlıdır; tarayıcı `sw.js`'i her açılışta kontrol eder, içerik
 * değişmişse yeni worker'ı kurar ve `activate` olayında eski cache'i siler.
 *
 * Daha önce `CACHE` adı sabit bir dizeydi ('klup-v2') ve hiç değişmiyordu.
 * Bu yüzden `activate` hiçbir zaman eski cache'i silmiyor, `index.html` de
 * cache-first sunulduğu için kullanıcı aylarca ESKİ bundle'ı görüyordu
 * (eski amber palet). Ctrl+Shift+R yalnızca cache'i atlatıyordu.
 * Artık: sürüm otomatik artar + kabuk ağ-öncelikli.
 */
const VERSION = 'klup-v20' // <-- Yeni dağıtımda bu değeri artır.
const CACHE = VERSION
const SHELL = [
  '/', '/index.html', '/manifest.webmanifest', '/favicon.png',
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
        // Yeni sürümde silinmiş bir dosya istenirse sunucu index.html döner;
        // onu .js diye saklamak uygulamayı kalıcı bozardı.
        if (res.ok && !(res.headers.get('content-type') || '').includes('text/html')) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(request, copy))
        }
        return res
      })),
    )
    return
  }
  // Gezinme istekleri: AĞ-ÖNCELİKLİ. Ağ varsa her zaman taze index.html
  // döner; ağ yoksa (uçak modu) cache'li kabukla uygulama açılır.
  // Önceden cache-first idi: kullanıcı yeni dağıtımdan sonra bile eski
  // arayüzü görüyordu.
  // Simülatör ve oda sayfaları ayrı HTML'dir: kabuğun yerine saklanırsa
  // çevrimdışı açılışta uygulama yerine onlar gelirdi.
  if (/^\/(sim|oda)\//.test(url.pathname)) return
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          // Sunucu hata sayfası dönerse kabuk onunla ezilmesin.
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put('/index.html', copy))
          }
          return res
        })
        .catch(() => caches.match('/index.html').then((hit) => hit || caches.match('/'))),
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
