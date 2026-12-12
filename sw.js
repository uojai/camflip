const CACHE = 'camflip-v6';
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
            .catch(() => caches.match(event.request))
    );
});
