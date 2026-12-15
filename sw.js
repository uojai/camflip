const CACHE = 'camflip-v12';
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
    './tfjs/group1-shard1of5.bin',
    './tfjs/group1-shard2of5.bin',
    './tfjs/group1-shard3of5.bin',
    './tfjs/group1-shard4of5.bin',
    './tfjs/group1-shard5of5.bin',
    TFJS_URL,
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE).then(async (cache) => {
            // Precache each entry individually so one failure
            // doesn't abort the whole install.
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
            Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);

    // Model files: completely bypass SW, let browser handle natively
    if (url.pathname.includes('/tfjs/')) {
        return; // Do NOT call event.respondWith()
    }

    // TF.js CDN: same
    if (url.hostname === 'cdn.jsdelivr.net') {
        return;
    }

    // Other requests: original logic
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

self.addEventListenerOLD('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);

    // Let the model files and TF.js CDN go straight to the network.
    // They are static and versioned; SW caching them only adds
    // failure modes (and was the cause of the "Failed to fetch").
    if (url.pathname.includes('/tfjs/')) return;
    if (url.hostname === 'cdn.jsdelivr.net') return;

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