/**
 * The server's request handling, kept free of Cloudflare-only imports so it can be unit-tested.
 *
 *   GET  /health      → { ok, configured }  (says whether the Groq key is set, never what it is)
 *   POST /v1/analyze  → { text, remainingToday }
 *        body: { task: "meal_analysis" | "nutrition_label", imageBase64?: string, note?: string }
 *        header: x-device-id (a random id the app makes up; used only for the daily limit)
 *
 * Nothing is stored except anonymous daily counters (hashed ids), which are wiped the next day.
 * Photos and notes are passed straight to Groq and never logged.
 */
import { ServiceError, callGroq } from './groq';
import { TASKS } from './tasks';

export interface HandlerEnv {
  GROQ_API_KEY?: string;
  GROQ_MODEL: string;
  ALLOWED_ORIGINS: string;
  DAILY_LIMIT_PER_DEVICE: string;
  DAILY_LIMIT_PER_NETWORK: string;
  DAILY_LIMIT_TOTAL: string;
}

export type TakeResult = { ok: true; remaining: number } | { ok: false; reason: 'device' | 'network' | 'total' };

/** Daily counters. In production this is the Quota Durable Object (see quota.ts). */
export interface QuotaStore {
  take(day: string, keys: { device: string; network: string }, limits: { device: number; network: number; total: number }): Promise<TakeResult>;
  refund(day: string, keys: { device: string; network: string }): Promise<void>;
}

export interface Deps {
  quota: QuotaStore;
  fetch?: typeof fetch;
  now?: () => Date;
}

const MAX_BODY_BYTES = 8_000_000; // a 1400px JPEG is well under 1 MB; this leaves lots of room
const MAX_NOTE = 500;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

function isAllowedOrigin(origin: string, env: HandlerEnv) {
  const list = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  if (list.includes(origin)) return true;
  // Local development (npx expo start --web).
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, x-device-id',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
}

function json(body: unknown, status: number, origin: string | null, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...corsHeaders(origin), ...extra },
  });
}

function fail(e: ServiceError, origin: string | null) {
  return json({ error: e.code, message: e.message }, e.status, origin);
}

async function sha256(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

const limit = (v: string, fallback: number) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export async function handle(request: Request, env: HandlerEnv, deps: Deps): Promise<Response> {
  const url = new URL(request.url);
  const origin = request.headers.get('origin');

  // Browsers send an Origin; only our own website may use the server from a browser.
  // (The iPhone app sends none. This stops other websites borrowing the key; the daily limits do the rest.)
  if (origin && !isAllowedOrigin(origin, env)) {
    return json({ error: 'forbidden', message: 'This website isn’t allowed to use this server.' }, 403, null);
  }

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });

  if (url.pathname === '/health' && request.method === 'GET') {
    return json({ ok: true, configured: Boolean(env.GROQ_API_KEY) }, 200, origin);
  }

  if (url.pathname !== '/v1/analyze') return json({ error: 'not_found', message: 'Not found.' }, 404, origin);
  if (request.method !== 'POST') return json({ error: 'method', message: 'Use POST.' }, 405, origin);

  if (!env.GROQ_API_KEY) {
    return fail(new ServiceError(503, 'not_configured', 'The free AI isn’t switched on yet. Add your own key in Settings for now.'), origin);
  }

  // ---- Validate the request ----
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY_BYTES) return fail(new ServiceError(413, 'too_large', 'That photo is too large. Try another one.'), origin);
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return fail(new ServiceError(413, 'too_large', 'That photo is too large. Try another one.'), origin);

  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(new ServiceError(400, 'invalid', 'The request wasn’t valid.'), origin);
  }
  const task = typeof body?.task === 'string' && Object.hasOwn(TASKS, body.task) ? TASKS[body.task] : null;
  if (!task) return fail(new ServiceError(400, 'invalid', 'Unknown task.'), origin);

  const image = body.imageBase64;
  if (image != null && (typeof image !== 'string' || !BASE64.test(image))) {
    return fail(new ServiceError(400, 'invalid', 'The photo couldn’t be read.'), origin);
  }
  const note = typeof body.note === 'string' ? body.note.slice(0, MAX_NOTE) : undefined;
  if (task.needsImage && !image) return fail(new ServiceError(400, 'invalid', 'A photo is needed.'), origin);
  if (!image && !note?.trim()) return fail(new ServiceError(400, 'invalid', 'Add a photo or describe what you ate.'), origin);

  // ---- Daily limits ----
  const now = (deps.now ?? (() => new Date()))();
  const day = now.toISOString().slice(0, 10);
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const deviceId = (request.headers.get('x-device-id') ?? '').slice(0, 100);
  // Ids are hashed (with the date) before they're counted, so the counters can't be traced back.
  const keys = {
    network: await sha256(`net:${day}:${ip}`),
    device: await sha256(`dev:${day}:${deviceId || ip}`),
  };
  const taken = await deps.quota.take(day, keys, {
    device: limit(env.DAILY_LIMIT_PER_DEVICE, 10),
    network: limit(env.DAILY_LIMIT_PER_NETWORK, 40),
    total: limit(env.DAILY_LIMIT_TOTAL, 300),
  });
  if (!taken.ok) {
    const message =
      taken.reason === 'total'
        ? 'Today’s free scans are used up for everyone. Try again tomorrow, or add your own free Gemini key in Settings.'
        : 'You’ve used today’s free scans. They reset at midnight (UTC). For unlimited scans, add your own free Gemini key in Settings.';
    return fail(new ServiceError(429, taken.reason === 'total' ? 'free_quota' : 'daily_limit', message), origin);
  }

  // ---- Ask Groq ----
  try {
    const text = await callGroq(
      { apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL, task, userText: task.userText(note), imageBase64: image ?? undefined },
      deps.fetch
    );
    return json({ text, remainingToday: taken.remaining }, 200, origin);
  } catch (e) {
    // Don't charge people for scans that failed.
    await deps.quota.refund(day, keys).catch(() => {});
    if (e instanceof ServiceError) return fail(e, origin);
    return fail(new ServiceError(500, 'internal', 'Something went wrong on the server. Please try again.'), origin);
  }
}
