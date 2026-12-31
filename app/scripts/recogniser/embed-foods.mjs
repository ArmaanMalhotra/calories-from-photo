// Turns the names in src/data/foods.json into the vectors the photo recogniser compares photos with
// (public/recogniser/foods.json). Run after changing scripts/foods/common-foods.txt:
//   npm i --no-save @huggingface/transformers && node scripts/recogniser/embed-foods.mjs
import fs from 'node:fs';
import { AutoTokenizer, env, SiglipTextModel } from '@huggingface/transformers';

if (process.env.MODELS_DIR) env.localModelPath = process.env.MODELS_DIR;
const REPO = 'onnx-community/siglip2-base-patch16-224-ONNX';
// Things people point cameras at that aren't food, so the app can say "no food found".
const NOT_FOOD = ['a person', 'a selfie', 'a pet dog', 'a cat', 'a room', 'a building', 'a street', 'a landscape', 'a car', 'a screenshot', 'a document with text', 'a computer', 'a plant', 'an empty plate', 'a table with nothing on it', 'a flower', 'clothes', 'a toy'];

// Averaging a few phrasings recognised more of the test photos than the bare name (docs/ACCURACY.md).
const PHRASINGS = ['a photo of {}.', 'a photo of {}, a type of food.', 'a plate of {}.', 'a close-up photo of {}.'];

const { common } = JSON.parse(fs.readFileSync('src/data/foods.json', 'utf8'));
const labels = common.filter((c) => c[3]).map(([name, others]) => ({ label: name, phrases: [name, ...others].flatMap((n) => PHRASINGS.map((p) => p.replace('{}', n.toLowerCase()))) }));
labels.push(...NOT_FOOD.map((p) => ({ label: `!${p}`, phrases: [`a photo of ${p}.`] })));

const tokenizer = await AutoTokenizer.from_pretrained(REPO);
const model = await SiglipTextModel.from_pretrained(REPO, { dtype: 'q8' });
let dims = 0;
const rows = [];
for (const { phrases } of labels) {
  const { pooler_output: o } = await model(tokenizer(phrases, { padding: 'max_length', truncation: true, max_length: 64 }));
  dims = o.dims[1];
  // Average the names for one food into a single direction.
  const mean = new Float64Array(dims);
  for (let i = 0; i < phrases.length; i++) {
    const v = o.data.slice(i * dims, (i + 1) * dims);
    const n = Math.hypot(...v);
    v.forEach((x, k) => (mean[k] += x / n));
  }
  const n = Math.hypot(...mean);
  rows.push(mean.map((x) => x / n));
}
// One byte per number, scaled per column: a few columns are far larger than the rest.
const scale = Array.from({ length: dims }, (_, k) => Math.max(...rows.map((r) => Math.abs(r[k]))) / 127);
const all = new Int8Array(rows.length * dims);
rows.forEach((r, i) => r.forEach((x, k) => (all[i * dims + k] = Math.round(x / scale[k]))));
fs.writeFileSync(
  'public/recogniser/foods.json',
  JSON.stringify({ model: `${REPO} text model`, dims, labels: labels.map((l) => l.label), scale: scale.map((s) => +s.toPrecision(5)), vectors: Buffer.from(all.buffer).toString('base64') })
);
console.log(`${rows.length} labels, ${dims} numbers each`);
