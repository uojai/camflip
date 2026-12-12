const CACHE = 'camflip-v2';
const SHELL = [
    './',
    './index.html',
    './app.js',
    './manifest.json',
    './icon-192.png',
    './icon-512.png',
    './tfjs/model.json',
    'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(CACHE);
            await cache.addAll(SHELL);
            const cachedManifest = await cache.match('./tfjs/model.json');
            const manifest = await cachedManifest.json();
            const shards = (manifest.weightsManifest || [])
                .flatMap((g) => g.paths || [])
                .map((p) => `./tfjs/${p}`);
            if (shards.length) await cache.addAll(shards);
        })()
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const isShellFile =
        event.request.mode === 'navigate' ||
        event.request.url.endsWith('.js') ||
        event.request.url.endsWith('.html');

    if (isShellFile) {
        event.respondWith(
            fetch(event.request)
                .then((res) => {
                    const copy = res.clone();
                    caches.open(CACHE).then((c) => c.put(event.request, copy));
                    return res;
                })
                .catch(() => caches.match(event.request))
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then((hit) => hit || fetch(event.request))
    );
});
