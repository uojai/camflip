const THRESHOLD = 0.480;
const MODEL_CACHE_NAME = 'camflip-model-v1';
const MODEL_URLS = [
    './tfjs/model.json',
    './tfjs/group1-shard1of5.bin',
    './tfjs/group1-shard2of5.bin',
    './tfjs/group1-shard3of5.bin',
    './tfjs/group1-shard4of5.bin',
    './tfjs/group1-shard5of5.bin',
];

let model = null;
let isLoadingModel = false;

const statusEl = document.getElementById('status');
const cameraInput = document.getElementById('cameraInput');
const checkBtn = document.getElementById('checkBtn');
const preview = document.getElementById('preview');
const resultEl = document.getElementById('result');

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
            console.error('SW registration failed:', err);
        });
    });
}

async function fetchAndCacheSequential(url, cache, maxRetries = 4) {
    const existing = await cache.match(url);
    if (existing && existing.ok) {
        return;
    }

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const res = await fetch(url, { cache: 'no-store' });
            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }
            // Read full body into a Blob so mid-stream connection aborts fail before caching
            const blob = await res.blob();
            if (blob.size === 0) {
                throw new Error('Empty response body');
            }
            const cleanResponse = new Response(blob, {
                status: res.status,
                statusText: res.statusText,
                headers: { 'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream' },
            });
            await cache.put(url, cleanResponse);
            return;
        } catch (err) {
            if (attempt === maxRetries) {
                throw new Error(`${url.split('/').pop()} failed after ${maxRetries + 1} tries (${err.message || err})`);
            }
            const backoffMs = 500 * Math.pow(1.6, attempt);
            statusEl.textContent = `Retrying ${url.split('/').pop()} (${attempt + 1}/${maxRetries})…`;
            await new Promise((r) => setTimeout(r, backoffMs));
        }
    }
}

async function ensureModelCachedSequentially() {
    if (!('caches' in window)) return;
    const cache = await caches.open(MODEL_CACHE_NAME);

    for (let i = 0; i < MODEL_URLS.length; i++) {
        const fileUrl = MODEL_URLS[i];
        const shortName = fileUrl.split('/').pop();
        statusEl.textContent = `Loading ${shortName} (${i + 1}/${MODEL_URLS.length})…`;
        await fetchAndCacheSequential(fileUrl, cache);
    }
}

async function loadModel() {
    if (isLoadingModel) return;
    isLoadingModel = true;
    model = null;
    checkBtn.disabled = true;
    window.dispatchEvent(new CustomEvent('camflip:model-reloading'));
    statusEl.textContent = 'Loading model…';

    try {
        await ensureModelCachedSequentially();
        statusEl.textContent = 'Initializing model…';
        model = await tf.loadGraphModel('./tfjs/model.json');
        statusEl.textContent = 'Model ready. Take a selfie.';
        if (preview.src) checkBtn.disabled = false;
    } catch (err) {
        const detail = err?.name && err?.message ? `${err.name}: ${err.message}` : (err?.message || String(err));
        statusEl.textContent = `Model load failed: ${detail}`;
        console.error('Model load error:', err);
    } finally {
        isLoadingModel = false;
    }
}

window.addEventListener('camflip:reload-model', () => {
    loadModel();
});

cameraInput.addEventListener('change', () => {
    const file = cameraInput.files?.[0];
    if (!file) return;
    if (preview.dataset.url) URL.revokeObjectURL(preview.dataset.url);

    const url = URL.createObjectURL(file);
    preview.dataset.url = url;
    preview.src = url;
    preview.style.display = 'block';
    resultEl.textContent = '';
    resultEl.className = '';
    checkBtn.disabled = !model;
});

checkBtn.addEventListener('click', async () => {
    if (!model || !preview.complete) return;
    checkBtn.disabled = true;
    statusEl.textContent = 'Analyzing…';

    try {
        const probTensor = tf.tidy(() => {
            const img = tf.browser.fromPixels(preview)
                .resizeBilinear([224, 224])
                .toFloat()
                .expandDims(0); // Raw 0-255; add .div(255) only if x_test was scaled 0-1
            const flipped = tf.image.flipLeftRight(img);
            return model.predict(img).add(model.predict(flipped)).div(2.0);
        });

        const [prob] = await probTensor.data();
        probTensor.dispose();

        const isSmiling = prob >= THRESHOLD;
        resultEl.textContent = isSmiling ? 'Smiling' : 'Not Smiling';
        resultEl.className = isSmiling ? 'smiling' : 'not-smiling';
        statusEl.textContent = `Score: ${prob.toFixed(3)} (threshold ${THRESHOLD.toFixed(3)})`;
    } catch (err) {
        statusEl.textContent = `Analysis failed: ${err.message}`;
    } finally {
        checkBtn.disabled = false;
    }
});

loadModel();