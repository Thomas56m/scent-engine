// Service worker de Scent Engine. vite.config.ts antepone SW_VERSION y SW_PRECACHE en el build.
// Solo guarda en caché archivos PÚBLICOS del propio origen (app y catálogo). Nunca datos del
// usuario: la colección vive en localStorage y no pasa por aquí. No hay peticiones a terceros.
/* global SW_VERSION, SW_PRECACHE */

const CACHE_PREFIX = 'scent-engine-app-'
const CACHE = CACHE_PREFIX + SW_VERSION

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SW_PRECACHE.map((url) => new Request(url, { cache: 'reload', credentials: 'omit' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Navegación: red primero (para recibir despliegues nuevos) y, sin conexión, la app en caché.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/', { cacheName: CACHE }).then((hit) => hit ?? Response.error())))
    return
  }

  // Recursos estáticos versionados: caché primero, red como respaldo.
  event.respondWith(caches.match(request, { cacheName: CACHE }).then((hit) => hit ?? fetch(request)))
})
