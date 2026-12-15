const CACHE = 'camflip-v9';
const TFJS_URL = [
    'https:/',
    'cdn.jsdelivr.net',
    'npm',
    '@tensorflow',
    'tfjs@4.22.0',
    'dist',
    'tf.min.js',
].join('/');

const SHELL = [
    './',
    './index.html',
    './app.js',
    './manifest.json',
    './icon-512.png',
    './tfjs/model.json',
    './tfjs/group1-shard1of5',
    './tfjs/group1-shard2of5',
    './tfjs/group1-shard3of5',
    './tfjs/group1-shard4of5',
    './tfjs/group1-shard5of5',
    TFJS_URL,
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE).then((cache) => cache.addAll(SHELL))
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
    if (event.request.method !== 'GET') return;

    event.respondWith(
        fetch(event.request)
            .then((res) => {
                if (res.ok) {
                    const copy = res.clone();
                    caches.open(CACHE).then((c) => c.put(event.request, copy));
                }
                return res;
            })
            .catch(async () => {
                const cached = await caches.match(event.request);
                if (cached) return cached;
                return new Response('', { status: 504, statusText: 'Offline' });
            })
    );
});
