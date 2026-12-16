const THRESHOLD = 0.480;
const DEBUG = new URLSearchParams(window.location.search).get('debug') === '1';
let model = null;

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

function formatLoadError(err) {
    if (!DEBUG) return 'Model load failed.';
    const name = err?.name ? `${err.name}: ` : '';
    const msg = err?.message || String(err);
    const cause = err?.cause ? ` (cause: ${err.cause?.message || err.cause})` : '';
    return `Model load failed — ${name}${msg}${cause}`;
}

async function init() {
    statusEl.textContent = DEBUG ? 'Loading model (debug: on)…' : 'Loading model…';

    try {
        model = await tf.loadGraphModel('./tfjs/model.json');
        statusEl.textContent = 'Model ready. Take a selfie.';
        if (preview.src) checkBtn.disabled = false;
    } catch (err) {
        console.error('Model load error:', err);
        statusEl.textContent = formatLoadError(err);
    }
}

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
        statusEl.textContent = DEBUG
            ? `Analysis failed — ${err?.name || 'Error'}: ${err?.message || err}`
            : `Analysis failed: ${err.message}`;
    } finally {
        checkBtn.disabled = false;
    }
});

init();