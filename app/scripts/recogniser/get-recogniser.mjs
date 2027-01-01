// Downloads the photo recogniser and the label reader and puts them in public/recogniser/ (they're too big for git).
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

// The nutrition label reader: PP-OCRv5 mobile (PaddlePaddle, Apache-2.0), official ONNX files. One model finds lines
// of print, the other reads them. Kept apart from the recogniser, so each is only downloaded by people who use it.
const TEXT = [
  {
    name: 'find',
    url: 'https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det_onnx/resolve/e6f4fa85f00e168c862bc462aebca69eef9b3d3d/inference.onnx',
    sha256: 'a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d',
  },
  {
    name: 'read',
    url: 'https://huggingface.co/PaddlePaddle/en_PP-OCRv5_mobile_rec_onnx/resolve/3fafbc3b5dcf93dd72add9f48368be8a3a2cd33b/inference.onnx',
    sha256: 'b5f833dfc5d0eb71da397b4efa06ebeee9b431b690a47d6af40d77d8eabc557f',
  },
];
const text = [];
for (const { name, url, sha256 } of TEXT) {
  const file = `model-text-${name}-${sha256.slice(0, 8)}.bin`;
  const saved = path.join(path.dirname(kept), file);
  let bytes = fs.existsSync(saved) ? fs.readFileSync(saved) : null;
  if (!bytes || hash(bytes) !== sha256) {
    console.log(`Downloading the label reader (${name})…`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Download failed: ${res.status}`);
    bytes = Buffer.from(await res.arrayBuffer());
    if (hash(bytes) !== sha256) throw new Error('The downloaded label reader doesn’t match its checksum.');
    fs.writeFileSync(saved, bytes);
  }
  fs.writeFileSync(path.join(out, file), bytes);
  text.push({ name, file, at: 0, bytes: bytes.length, sha256, url });
}
fs.writeFileSync(path.join(out, 'model-text.json'), JSON.stringify({ id: text.map((t) => t.sha256.slice(0, 4)).join(''), models: text }));

// ONNX Runtime Web (Microsoft, MIT), CPU build: runs in every modern browser.
const dist = path.join(app, 'node_modules/onnxruntime-web/dist');
for (const f of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  fs.copyFileSync(path.join(dist, f), path.join(out, f));
}
console.log(`Ready in ${path.relative(process.cwd(), out)}`);
