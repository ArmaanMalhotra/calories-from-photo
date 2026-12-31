// Recognises food in a photo, entirely on this device. Runs in a Web Worker so the page stays smooth.
// Files next to this one: the model and ONNX Runtime (see scripts/recogniser/), and foods.json (one vector per food).
import * as ort from './ort.wasm.min.mjs';

const MODEL = 'model-dc9431e8.onnx';
const MODEL_BYTES = 57554105;
const CACHE = 'recogniser-dc9431e8';

ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

/** Downloads the model once, reporting progress, and keeps it for next time. */
async function getModel() {
  const url = new URL(MODEL, import.meta.url).href;
  let cache = null;
  try {
    for (const name of await caches.keys()) if (name.startsWith('recogniser-') && name !== CACHE) await caches.delete(name);
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) {
      const saved = new Uint8Array(await hit.arrayBuffer());
      if (saved.length === MODEL_BYTES) return saved;
      await cache.delete(url);
    }
  } catch {
    // Private browsing can block the cache; the model is then downloaded each visit.
  }
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
  const bytes = new Uint8Array(MODEL_BYTES);
  const reader = res.body.getReader();
  let got = 0;
  let shown = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (got + value.length > MODEL_BYTES) throw new Error('unexpected model size');
    bytes.set(value, got);
    got += value.length;
    if (got - shown > 500000 || got === MODEL_BYTES) {
      shown = got;
      postMessage({ type: 'progress', loaded: got, total: MODEL_BYTES });
    }
  }
  if (got !== MODEL_BYTES) throw new Error('download incomplete');
  try {
    await cache?.put(url, new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } }));
  } catch {
    // No room to keep it.
  }
  return bytes;
}

async function getFoods() {
  const res = await fetch(new URL('foods.json', import.meta.url));
  if (!res.ok) throw new Error(`foods ${res.status}`);
  const f = await res.json();
  const vectors = Int8Array.from(atob(f.vectors), (c) => c.charCodeAt(0));
  return { ...f, vectors };
}

let ready = null;
function load() {
  ready ??= Promise.all([getModel(), getFoods()]).then(async ([bytes, foods]) => {
    postMessage({ type: 'starting' });
    return { session: await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] }), foods };
  });
  ready.catch(() => (ready = null)); // allow another try
  return ready;
}

/** pixels: 224×224 RGBA. Returns every label with its similarity, best first. */
async function recognise(pixels) {
  const { session, foods } = await load();
  const n = 224 * 224;
  const input = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) input[c * n + i] = pixels[i * 4 + c] / 127.5 - 1;
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, 224, 224]) });
  const v = out.pooler_output.data;
  const norm = Math.hypot(...v);
  const d = foods.dims;
  return foods.labels
    .map((label, i) => {
      let dot = 0;
      let len = 0;
      for (let k = 0; k < d; k++) {
        const x = foods.vectors[i * d + k] * foods.scale[k];
        dot += x * v[k];
        len += x * x;
      }
      return { label, score: dot / (norm * Math.sqrt(len)) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 40);
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      await load();
      postMessage({ type: 'ready' });
    } else if (data.type === 'recognise') {
      const started = performance.now();
      const results = await recognise(data.pixels);
      postMessage({ type: 'result', id: data.id, results, ms: Math.round(performance.now() - started) });
    }
  } catch (e) {
    postMessage({ type: 'error', id: data.id, message: String(e?.message ?? e) });
  }
};
