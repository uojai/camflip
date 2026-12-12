const CACHE = 'camflip-v1';
const SHELL = [
  './',
  './index.html',
  './app.js',
  './manifest.json',
  './tfjs/model.json',
  'https://jsdelivr.net',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      const manifest = await (await fetch('./tfjs/model.json')).json();
      const shards = (manifest.weightsManifest || [])
        .flatMap((g) => g.paths || [])
        .map((p) => `./tfjs/${p}`);
      if (shards.length) await cache.addAll(shards);
    })()
  );
  self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((hit) => hit || fetch(event.request))
  );
});

