const CACHE_NAME = 'goal-tracker-v1'
const APP_SHELL = ['/', '/manifest.webmanifest', '/icons/trex-goal-tracker-192.png', '/icons/trex-goal-tracker-512.png']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)))
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('goal-tracker-') && key !== CACHE_NAME).map(key => caches.delete(key))
  )))
  self.clients.claim()
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone()
      caches.open(CACHE_NAME).then(cache => cache.put('/', copy))
      return response
    }).catch(() => caches.match('/')))
    return
  }

  event.respondWith(caches.match(request).then(cached => {
    if (cached) return cached
    return fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone()
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy))
      }
      return response
    })
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const appWindow = windows.find(windowClient => new URL(windowClient.url).origin === self.location.origin)
    return appWindow ? appWindow.focus() : clients.openWindow('/')
  }))
})