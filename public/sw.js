/*
 * Service Worker – nur dafür da, dass die App auf dem Homebildschirm auch ohne
 * Netz startet. Die Spielstände gleicht die App selbst ab (src/lib/sync.ts);
 * /api geht hier nie durch einen Cache.
 *
 * Damit nichts hängen bleibt:
 * - index.html kommt immer zuerst aus dem Netz. Der Cache springt nur ein,
 *   wenn keins da ist oder es zu lange dauert. Ein Update kommt also wie
 *   bisher beim nächsten Öffnen an.
 * - Die Dateien unter /assets/ haben einen Hash im Namen und ändern sich nie.
 *   Was die aktuelle index.html nicht mehr nennt, wird weggeräumt.
 * - Notausschalter: siehe docs/offline.md.
 */

const CACHE = 'bsp-app-v1';
const STATIC = [
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];
// Länger warten wir im Funkloch nicht aufs Netz, bevor die App aus dem Cache startet.
const NETWORK_TIMEOUT_MS = 4000;

function assetsIn(html) {
  return [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
}

/**
 * Legt eine frisch geladene index.html samt ihrer Dateien ab. Die Seite kommt
 * erst in den Cache, wenn alles da ist, was sie braucht – sonst startete die
 * App offline mit einer Seite, deren Skript fehlt.
 */
async function storeShell(response) {
  const html = await response.clone().text();
  const assets = assetsIn(html);
  const cache = await caches.open(CACHE);
  const missing = [];
  for (const path of assets) {
    if (!(await cache.match(path))) missing.push(path);
  }
  await cache.addAll(missing);
  await cache.put('/', response);

  const keep = new Set(assets);
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/assets/') && !keep.has(path)) await cache.delete(request);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const response = await fetch('/', { cache: 'no-store' });
      if (!response.ok) throw new Error('Startseite nicht erreichbar.');
      await storeShell(response);
      const cache = await caches.open(CACHE);
      await cache.addAll(STATIC);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name !== CACHE) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

async function page(event) {
  const network = fetch(event.request, { cache: 'no-store' }).then((response) => {
    if (response.ok) event.waitUntil(storeShell(response.clone()).catch(() => undefined));
    return response;
  });

  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS, null));
  try {
    const first = await Promise.race([network, timeout]);
    if (first) return first;
  } catch {
    // Kein Netz – weiter mit dem Cache.
  }

  const cached = await caches.match('/');
  if (cached) return cached;
  // Noch nie geladen: dann eben auf das Netz warten, wie ohne Service Worker.
  return network;
}

async function asset(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

async function other(event) {
  const cached = await caches.match(event.request);
  const network = fetch(event.request).then(async (response) => {
    if (response.ok && cached) {
      const cache = await caches.open(CACHE);
      await cache.put(event.request, response.clone());
    }
    return response;
  });
  if (cached) {
    event.waitUntil(network.catch(() => undefined));
    return cached;
  }
  return network;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') event.respondWith(page(event));
  else if (url.pathname.startsWith('/assets/')) event.respondWith(asset(request));
  else event.respondWith(other(event));
});
