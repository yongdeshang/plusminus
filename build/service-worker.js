// Filled by the Vite build after HTML, scripts, styles and icons have been emitted.
const assets = /* BUILD_ASSETS */ []
const scope = self.registration.scope
const prefix = 'plusminus-shell:' + scope + ':'
const cacheName = prefix + '__BUILD_VERSION__'
const assetURLs = new Set(assets.map(asset => new URL(asset.path, scope).href))
const shellURL = new URL('index.html', scope).href

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    const requests = assets.map(asset => new Request(new URL(asset.path, scope), {
      cache: 'reload',
      integrity: asset.integrity,
    }))
    await cache.addAll(requests)
    // Let existing app windows finish using their own complete release.
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const obsolete = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName)
    await Promise.all(obsolete.map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data !== 'activate-update' || !event.source || !event.ports[0]) return
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const others = clients.some(client => client.id !== event.source.id && client.url.startsWith(scope))
    if (others) event.ports[0].postMessage('other-windows')
    else await self.skipWaiting()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  url.hash = ''
  const isAppNavigation = request.mode === 'navigate' && (url.href === scope || url.href === shellURL)
  if (!isAppNavigation && !assetURLs.has(url.href)) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    const saved = await cache.match(isAppNavigation ? shellURL : url.href)
    return saved ?? fetch(request)
  })())
})
