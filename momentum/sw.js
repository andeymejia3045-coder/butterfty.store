/**
 * Momentum service worker.
 *
 * Strategy
 *  - `precache-manifest.js` is generated at build time and lists the shell plus
 *    every emitted ES module. All of it is cached during install, so the app is
 *    fully offline-capable after a single online visit — it does not depend on
 *    the module requests happening to pass through this worker (on a first
 *    visit they do not, because the worker is not controlling the page yet).
 *  - Everything else is served cache-first with a silent background refresh.
 *  - Navigations fall back to the cached index.html, which is what makes the
 *    installed PWA open with no connection.
 *  - The cache name embeds a content hash of the build, so a new build
 *    automatically discards the previous cache.
 *
 * No user data ever passes through here: habits live in IndexedDB.
 */

importScripts('./precache-manifest.js');

const BUILD = self.__MOMENTUM_BUILD || 'dev';
const CACHE = `momentum-${BUILD}`;

const CORE = self.__MOMENTUM_PRECACHE || ['./', './index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // addAll fails as a unit; add individually so one missing optional file
      // can never break the whole installation.
      await Promise.all(
        CORE.map(async (url) => {
          try {
            await cache.add(new Request(url, { cache: 'reload' }));
          } catch (error) {
            console.warn('[sw] could not precache', url, error);
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name !== CACHE).map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  event.respondWith(handleAsset(request));
});

async function handleNavigation(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      void cache.put('./index.html', response.clone());
    }
    return response;
  } catch (error) {
    const cached = (await cache.match('./index.html')) ?? (await cache.match('./'));
    if (cached) return cached;
    throw error;
  }
}

async function handleAsset(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);

  if (cached) {
    // Refresh in the background; never block the response on the network.
    void fetch(request)
      .then((response) => {
        if (response && response.ok) return cache.put(request, response.clone());
        return undefined;
      })
      .catch(() => undefined);
    return cached;
  }

  try {
    const response = await fetch(request);
    if (response && response.ok) void cache.put(request, response.clone());
    return response;
  } catch (error) {
    // Nothing cached and no network: let the caller handle the failure.
    throw error;
  }
}
