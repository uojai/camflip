const CACHE = 'camflip-v17';
const MODEL_CACHE = 'camflip-model-v1';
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
    './icon-192.png',
    './icon-512.png',
    TFJS_URL,
];

const MODEL_FILES = [
    './tfjs/model.json',
    './tfjs/group1-shard1of5.bin',
    './tfjs/group1-shard2of5.bin',
    './tfjs/group1-shard3of5.bin',
    './tfjs/group1-shard4of5.bin',
    './tfjs/group1-shard5of5.bin',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE).then(async (cache) => {
            await Promise.all(
                SHELL.map(async (url) => {
                    try {
                        await cache.add(url);
                    } catch (err) {
                        console.warn('[SW] precache failed:', url, err);
                    }
                })
            );
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter((k) => k !== CACHE && k !== MODEL_CACHE)
                    .map((k) => caches.delete(k))
            )
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);

    // Model files: serve from MODEL_CACHE if already downloaded sequentially; otherwise let browser fetch
    if (url.pathname.includes('/tfjs/')) {
        event.respondWith(
            caches.open(MODEL_CACHE).then(async (cache) => {
                const cached = await cache.match(event.request);
                if (cached) return cached;
                return fetch(event.request);
            })
        );
        return;
    }

    // TF.js CDN: bypass SW, let browser handle natively
    if (url.hostname === 'cdn.jsdelivr.net') {
        return;
    }

    // App shell: network-first with cache fallback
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