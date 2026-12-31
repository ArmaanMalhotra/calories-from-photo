/**
 * Recognises food in a photo inside the browser: nothing is uploaded and no key is needed.
 * The work happens in public/recogniser/worker.js; this file talks to it.
 */
import Constants from 'expo-constants';

import { toGuesses, type RawScore } from './guesses';
import type { Recognised, RecogniserProgress } from './recognise-types';

export const canRecognise = typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined';

const SIDE = 224;
const base = () => (Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '';

type Reply =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'starting' }
  | { type: 'ready' }
  | { type: 'result'; id: number; results: RawScore[]; ms: number }
  | { type: 'error'; id?: number; message: string };

let worker: Worker | null = null;
let nextId = 1;
let latest: RecogniserProgress | null = null;
const listeners = new Set<(p: RecogniserProgress) => void>();
const waiting = new Map<number, { resolve: (r: RawScore[]) => void; reject: (e: Error) => void }>();

const tell = (p: RecogniserProgress) => {
  latest = p;
  listeners.forEach((l) => l(p));
};

function fail(message: string) {
  waiting.forEach((w) => w.reject(new Error(message)));
  waiting.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(`${base()}/recogniser/worker.js`, { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (data.type === 'progress') tell({ stage: 'downloading', loaded: data.loaded, total: data.total });
    else if (data.type === 'starting') tell({ stage: 'starting' });
    else if (data.type === 'ready') tell({ stage: 'looking' });
    else if (data.type === 'result') {
      waiting.get(data.id)?.resolve(data.results);
      waiting.delete(data.id);
    } else if (data.id != null) {
      waiting.get(data.id)?.reject(new Error(data.message));
      waiting.delete(data.id);
    }
  };
  worker.onerror = () => {
    worker = null;
    latest = null;
    fail('The food recogniser couldn’t start in this browser.');
  };
  return worker;
}

/** Starts the one-time download early, so it's ready by the time a photo is chosen. */
export async function prepareRecogniser() {
  if (canRecognise && !(await askBeforeDownload())) startRecogniser();
}

/** Downloads the recogniser if needed and gets it ready. Someone has said yes, or is on a connection where it doesn't matter. */
export function startRecogniser(onProgress?: (p: RecogniserProgress) => void) {
  getWorker().postMessage({ type: 'load' });
  if (!onProgress) return () => {};
  listeners.add(onProgress);
  if (latest) onProgress(latest);
  return () => {
    listeners.delete(onProgress);
  };
}

/** Whether the recogniser is on this device already. */
export async function recogniserSaved(): Promise<boolean> {
  if (latest && latest.stage !== 'downloading') return true;
  try {
    for (const name of await caches.keys()) {
      if (!name.startsWith('recogniser-')) continue;
      const cache = await caches.open(name);
      const urls = (await cache.keys()).map((r) => r.url);
      if (urls.some((u) => u.endsWith('.onnx'))) return true;
      const list = await cache.match(`${base()}/recogniser/model-parts.json`);
      const parts: { file: string }[] = list ? (await list.json()).parts : [];
      return parts.length > 0 && parts.every((p) => urls.some((u) => u.endsWith(p.file)));
    }
  } catch {
    // No cache in this browser.
  }
  return false;
}

/**
 * Whether to ask before the big download: on mobile data or data saver, and on phones that don't say
 * (iPhones never do). Once it has started or is saved, there's nothing to ask.
 */
export async function askBeforeDownload(): Promise<boolean> {
  if (!canRecognise || latest) return false;
  const c = (navigator as { connection?: { saveData?: boolean; type?: string } }).connection;
  const phone = matchMedia('(pointer: coarse)').matches;
  const mayCost = c?.saveData || c?.type === 'cellular' || (phone && c?.type !== 'wifi');
  return !!mayCost && !(await recogniserSaved());
}

async function readPixels(uri: string): Promise<Uint8ClampedArray> {
  const img = new window.Image();
  img.src = uri;
  await img.decode();
  let source: HTMLImageElement | HTMLCanvasElement = img;
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  // Halve repeatedly: one big shrink skips pixels in some browsers.
  while (w > SIDE * 2 && h > SIDE * 2) {
    w = Math.round(w / 2);
    h = Math.round(h / 2);
    source = draw(source, w, h);
  }
  return draw(source, SIDE, SIDE).getContext('2d')!.getImageData(0, 0, SIDE, SIDE).data;
}

function draw(source: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

export async function recognisePhoto(uri: string, onProgress?: (p: RecogniserProgress) => void): Promise<Recognised> {
  if (onProgress) listeners.add(onProgress);
  try {
    if (latest) onProgress?.(latest);
    const pixels = await readPixels(uri);
    const id = nextId++;
    const raw = await new Promise<RawScore[]>((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      const w = getWorker();
      w.postMessage({ type: 'load' });
      w.postMessage({ type: 'recognise', id, pixels });
    });
    return toGuesses(raw);
  } finally {
    if (onProgress) listeners.delete(onProgress);
  }
}
