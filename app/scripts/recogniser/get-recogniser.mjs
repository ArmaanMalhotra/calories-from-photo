// Downloads the photo recogniser into public/recogniser/ (it's too big for git).
//   npm run recogniser        (run once after npm install; the deploy workflow runs it too)
// Model: SigLIP 2 base (Google, Apache-2.0), image half only, 4-bit ONNX from onnx-community, pinned and checksummed.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const REPO = 'onnx-community/siglip2-base-patch16-224-ONNX';
const REVISION = 'dedd1e35000301332db9d8d769b3c0f9d5af72ad';
const FILE = 'onnx/vision_model_bnb4.onnx';
const SHA256 = 'dc9431e87f6c10055f1c15f2cf8b58498c43eef16632f95331a01b99877098fa';

const out = path.resolve(import.meta.dirname, '../../public/recogniser');
const model = path.join(out, `model-${SHA256.slice(0, 8)}.onnx`);
const hash = (buf) => createHash('sha256').update(buf).digest('hex');
fs.mkdirSync(out, { recursive: true });

if (fs.existsSync(model) && hash(fs.readFileSync(model)) === SHA256) {
  console.log('Recogniser model already downloaded.');
} else {
  console.log('Downloading the recogniser model (58 MB)…');
  const res = await fetch(`https://huggingface.co/${REPO}/resolve/${REVISION}/${FILE}`);
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (hash(buf) !== SHA256) throw new Error('The downloaded model doesn’t match its checksum.');
  fs.writeFileSync(model, buf);
}

// ONNX Runtime Web (Microsoft, MIT), CPU build: runs in every modern browser.
const dist = path.resolve(import.meta.dirname, '../../node_modules/onnxruntime-web/dist');
for (const f of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  fs.copyFileSync(path.join(dist, f), path.join(out, f));
}
console.log(`Ready in ${path.relative(process.cwd(), out)}`);
