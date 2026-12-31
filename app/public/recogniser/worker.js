// Recognises food in a photo, entirely on this device. Runs in a Web Worker so the page stays smooth.
// Files next to this one: the model and ONNX Runtime (see scripts/recogniser/), and foods.json (one vector per food).
import * as ort from './ort.wasm.min.mjs';
import { foodVectors, plateFoods, similarities } from './plate.js';

/** Kept between visits. The name changes with the model. */
const CACHE = 'recogniser-dc9431e8';

ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

const here = (file) => new URL(file, import.meta.url).href;
const digest = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((x) => x.toString(16).padStart(2, '0')).join('');

/** One part of the model: from this site, or from the model's original host if this site can't serve it. */
async function fetchPart(part, source, onBytes) {
  let problem;
  for (const from of ['site', 'site', 'source']) {
    let got = 0;
    try {
      const res =
        from === 'site' ? await fetch(here(part.file)) : await fetch(source, { headers: { Range: `bytes=${part.at}-${part.at + part.bytes - 1}` } });
      if (!res.ok || !res.body || (from === 'source' && res.status !== 206)) throw new Error(`download ${res.status}`);
      const bytes = new Uint8Array(part.bytes);
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (got + value.length > part.bytes) throw new Error('unexpected size');
        bytes.set(value, got);
        got += value.length;
        onBytes(value.length);
      }
      if (got !== part.bytes || (await digest(bytes)) !== part.sha256) throw new Error('the download was damaged');
      return bytes;
    } catch (e) {
      onBytes(-got);
      problem = e;
    }
  }
  throw problem;
}

/** Downloads the model once, reporting progress, and keeps each part for next time, so a dropped connection carries on where it stopped. */
async function getModel() {
  let cache = null;
  try {
    for (const name of await caches.keys()) if (name.startsWith('recogniser-') && name !== CACHE) await caches.delete(name);
    cache = await caches.open(CACHE);
  } catch {
    // Private browsing can block the cache; the model is then downloaded each visit.
  }
  // Earlier versions of this site kept the model in one piece.
  const whole = await cache?.match(here('model-dc9431e8.onnx'));
  if (whole) return new Uint8Array(await whole.arrayBuffer());

  const listed = (await cache?.match(here('model-parts.json')))?.clone() ?? (await fetch(here('model-parts.json')));
  if (!listed.ok) throw new Error(`download ${listed.status}`);
  const keepList = listed.clone();
  const { bytes: size, url, parts } = await listed.json();
  await cache?.put(here('model-parts.json'), keepList).catch(() => {});

  const model = new Uint8Array(size);
  let got = 0;
  let shown = -1;
  const onBytes = (n) => {
    got += n;
    if (Math.abs(got - shown) > 500000 || got === size) {
      shown = got;
      postMessage({ type: 'progress', loaded: Math.max(0, got), total: size });
    }
  };
  const missing = [];
  for (const part of parts) {
    const hit = await cache?.match(here(part.file));
    const saved = hit && new Uint8Array(await hit.arrayBuffer());
    if (saved?.length === part.bytes) {
      model.set(saved, part.at);
      got += part.bytes;
    } else missing.push(part);
  }
  if (missing.length) onBytes(0);
  const next = async () => {
    for (let part = missing.shift(); part; part = missing.shift()) {
      const bytes = await fetchPart(part, url, onBytes);
      model.set(bytes, part.at);
      await cache?.put(here(part.file), new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {}); // no room to keep it
    }
  };
  await Promise.all([next(), next(), next()]);
  return model;
}

async function getFoods() {
  const res = await fetch(new URL('foods.json', import.meta.url));
  if (!res.ok) throw new Error(`foods ${res.status}`);
  const f = await res.json();
  const vectors = Int8Array.from(atob(f.vectors), (c) => c.charCodeAt(0));
  return { labels: f.labels, vectors: foodVectors({ ...f, vectors }) };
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

/** The similarity of a 224×224 RGBA picture to every food. */
async function compare({ session, foods }, pixels) {
  const n = 224 * 224;
  const input = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) input[c * n + i] = pixels[i * 4 + c] / 127.5 - 1;
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, 224, 224]) });
  return similarities(foods.vectors, out.pooler_output.data);
}

/** The photo last recognised, so looking closer doesn't start again. */
let last = null;

/** Every label with its similarity, best first. */
async function recognise(id, pixels) {
  const loaded = await load();
  const whole = await compare(loaded, pixels);
  last = { id, whole };
  return loaded.foods.labels
    .map((label, i) => ({ label, score: whole[i] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 40);
}

/** Looks closer at parts of the photo last recognised. Gives up (null) as soon as a newer photo arrives. */
async function lookCloser(id, main, windows) {
  const loaded = await load();
  const parts = [];
  for (const pixels of windows) {
    await new Promise((r) => setTimeout(r)); // let a newer photo in
    if (last?.id !== id) return null;
    parts.push(await compare(loaded, pixels));
  }
  return last?.id === id ? plateFoods(loaded.foods.labels, loaded.foods.vectors, last.whole, parts, main) : null;
}

/** Messages are answered one at a time, except that a new photo or a "stop" interrupts looking closer. */
let turn = Promise.resolve();

async function answer(data) {
  try {
    if (data.type === 'load') {
      await load();
      postMessage({ type: 'ready' });
    } else {
      const started = performance.now();
      const results = data.type === 'closer' ? await lookCloser(data.of, data.main, data.windows) : await recognise(data.id, data.pixels);
      postMessage({ type: 'result', id: data.id, results, ms: Math.round(performance.now() - started) });
    }
  } catch (e) {
    postMessage({ type: 'error', id: data.id, message: String(e?.message ?? e) });
  }
}

self.onmessage = ({ data }) => {
  if (data.type === 'recognise' || (data.type === 'stop' && last?.id === data.of)) last = null;
  if (data.type !== 'stop') turn = turn.then(() => answer(data));
};
