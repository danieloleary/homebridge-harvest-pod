// Cache only public shell assets. Bump the cache name when the shell changes.
// Never cache authenticated reads.
const cacheName = 'harv-glance-v8'
const shell = [
  '/pwa/', '/pwa/glance.css', '/pwa/glance.js', '/pwa/tokens.css',
  '/pwa/battery.css', '/pwa/battery.js', '/pwa/icon-192.png', '/pwa/icon-512.png', '/pwa/manifest.webmanifest',
]
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('harv-glance-') && name !== cacheName) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin ||
      url.search || !shell.includes(url.pathname) || event.request.headers.has('Authorization')) return
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(event.request)) || fetch(event.request)))
})
