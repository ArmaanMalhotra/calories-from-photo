// Downloads the photo recogniser and puts it in public/recogniser/ (it's too big for git).
//   npm run recogniser        (run once after npm install; the deploy workflow runs it too)
// Model: SigLIP 2 base (Google, Apache-2.0), image half only, 4-bit ONNX from onnx-community, pinned and checksummed.
// The website serves it in parts, so a dropped connection only costs one part. Each part has its own checksum,
// and can also be fetched from the original host if this site can't serve it (see public/recogniser/worker.js).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const REPO = 'onnx-community/siglip2-base-patch16-224-ONNX';
const REVISION = 'dedd1e35000301332db9d8d769b3c0f9d5af72ad';
const FILE = 'onnx/vision_model_bnb4.onnx';
const SHA256 = 'dc9431e87f6c10055f1c15f2cf8b58498c43eef16632f95331a01b99877098fa';
const PART = 8 * 1024 * 1024;

const url = `https://huggingface.co/${REPO}/resolve/${REVISION}/${FILE}`;
const id = SHA256.slice(0, 8);
const app = path.resolve(import.meta.dirname, '../..');
const kept = path.join(app, '.recogniser', `model-${id}.onnx`);
const out = path.join(app, 'public/recogniser');
const hash = (buf) => createHash('sha256').update(buf).digest('hex');
fs.mkdirSync(path.dirname(kept), { recursive: true });
fs.mkdirSync(out, { recursive: true });

let model = fs.existsSync(kept) ? fs.readFileSync(kept) : null;
if (model && hash(model) === SHA256) {
  console.log('Recogniser model already downloaded.');
} else {
  console.log('Downloading the recogniser model (58 MB)…');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  model = Buffer.from(await res.arrayBuffer());
  if (hash(model) !== SHA256) throw new Error('The downloaded model doesn’t match its checksum.');
  fs.writeFileSync(kept, model);
}

for (const f of fs.readdirSync(out)) if (/^model-/.test(f)) fs.rmSync(path.join(out, f));
const parts = [];
for (let at = 0; at < model.length; at += PART) {
  const bytes = model.subarray(at, at + PART);
  const file = `model-${id}-${parts.length}.bin`;
  fs.writeFileSync(path.join(out, file), bytes);
  parts.push({ file, at, bytes: bytes.length, sha256: hash(bytes) });
}
fs.writeFileSync(path.join(out, 'model-parts.json'), JSON.stringify({ id, bytes: model.length, url, parts }));

// ONNX Runtime Web (Microsoft, MIT), CPU build: runs in every modern browser.
const dist = path.join(app, 'node_modules/onnxruntime-web/dist');
for (const f of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  fs.copyFileSync(path.join(dist, f), path.join(out, f));
}
console.log(`Ready in ${path.relative(process.cwd(), out)}`);
