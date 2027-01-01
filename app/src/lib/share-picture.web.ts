/**
 * Draws a day or a week as a picture, on this device: nothing is uploaded. Photos are drawn afresh,
 * so the picture carries none of their hidden details, such as where they were taken.
 */
import Constants from 'expo-constants';

import { giveFile, sharesFiles } from './give-file';
import type { ShareContent } from './share-picture-types';

export const canSharePicture: boolean = true;
export const sharesDirectly = sharesFiles;

const W = 1080;
const MIN_H = 1080;
const EDGE = 64;
const GAP = 28;
const PAD = 44;
const INNER = W - 2 * EDGE;
const IN_CARD = INNER - 2 * PAD;
/** The app's light colours: a picture looks the same whoever opens it. */
const C = { page: '#F6F6F3', card: '#FFFFFF', text: '#161713', soft: '#5E615A', line: '#DEDED8', bar: '#15803D', protein: '#E5484D', carbs: '#E39B17', fat: '#3E63DD' };
const font = (size: number, weight = 500) => `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
const base = () => (Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '';

type Ctx = CanvasRenderingContext2D;

function box(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + q, y);
  c.arcTo(x + w, y, x + w, y + h, q);
  c.arcTo(x + w, y + h, x, y + h, q);
  c.arcTo(x, y + h, x, y, q);
  c.arcTo(x, y, x + w, y, q);
  c.closePath();
}

function card(c: Ctx, y: number, h: number) {
  box(c, EDGE, y, INNER, h, 40);
  c.fillStyle = C.card;
  c.fill();
}

/** Writes one line, shortened with an ellipsis if it is too long. */
function write(c: Ctx, text: string, x: number, y: number, f: string, colour: string, max = INNER, align: CanvasTextAlign = 'left') {
  c.font = f;
  c.fillStyle = colour;
  c.textAlign = align;
  let t = text;
  if (c.measureText(t).width > max) {
    let letters = Array.from(text);
    while (letters.length > 1 && c.measureText(`${letters.join('')}…`).width > max) letters = letters.slice(0, -1);
    t = `${letters.join('').trimEnd()}…`;
  }
  c.fillText(t, x, y);
  return c.measureText(t).width;
}

/** Where each photo goes, as [x, y, width, height]; returns the height used too. */
function tiles(n: number): { at: [number, number, number, number][]; h: number } {
  const half = (INNER - GAP) / 2;
  const third = (INNER - 2 * GAP) / 3;
  if (n === 1) return { at: [[0, 0, INNER, 620]], h: 620 };
  if (n === 2) return { at: [0, 1].map((i) => [i * (half + GAP), 0, half, half]), h: half };
  if (n === 4) return { at: [0, 1, 2, 3].map((i) => [(i % 2) * (half + GAP), Math.floor(i / 2) * (360 + GAP), half, 360]), h: 720 + GAP };
  // Five: two wide ones over three squares.
  if (n === 5) {
    return {
      at: [0, 1, 2, 3, 4].map((i) => (i < 2 ? [i * (half + GAP), 0, half, 360] : [(i - 2) * (third + GAP), 360 + GAP, third, third])),
      h: 360 + GAP + third,
    };
  }
  const rows = Math.ceil(n / 3);
  return { at: Array.from({ length: n }, (_, i) => [(i % 3) * (third + GAP), Math.floor(i / 3) * (third + GAP), third, third]), h: rows * third + (rows - 1) * GAP };
}

function photo(c: Ctx, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  c.save();
  box(c, x, y, w, h, 36);
  c.clip();
  c.fillStyle = C.card;
  c.fill();
  c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  c.restore();
}

function macros(c: Ctx, k: NonNullable<ShareContent['calories']>, y: number) {
  const w = IN_CARD / 3;
  (['protein', 'carbs', 'fat'] as const).forEach((m, i) => {
    const x = EDGE + PAD + i * w;
    c.beginPath();
    c.arc(x + 10, y - 11, 10, 0, 2 * Math.PI);
    c.fillStyle = C[m];
    c.fill();
    write(c, { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' }[m], x + 32, y, font(30), C.soft, w - 40);
    write(c, k.macros ? `${Math.round(k.macros[m])} g` : 'Not known', x, y + 50, font(k.macros ? 42 : 34, 700), C.text, w - 20);
  });
}

function bars(c: Ctx, s: ShareContent, y: number, h: number) {
  const days = s.days ?? [];
  const slot = IN_CARD / days.length;
  const base = y + h - 50;
  const max = Math.max((s.target ?? 0) * 1.1, ...days.map((d) => d.kcal), 1);
  const top = (v: number) => base - (v / max) * (base - y - 44);
  days.forEach((d, i) => {
    const mid = EDGE + PAD + slot * (i + 0.5);
    write(c, d.letter, mid, base + 42, font(28), C.soft, slot, 'center');
    if (!d.kcal) return;
    const t = top(d.kcal);
    c.beginPath();
    const [l, r, q] = [mid - 32, mid + 32, Math.min(10, base - t)];
    c.moveTo(l, base);
    c.lineTo(l, t + q);
    c.arcTo(l, t, l + q, t, q);
    c.lineTo(r - q, t);
    c.arcTo(r, t, r, t + q, q);
    c.lineTo(r, base);
    c.closePath();
    c.fillStyle = C.bar;
    c.fill();
  });
  c.strokeStyle = C.line;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(EDGE + PAD, base);
  c.lineTo(W - EDGE - PAD, base);
  c.stroke();
  if (s.target) {
    c.strokeStyle = C.text;
    c.setLineDash([12, 10]);
    c.beginPath();
    c.moveTo(EDGE + PAD, top(s.target));
    c.lineTo(W - EDGE - PAD, top(s.target));
    c.stroke();
    c.setLineDash([]);
  }
  // Values last, each on a patch of card colour so the target line never runs through a number.
  days.forEach((d, i) => {
    if (!d.kcal) return;
    const mid = EDGE + PAD + slot * (i + 0.5);
    const label = Math.round(d.kcal).toLocaleString();
    c.font = font(26, 600);
    const w = c.measureText(label).width + 12;
    c.fillStyle = C.card;
    c.fillRect(mid - w / 2, top(d.kcal) - 42, w, 34);
    write(c, label, mid, top(d.kcal) - 16, font(26, 600), C.text, slot, 'center');
  });
}

function ticks(c: Ctx, days: NonNullable<ShareContent['days']>, y: number) {
  const slot = IN_CARD / days.length;
  days.forEach((d, i) => {
    const mid = EDGE + PAD + slot * (i + 0.5);
    c.beginPath();
    c.arc(mid, y + 44, 42, 0, 2 * Math.PI);
    c.lineWidth = 4;
    if (d.logged) {
      c.fillStyle = C.bar;
      c.fill();
      c.beginPath();
      c.moveTo(mid - 17, y + 46);
      c.lineTo(mid - 4, y + 59);
      c.lineTo(mid + 19, y + 31);
      c.strokeStyle = '#fff';
      c.lineWidth = 8;
      c.lineCap = c.lineJoin = 'round';
      c.stroke();
      c.lineCap = 'butt';
    } else {
      c.strokeStyle = C.line;
      c.stroke();
    }
    write(c, d.letter, mid, y + 132, font(28), C.soft, slot, 'center');
  });
}

/** Lays everything out from the top down and returns the height it took. Run once to measure, once for real. */
function draw(c: Ctx, s: ShareContent, photos: HTMLImageElement[], logo: HTMLImageElement | null, height: number): number {
  c.fillStyle = C.page;
  c.fillRect(0, 0, W, height);
  c.textBaseline = 'alphabetic';
  let y = 128;
  write(c, s.title, EDGE, y, font(76, 800), C.text);
  write(c, s.dates, EDGE, y + 56, font(36), C.soft);
  y += 56 + 44;

  if (photos.length) {
    const t = tiles(photos.length);
    photos.forEach((p, i) => photo(c, p, EDGE + t.at[i][0], y + t.at[i][1], t.at[i][2], t.at[i][3]));
    y += t.h + GAP;
  }

  if (s.calories) {
    const chart = s.days ? 340 : 0;
    const note = s.calories.note ? 44 : 0;
    const h = 150 + note + chart + 140;
    card(c, y, h);
    const big = write(c, Math.round(s.calories.kcal).toLocaleString(), EDGE + PAD, y + 104, font(84, 800), C.text);
    write(c, s.calories.caption, EDGE + PAD + big + 18, y + 104, font(34), C.soft, IN_CARD - big - 18);
    if (note) write(c, s.calories.note, EDGE + PAD, y + 156, font(28), C.soft, IN_CARD);
    if (chart) bars(c, s, y + 140 + note, chart);
    macros(c, s.calories, y + 150 + note + chart + 46);
    y += h + GAP;
  } else if (s.days) {
    card(c, y, 290);
    write(c, s.headline, EDGE + PAD, y + 80, font(44, 700), C.text, IN_CARD);
    ticks(c, s.days, y + 120);
    y += 290 + GAP;
  }

  if (s.list) {
    const head = s.list.title ? 76 : 16;
    const h = head + s.list.rows.length * 66 + 30;
    card(c, y, h);
    if (s.list.title) write(c, s.list.title, EDGE + PAD, y + 66, font(30), C.soft, IN_CARD);
    s.list.rows.forEach((r, i) => {
      const at = y + head + 52 + i * 66;
      const w = r.value ? write(c, r.value, W - EDGE - PAD, at, font(34), C.soft, 300, 'right') : 0;
      write(c, r.name, EDGE + PAD, at, font(36, 600), C.text, IN_CARD - w - 24);
    });
    y += h + GAP;
  }

  // The app's name sits at the bottom, however tall the picture is.
  const foot = Math.max(y + 24, height - 116);
  if (logo) c.drawImage(logo, EDGE, foot, 60, 60);
  write(c, 'Calories from Photo', EDGE + (logo ? 80 : 0), foot + 27, font(28, 700), C.text);
  write(c, `${location.host}${base()}`, EDGE + (logo ? 80 : 0), foot + 59, font(24), C.soft);
  return foot + 60 + 56;
}

/** Null if it can't be shown, or can't be used in a picture (a product photo from a site that doesn't allow it). */
const load = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    if (/^https?:/.test(src)) img.crossOrigin = 'anonymous';
    const late = setTimeout(() => resolve(null), 6000);
    const done = (v: HTMLImageElement | null) => () => (clearTimeout(late), resolve(v));
    img.onload = done(img);
    img.onerror = done(null);
    img.src = src;
  });

export async function drawPicture(s: ShareContent): Promise<{ uri: string; photos: number; share: () => Promise<boolean> } | null> {
  const logo = load(`${base()}/icon-192.png`);
  const photos = (await Promise.all(s.photos.map(load))).filter((p) => p !== null);
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  if (!c) return null;
  canvas.width = W;
  canvas.height = 10;
  const height = Math.max(MIN_H, Math.ceil(draw(c, s, photos, await logo, 0)));
  canvas.height = height;
  draw(c, s, photos, await logo, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  const name = `${s.title} ${s.dates}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-');
  return { uri: canvas.toDataURL('image/jpeg', 0.9), photos: photos.length, share: () => giveFile([blob], `${name}.png`, 'image/png') };
}
