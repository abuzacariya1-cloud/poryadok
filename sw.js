// Работа без интернета: при первом открытии сохраняем всё приложение.
const CACHE = 'poryadok-v1'
const BASE = ['./', './manifest.webmanifest', './fonts/inter.woff2', './icons/icon-192.png', './icons/apple-touch-icon.png', './icons/favicon-48.png']

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const html = await (await fetch('./', { cache: 'no-store' })).text()
    const files = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1])
    await cache.addAll([...BASE, ...files])
    self.skipWaiting()
  })())
})

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k)
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  if (e.request.mode === 'navigate') {
    // страница: сначала свежая из сети, без сети — сохранённая
    e.respondWith((async () => {
      try {
        const r = await fetch(e.request)
        const c = await caches.open(CACHE)
        c.put('./', r.clone())
        return r
      } catch {
        return (await caches.match('./')) || Response.error()
      }
    })())
    return
  }
  // файлы: сначала сохранённые, потом из сети
  e.respondWith((async () => {
    const hit = await caches.match(e.request)
    if (hit) return hit
    const r = await fetch(e.request)
    if (r.ok) (await caches.open(CACHE)).put(e.request, r.clone())
    return r
  })())
})
