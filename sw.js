const VERSION = 'modern-party-v1.7.1';

const ASSETS = [
  './',
  './manifest.json',
  './assets/icon.svg',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/fonts/bricolage.woff2',
  './css/style.css',
  './css/animations.css',
  './js/config.js',
  './js/app.js',
  './js/deck.js',
  './js/sound.js',
  './js/players.js',
  './js/scores.js',
  './js/games/impostor.js',
  './js/games/bomb.js',
  './js/games/chooser.js',
  './js/games/reaction.js',
  './js/games/sync.js',
  './js/games/liar.js',
  './js/games/truthOrDare.js',
  './js/games/taboom.js',
  './js/games/charades.js',
  './js/games/cardsHub.js',
  './data/content.js',
];

const clean = (response) =>
  response.redirected
    ? response.blob().then((body) => new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers }))
    : response;

async function precache() {
  const cache = await caches.open(VERSION);
  await Promise.all(
    ASSETS.map(async (url) => {
      const response = await fetch(url, { cache: 'reload' });
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      await cache.put(url, await clean(response));
    }),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches
        .match('./')
        .then((cached) => (cached ? clean(cached) : fetch(request)))
        .catch(() => fetch(request)),
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
