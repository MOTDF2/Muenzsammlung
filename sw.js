// Service Worker: cached die App-Shell, damit sie auch ohne Internet startet.
// Version erhöhen, wenn index.html/manifest.json geändert werden.
//
// Strategie: index.html/manifest.json werden "Network-First" geladen (immer
// zuerst versuchen, aktuelle Version vom Server zu holen; nur bei fehlender
// Verbindung auf den Cache zurückfallen). Reine Assets (Icons) bleiben
// Cache-First, da sie sich praktisch nie ändern. So kommen Updates zuverlässig
// an, auch wenn die App bereits als Homescreen-Icon installiert ist.
const CACHE_NAME = 'muenzsammlung-v29';
const NETWORK_FIRST = ['./', './index.html', './manifest.json'];
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

function isNetworkFirstRequest(request){
  const url = new URL(request.url);
  const path = './' + url.pathname.split('/').pop();
  return request.mode === 'navigate' || NETWORK_FIRST.some(p => path === p || url.pathname.endsWith('index.html'));
}

const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener('fetch', (event) => {
  if(event.request.method !== 'GET') return;
  if(isNetworkFirstRequest(event.request)){
    // cache: 'no-store' umgeht den HTTP-Cache des Browsers, damit Updates
    // sofort ankommen. Abruf per URL, weil ein Request mit mode 'navigate'
    // nicht in allen Browsern mit zusätzlichen Optionen kopiert werden kann.
    const network = fetch(event.request.url, { cache: 'no-store', credentials: 'same-origin' })
      .then(async (response) => {
        if(response.ok){
          const copy = response.clone();
          const cache = await caches.open(CACHE_NAME);
          await cache.put(event.request, copy).catch(() => {});
        }
        return response;
      });
    const fromCache = () => caches.match(event.request).then((cached) => cached || caches.match('./index.html'));
    // Schwaches Netz: nach NETWORK_TIMEOUT_MS die gespeicherte Version nehmen.
    // Der Abruf läuft weiter und aktualisiert den Cache für den nächsten Start.
    const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS))
      .then(fromCache)
      .then((cached) => cached || network);
    event.waitUntil(network.catch(() => {}));
    event.respondWith(Promise.race([network, timeout]).catch(() => fromCache().then((cached) => cached || Response.error())));
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if(cached) return cached;
      return fetch(event.request).catch(() => caches.match('./index.html'));
    })
  );
});
