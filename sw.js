'use strict';

const scope = self.registration.scope;
const prefix = 'pdf-korrektur:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + 'c3774b732efc8442';
const appFiles = [
  'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'
].map(file => new URL(file, scope).href);
const index = appFiles[0];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(appFiles.map(url => new Request(url, {
      cache: 'no-store', mode: 'same-origin', redirect: 'error', credentials: 'omit'
    })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Nur beim Öffnen einer Seite nach der aktuellen Fassung fragen. Kein Neuladen
// bereits geöffneter Fenster. Auch nach einem Update bleibt die Offline-Adresse gleich.
async function openEditor(request) {
  let response;
  try {
    response = await fetch(request, { cache: 'no-store', redirect: 'error' });
    if (response.status === 200 && /^text\/html\b/i.test(response.headers.get('content-type') || '')) {
      return response;
    }
  } catch {
    // Ohne Netz die zuletzt vollständig installierte Version öffnen.
  }
  return (await caches.match(index, { cacheName })) || response || Response.error();
}

// Nur die Installation schreibt in den Cache. version.json, Nutzerdokumente
// und Adressen mit Aktualisierungsparametern werden nie dort abgelegt.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  if (request.mode === 'navigate') {
    const url = new URL(request.url);
    if (url.search && !url.searchParams.has('aktualisieren')) return;
    url.search = url.hash = '';
    if (url.href === scope || url.href === index) event.respondWith(openEditor(request));
    return;
  }
  if (request.url === index || !appFiles.includes(request.url)) return;
  event.respondWith((async () => {
    const cached = await caches.match(request.url, { cacheName });
    return cached || fetch(request);
  })());
});
