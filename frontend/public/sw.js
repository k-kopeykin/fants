const CACHE = 'fanty-shell-v2'
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function handleShare(request) {
  try {
    const incoming = await request.formData()
    const file = incoming.get('media')
    const body = new FormData()
    if (file) body.append('media', file)
    body.append('description', '')
    await fetch('/api/fantasies/quick', { method: 'POST', body, credentials: 'include' })
  } catch { /* файл не дошёл — просто открываем приложение */ }
  return Response.redirect('/', 303)
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  if (url.pathname === '/share-target' && req.method === 'POST') {
    event.respondWith(handleShare(req))
    return
  }
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/media')) return
  if (req.method !== 'GET') return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('/index.html', copy))
          return res
        })
        .catch(() => caches.match('/index.html')),
    )
    return
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        })
        .catch(() => cached)
      return cached || network
    }),
  )
})