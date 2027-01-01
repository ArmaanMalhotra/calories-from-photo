// Finds and reads lines of print in a photo with PaddleOCR's small models. No page or network code here,
// so the same file runs in the browser's worker and in the measuring scripts.
// A picture is { data: RGBA bytes, width, height }. A line is { text, sure, x, y, width, height, angle }:
// its centre, size and tilt (radians) in the picture's pixels.

const LONGEST = 960; // the line finder was trained at this size
const INK = 0.3; // a pixel is text above this
const LINE = 0.6; // a line is kept above this on average
const GROW = 1.5; // the finder marks the core of each line; its box is grown back
const TALL = 48; // the reader's line height
const WIDEST = 1600;

/** The colour at a point between pixels, mixed from its four neighbours. */
function sample({ data, width, height }, x, y, out) {
  const cx = Math.min(width - 1.001, Math.max(0, x));
  const cy = Math.min(height - 1.001, Math.max(0, y));
  const x0 = cx | 0;
  const y0 = cy | 0;
  const fx = cx - x0;
  const fy = cy - y0;
  const i = (y0 * width + x0) * 4;
  const j = i + width * 4;
  for (let c = 0; c < 3; c++) out[c] = (data[i + c] * (1 - fx) + data[i + 4 + c] * fx) * (1 - fy) + (data[j + c] * (1 - fx) + data[j + 4 + c] * fx) * fy;
}

/** How far a curved line strays from its box's middle, at a place from 0 (left) to 1. */
function bend(curve, at) {
  const i = Math.min(curve.length - 1.001, Math.max(0, at * curve.length - 0.5));
  const n = i | 0;
  return curve[n] + (curve[n + 1] - curve[n]) * (i - n);
}

/** The picture seen through a tilted window, as the models expect it: blue first, one plane per colour. */
function view(picture, { x, y, width, height, angle, curve }, w, h, mean, std) {
  const out = new Float32Array(3 * w * h);
  const ux = (Math.cos(angle) * width) / w;
  const uy = (Math.sin(angle) * width) / w;
  const vx = (-Math.sin(angle) * height) / h;
  const vy = (Math.cos(angle) * height) / h;
  // Average several points per pixel when shrinking, or small print breaks up.
  const fine = Math.min(4, Math.max(1, Math.round(Math.max(width / w, height / h))));
  const rgb = [0, 0, 0];
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const sum = [0, 0, 0];
      for (let a = 0; a < fine; a++) {
        for (let b = 0; b < fine; b++) {
          const p = c + (b + 0.5) / fine - w / 2;
          const q = r + (a + 0.5) / fine - h / 2 + (curve ? (bend(curve, (c + 0.5) / w) * h) / height : 0);
          sample(picture, x + p * ux + q * vx - 0.5, y + p * uy + q * vy - 0.5, rgb);
          for (let k = 0; k < 3; k++) sum[k] += rgb[k];
        }
      }
      for (let k = 0; k < 3; k++) out[k * w * h + r * w + c] = (sum[2 - k] / (fine * fine) / 255 - mean[k]) / std[k];
    }
  }
  return out;
}

/** The smallest tilted box around points, by trying each side of their outline. */
function tightBox(points) {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const hull = [];
    for (const p of list) {
      while (hull.length > 1 && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
      hull.push(p);
    }
    hull.pop();
    return hull;
  };
  const hull = [...half(points), ...half([...points].reverse())];
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const [ax, ay] = hull[i];
    const [bx, by] = hull[(i + 1) % hull.length];
    const angle = Math.atan2(by - ay, bx - ax);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let [l, r, t, b] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [px, py] of hull) {
      const u = px * cos + py * sin;
      const v = -px * sin + py * cos;
      l = Math.min(l, u);
      r = Math.max(r, u);
      t = Math.min(t, v);
      b = Math.max(b, v);
    }
    const area = (r - l) * (b - t);
    if (!best || area < best.area) best = { area, angle, width: r - l, height: b - t, x: ((l + r) / 2) * cos - ((t + b) / 2) * sin, y: ((l + r) / 2) * sin + ((t + b) / 2) * cos };
  }
  return best;
}

/** Keeps the tilt within a quarter turn of level, so the long side reads left to right. */
function level(box) {
  let { angle, width, height } = box;
  while (angle > Math.PI / 4) {
    angle -= Math.PI / 2;
    [width, height] = [height, width];
  }
  while (angle <= -Math.PI / 4) {
    angle += Math.PI / 2;
    [width, height] = [height, width];
  }
  return { ...box, angle, width, height };
}

/** Print on a jar or a bag curves: if this line does, follow it instead of boxing in its neighbours. */
function follow(box, pixels, w) {
  if (box.width < 5 * box.height) return box;
  const parts = Math.min(12, Math.round(box.width / box.height));
  const cos = Math.cos(box.angle);
  const sin = Math.sin(box.angle);
  const high = new Array(parts).fill(Infinity);
  const low = new Array(parts).fill(-Infinity);
  for (const i of pixels) {
    const dx = (i % w) + 0.5 - box.x;
    const dy = ((i / w) | 0) + 0.5 - box.y;
    const n = Math.min(parts - 1, Math.max(0, Math.floor(((dx * cos + dy * sin) / box.width + 0.5) * parts)));
    const v = -dx * sin + dy * cos;
    high[n] = Math.min(high[n], v);
    low[n] = Math.max(low[n], v);
  }
  if (high.some((v) => v === Infinity)) return box;
  const thick = high.map((v, n) => low[n] - v + 1).sort((a, b) => a - b)[parts >> 1];
  if (thick > 0.8 * box.height) return box;
  return { ...box, height: thick, curve: high.map((v, n) => (v + low[n]) / 2) };
}

