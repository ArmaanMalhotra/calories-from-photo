/**
 * Reads nutrition labels inside the browser: nothing is uploaded and no key is needed.
 * public/recogniser/text-worker.js reads the print; label-text.ts works out the numbers.
 */
import Constants from 'expo-constants';

import { downloadMayCost } from './connection';
import { readLabelPhoto, type LabelPhoto, type Look, type Seen } from './label-text';
import type { LabelFound, LabelProgress } from './read-label-types';

export const canReadLabels = typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined';

/** Enough for small print; more only takes longer. */
const SIDE = 2000;
const base = () => (Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '';

type Reply = { type: 'progress'; loaded: number; total: number } | { type: 'starting' } | { type: 'seen'; id: number; seen: Seen } | { type: 'error'; id?: number; message: string };

let worker: Worker | null = null;
let nextId = 1;

/** Whether to ask before downloading. Once it's saved, there's nothing to ask. */
export async function askBeforeLabelReader(): Promise<boolean> {
  if (!canReadLabels || worker || !downloadMayCost()) return false;
  try {
    const cache = await caches.open('labels-1');
    return (await cache.keys()).filter((r) => r.url.endsWith('.bin')).length < 2;
  } catch {
    return true;
  }
}

/** Frees its memory. */
export function closeLabelReader() {
  worker?.terminate();
  worker = null;
}

async function toCanvas(uri: string): Promise<HTMLCanvasElement> {
  const img = new window.Image();
  img.src = uri;
  await img.decode();
  const scale = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Cuts out the label, turned and straightened the way it was read. */
function cutOut(photo: HTMLCanvasElement, { window: w, turns }: NonNullable<LabelPhoto['panel']>): string {
  const k = Math.min(2, 1000 / Math.max(w.width, w.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w.width * k);
  canvas.height = Math.round(w.height * k);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(k, k);
  ctx.rotate(-w.angle);
  ctx.translate(-w.x, -w.y);
  if (turns === 1) ctx.transform(0, 1, -1, 0, photo.height, 0);
  if (turns === 3) ctx.transform(0, -1, 1, 0, 0, photo.width);
  ctx.drawImage(photo, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export async function readLabelHere(uri: string, onProgress: (p: LabelProgress) => void): Promise<LabelFound> {
  const photo = await toCanvas(uri);
  const { data, width, height } = photo.getContext('2d')!.getImageData(0, 0, photo.width, photo.height);
  worker ??= new Worker(`${base()}/recogniser/text-worker.js`, { type: 'module' });
  const reader = worker;
  let picture: object | undefined = { data, width, height };
  const look = (at: Look) =>
    new Promise<Seen>((resolve, reject) => {
      const id = nextId++;
      reader.onmessage = ({ data: reply }: MessageEvent<Reply>) => {
        if (reply.type === 'progress') onProgress({ loaded: reply.loaded, total: reply.total });
        else if (reply.type === 'starting') onProgress(null);
        else if (reply.id === id && reply.type === 'seen') resolve(reply.seen);
        else if (reply.type === 'error') reject(new Error(reply.message));
      };
      reader.onerror = () => {
        closeLabelReader();
        reject(new Error('The label reader couldn’t start in this browser.'));
      };
      reader.postMessage({ id, at, picture });
      picture = undefined; // once is enough
    });
  const { label, panel } = await readLabelPhoto(look);
  return { label, closeUp: panel && cutOut(photo, panel) };
}
