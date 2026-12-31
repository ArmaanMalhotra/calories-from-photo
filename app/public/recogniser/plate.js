// Works out which foods are on a plate by comparing parts of the photo as well as the whole.
// Every number here was chosen on tuning photos only: see docs/ACCURACY.md.

/** Where to look closer: half-size windows in the corners and the middle, as fractions of the photo. */
export const WINDOWS = [[0, 0], [0.5, 0], [0.25, 0.25], [0, 0.5], [0.5, 0.5]];

const WHOLE_WEIGHT = 0.3; // how much the whole photo counts beside each part
const SHARPNESS = 120; // turns similarities into shares: higher favours the best match more
const SAME_FOOD = 0.92; // names closer than this are one food, e.g. roast and grilled chicken
const WORTH_SHOWING = 0.05;

/** One unit-length vector per food, from foods.json. */
export function foodVectors({ vectors, scale, dims, labels }) {
  return labels.map((_, i) => {
    const v = new Float32Array(dims);
    let sum = 0;
    for (let k = 0; k < dims; k++) {
      v[k] = vectors[i * dims + k] * scale[k];
      sum += v[k] * v[k];
    }
    const length = Math.sqrt(sum);
    return v.map((x) => x / length);
  });
}

const dot = (a, b) => {
  let sum = 0;
  for (let k = 0; k < a.length; k++) sum += a[k] * b[k];
  return sum;
};

/** How well a picture's vector matches each food, from -1 to 1. */
export function similarities(foods, picture) {
  const length = Math.hypot(...picture);
  return foods.map((f) => dot(f, picture) / length);
}

/**
 * Foods seen in the parts of a photo, best first, each named once. `whole` and each of `parts` are similarities per food.
 * `main`, if already certain, comes first. Returns up to `limit` of { label, score }, where score is the food's largest
 * share of any part.
 */
export function plateFoods(labels, foods, whole, parts, main = null, limit = 7) {
  const best = new Float64Array(labels.length);
  for (const part of parts) {
    const mixed = part.map((x, i) => x + WHOLE_WEIGHT * whole[i]);
    const top = Math.max(...mixed);
    const shares = mixed.map((x) => Math.exp((x - top) * SHARPNESS));
    const total = shares.reduce((a, b) => a + b, 0);
    shares.forEach((x, i) => (best[i] = Math.max(best[i], x / total)));
  }
  const order = labels.map((_, i) => i).filter((i) => !labels[i].startsWith('!') && best[i] > WORTH_SHOWING);
  order.sort((a, b) => best[b] - best[a]);
  const kept = main === null ? [] : [labels.indexOf(main)];
  for (const i of order) {
    if (kept.length === limit) break;
    if (!kept.some((j) => dot(foods[i], foods[j]) > SAME_FOOD)) kept.push(i);
  }
  return kept.map((i) => ({ label: labels[i], score: best[i] }));
}