/** The finder marks the core of a line; this is the whole of it. */
function grown(box) {
  const grow = (box.width * box.height * GROW) / (2 * (box.width + box.height));
  return { ...box, width: box.width + 2 * grow, height: box.height + 2 * grow };
}

/** Boxes around the lines of text in the finder's map (one probability per pixel). */
export function boxesFrom(map, w, h) {
  const seen = new Uint8Array(w * h);
  const boxes = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || map[start] <= INK) continue;
    const queue = [start];
    seen[start] = 1;
    const edge = [];
    let total = 0;
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n];
      const x = i % w;
      const y = (i / w) | 0;
      total += map[i];
      let inside = 0;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (map[j] <= INK) continue;
        inside++;
        if (!seen[j]) {
          seen[j] = 1;
          queue.push(j);
        }
      }
      if (inside < 4) edge.push([x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]);
    }
    if (queue.length < 12 || total / queue.length < LINE) continue;
    const box = tightBox(edge);
    if (!box || Math.min(box.width, box.height) < 2) continue;
    boxes.push(grown(follow(level(box), queue, w)));
  }
  return boxes;
}

/** The reader's answer as text: the likeliest letter at each step, repeats and blanks dropped. */
export function lettersFrom(scores, steps, letters) {
  const size = scores.length / steps;
  let text = '';
  let sure = 0;
  let count = 0;
  let before = 0;
  for (let s = 0; s < steps; s++) {
    let best = 0;
    for (let k = 1; k < size; k++) if (scores[s * size + k] > scores[s * size + best]) best = k;
    if (best && best !== before) {
      text += letters[best - 1] ?? ' ';
      sure += scores[s * size + best];
      count++;
    }
    before = best;
  }
  return { text: text.trim(), sure: count ? sure / count : 0 };
}

/** The same picture turned a quarter clockwise. */
function turned({ data, width, height }) {
  const from = new Uint32Array(data.buffer, data.byteOffset, width * height);
  const to = new Uint32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) to[x * height + (height - 1 - y)] = from[y * width + x];
  return { data: new Uint8ClampedArray(to.buffer), width: height, height: width };
}

/**
 * Reads every line of print. `find` and `read` run the two models: (Float32Array, [1, 3, h, w]) → { data, dims }.
 * `keepGoing` is asked between lines, so a newer photo can interrupt. To look closer, pass a `window` (a tilted
 * box in the picture after `turns` quarter turns); lines are then measured from the window's own corner.
 * `stretch` widens the letters, which helps with narrow typefaces.
 */
export async function readText(picture, { find, read, letters, window, turns, side = LONGEST, stretch = 1, keepGoing = async () => true }) {
  const whole = (p) => ({ x: p.width / 2, y: p.height / 2, width: p.width, height: p.height, angle: 0 });
  const look = async (p, from) => {
    const scale = Math.min(3, side / Math.max(from.width, from.height));
    const w = Math.max(32, Math.round((from.width * scale) / 32) * 32);
    const h = Math.max(32, Math.round((from.height * scale) / 32) * 32);
    const out = await find(view(p, from, w, h, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]), [1, 3, h, w]);
    const sx = from.width / w;
    const sy = from.height / h;
    return boxesFrom(out.data, w, h).map((b) => ({ ...b, x: b.x * sx, y: b.y * sy, width: b.width * sx, height: b.height * sy, curve: b.curve?.map((v) => v * sy) }));
  };
  const line = async (p, from, box) => {
    const w = Math.min(WIDEST, Math.max(TALL, Math.ceil((TALL * stretch * box.width) / box.height)));
    // The box again, in the whole picture.
    const cos = Math.cos(from.angle);
    const sin = Math.sin(from.angle);
    const dx = box.x - from.width / 2;
    const dy = box.y - from.height / 2;
    const there = { ...box, x: from.x + dx * cos - dy * sin, y: from.y + dx * sin + dy * cos, angle: box.angle + from.angle };
    const out = await read(view(p, there, w, TALL, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]), [1, 3, TALL, w]);
    return { ...box, ...lettersFrom(out.data, out.dims[1], letters) };
  };

  let p = picture;
  for (let t = 0; t < (turns ?? 0); t++) p = turned(p);
  const from = window ?? whole(p);
  let best = { p, from, boxes: await look(p, from), turns: turns ?? 0 };
  // A panel photographed sideways: turn it, whichever way reads better.
  const long = best.boxes.filter((b) => Math.max(b.width, b.height) > 3 * Math.min(b.width, b.height));
  if (turns == null && long.length > 3 && long.filter((b) => b.height > b.width).length > long.length / 2) {
    let most = -1;
    const once = turned(p);
    for (const [q, n] of [[once, 1], [turned(turned(once)), 3]]) {
      const boxes = await look(q, whole(q));
      let sure = 0;
      for (const b of [...boxes].sort((a, b) => b.width / b.height - a.width / a.height).slice(0, 5)) sure += (await line(q, whole(q), b)).sure;
      if (sure > most) {
        most = sure;
        best = { p: q, from: whole(q), boxes, turns: n };
      }
    }
  }
  const lines = [];
  for (const box of best.boxes) {
    if (!(await keepGoing())) return null;
    const l = await line(best.p, best.from, box);
    if (l.text && l.sure > 0.5) lines.push(l);
  }
  return { lines, turns: best.turns, width: best.p.width, height: best.p.height };
}
