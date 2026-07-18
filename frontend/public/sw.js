// Hand-written service worker (no Workbox/Serwist: their Next integrations
// inject via webpack, and this app builds with Turbopack).
//
// Strategy, deliberately narrow:
// - Precache the offline fallback page and the assets it references.
// - Navigations: network-first; when the network fails, show /offline.html.
//   Page HTML is never cached — most of it is authenticated, per-user content.
// - /_next/static/*: cache-first. Filenames are content-hashed and immutable.
// - Everything else (notably /api/* and /_next/image) goes straight to the
//   network, untouched.
//
// Bump VERSION whenever precached files change so old caches are dropped.
const VERSION = 'v1';
const STATIC_CACHE = `gesa-static-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/android-chrome-192x192.png'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)),
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            const names = await caches.keys();
            await Promise.all(
                names.filter((n) => n !== STATIC_CACHE).map((n) => caches.delete(n)),
            );
            await self.clients.claim();
        })(),
    );
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request).catch(() => caches.match(OFFLINE_URL)),
        );
        return;
    }

    if (url.pathname.startsWith('/_next/static/')) {
        event.respondWith(
            caches.open(STATIC_CACHE).then(async (cache) => {
                const cached = await cache.match(request);
                if (cached) return cached;
                const response = await fetch(request);
                if (response.ok) cache.put(request, response.clone());
                return response;
            }),
        );
        return;
    }

    if (PRECACHE.includes(url.pathname)) {
        event.respondWith(
            caches.match(request).then((cached) => cached ?? fetch(request)),
        );
    }
});
