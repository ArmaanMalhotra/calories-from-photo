// Reads print in a photo of a nutrition label, entirely on this device. Runs in a Web Worker so the page stays smooth.
// The page asks for one look at a time and works out the numbers itself (src/lib/label-text.ts).
import { fetchPart, here } from './download.js';
import * as ort from './ort.wasm.min.mjs';
import { readText } from './text-reader.js';

ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
ort.env.logLevel = 'error';

/** Both models, kept between visits. */
async function getModels() {
  const cache = await caches.open('labels-1').catch(() => null); // private browsing can block it
  const list = here('model-text.json');
  let res = await fetch(list).catch(() => null);
  if (res?.ok) await cache?.put(list, res.clone()).catch(() => {});
  else res = await cache?.match(list);
  if (!res) throw new Error('download failed');
  const { models } = await res.json();
  const wanted = new Set([list, ...models.map((m) => here(m.file))]);
  for (const old of (await cache?.keys()) ?? []) if (!wanted.has(old.url)) await cache.delete(old);

  const total = models.reduce((n, m) => n + m.bytes, 0);
  let loaded = 0;
  const onBytes = (n) => {
    loaded += n;
    postMessage({ type: 'progress', loaded: Math.max(0, loaded), total });
  };
  return Promise.all(
    models.map(async (m) => {
      const hit = await cache?.match(here(m.file));
      const saved = hit && new Uint8Array(await hit.arrayBuffer());
      if (saved?.length === m.bytes) {
        loaded += m.bytes;
        return saved;
      }
      const bytes = await fetchPart(m, m.url, onBytes);
      await cache?.put(here(m.file), new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {});
      return bytes;
    })
  );
}

let ready = null;
function load() {
  ready ??= Promise.all([getModels(), fetch(here('letters.json')).then((r) => r.json())]).then(async ([[find, read], letters]) => {
    postMessage({ type: 'starting' });
    const start = async (bytes) => {
      const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], logSeverityLevel: 3 });
      return async (data, dims) => (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', data, dims) }))[session.outputNames[0]];
    };
    return { find: await start(find), read: await start(read), letters };
  });
  ready.catch(() => (ready = null)); // allow another try
  return ready;
}

let picture = null;
self.onmessage = async ({ data }) => {
  try {
    if (data.picture) picture = data.picture;
    const tools = await load();
    if (data.at) postMessage({ type: 'seen', id: data.id, seen: await readText(picture, { ...tools, ...data.at }) });
  } catch (e) {
    postMessage({ type: 'error', id: data.id, message: String(e?.message ?? e) });
  }
};
