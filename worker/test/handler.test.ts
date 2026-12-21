import { describe, expect, it, vi } from 'vitest';

import { buildBody, GROQ_URL } from '../src/groq';
import { handle, type HandlerEnv, type QuotaStore, type TakeResult } from '../src/handler';
import { TASKS } from '../src/tasks';

const env: HandlerEnv = {
  GROQ_API_KEY: 'gsk_test_key',
  GROQ_MODEL: 'qwen/qwen3.8-27b',
  ALLOWED_ORIGINS: 'https://armaanmalhotra.github.io',
  DAILY_LIMIT_PER_DEVICE: '2',
  DAILY_LIMIT_PER_NETWORK: '3',
  DAILY_LIMIT_TOTAL: '100',
};

/** In-memory version of the Quota Durable Object with the same rules. */
function memoryQuota(): QuotaStore & { counts: Map<string, number> } {
  const counts = new Map<string, number>();
  const get = (k: string) => counts.get(k) ?? 0;
  return {
    counts,
    async take(day, keys, limits): Promise<TakeResult> {
      const d = `${day}:d:${keys.device}`;
      const n = `${day}:n:${keys.network}`;
      const t = `${day}:*`;
      if (get(d) >= limits.device) return { ok: false, reason: 'device' };
      if (get(n) >= limits.network) return { ok: false, reason: 'network' };
      if (get(t) >= limits.total) return { ok: false, reason: 'total' };
      counts.set(d, get(d) + 1);
      counts.set(n, get(n) + 1);
      counts.set(t, get(t) + 1);
      return { ok: true, remaining: limits.device - get(d) };
    },
    async refund(day, keys) {
      for (const k of [`${day}:d:${keys.device}`, `${day}:n:${keys.network}`, `${day}:*`]) counts.set(k, Math.max(0, get(k) - 1));
    },
  };
}

const groqOk = (content: string) =>
  vi.fn(async () => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content } }] }), { status: 200 }));

function analyze(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://ai.example/v1/analyze', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.4', 'x-device-id': 'device-a', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const MEAL = { task: 'meal_analysis', note: 'one banana' };

describe('free AI server', () => {
  it('reports whether the key is set, without revealing it', async () => {
    const res = await handle(new Request('https://ai.example/health'), env, { quota: memoryQuota() });
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ ok: true, configured: true });
    expect(text).not.toContain('gsk_');
    const off = await handle(new Request('https://ai.example/health'), { ...env, GROQ_API_KEY: undefined }, { quota: memoryQuota() });
    expect(await off.json()).toEqual({ ok: true, configured: false });
  });

  it('forwards a meal to Groq with the key and returns the answer', async () => {
    const fetch = groqOk('{"isFood":true}');
    const res = await handle(analyze(MEAL), env, { quota: memoryQuota(), fetch });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: '{"isFood":true}', remainingToday: 1 });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(GROQ_URL);
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer gsk_test_key');
    const sent = JSON.parse(init.body as string);
    expect(sent.model).toBe('qwen/qwen3.8-27b');
    expect(sent.messages[0].content).toBe(TASKS.meal_analysis.system);
    expect(sent.messages[1].content[0].text).toContain('one banana');
    expect(sent.response_format.type).toBe('json_schema');
  });

  it('only does the app’s own jobs (no free-form prompts)', async () => {
    const res = await handle(analyze({ task: 'chat', note: 'write me a poem' }), env, { quota: memoryQuota(), fetch: groqOk('x') });
    expect(res.status).toBe(400);
    const proto = await handle(analyze({ task: 'constructor', note: 'x' }), env, { quota: memoryQuota(), fetch: groqOk('x') });
    expect(proto.status).toBe(400);
  });

  it('rejects other websites but allows the app’s site, local dev and the iPhone app', async () => {
    const q = memoryQuota();
    const evil = await handle(analyze(MEAL, { origin: 'https://evil.example' }), env, { quota: q, fetch: groqOk('{}') });
    expect(evil.status).toBe(403);
    const site = await handle(analyze(MEAL, { origin: 'https://armaanmalhotra.github.io' }), env, { quota: q, fetch: groqOk('{}') });
    expect(site.status).toBe(200);
    expect(site.headers.get('access-control-allow-origin')).toBe('https://armaanmalhotra.github.io');
    const local = await handle(new Request('https://ai.example/v1/analyze', { method: 'OPTIONS', headers: { origin: 'http://localhost:8081' } }), env, { quota: q });
    expect(local.status).toBe(204);
    expect(local.headers.get('access-control-allow-headers')).toContain('x-device-id');
  });

  it('enforces the per-device daily limit and resets the next day', async () => {
    const q = memoryQuota();
    const fetch = groqOk('{}');
    const day1 = () => new Date('2026-12-21T10:00:00Z');
    expect((await handle(analyze(MEAL), env, { quota: q, fetch, now: day1 })).status).toBe(200);
    expect((await handle(analyze(MEAL), env, { quota: q, fetch, now: day1 })).status).toBe(200);
    const third = await handle(analyze(MEAL), env, { quota: q, fetch, now: day1 });
    expect(third.status).toBe(429);
    expect(((await third.json()) as { error: string }).error).toBe('daily_limit');
    const day2 = () => new Date('2026-12-22T10:00:00Z');
    expect((await handle(analyze(MEAL), env, { quota: q, fetch, now: day2 })).status).toBe(200);
  });

  it('enforces the per-network limit across devices', async () => {
    const q = memoryQuota();
    const fetch = groqOk('{}');
    for (const d of ['a', 'b', 'c']) {
      expect((await handle(analyze(MEAL, { 'x-device-id': d }), env, { quota: q, fetch })).status).toBe(200);
    }
    expect((await handle(analyze(MEAL, { 'x-device-id': 'd' }), env, { quota: q, fetch })).status).toBe(429);
    // A different connection is unaffected.
    expect((await handle(analyze(MEAL, { 'x-device-id': 'd', 'cf-connecting-ip': '5.6.7.8' }), env, { quota: q, fetch })).status).toBe(200);
  });

  it('does not count failed scans', async () => {
    const q = memoryQuota();
    const fetch = vi.fn(async () => new Response('{"error":{"message":"boom"}}', { status: 500 }));
    const res = await handle(analyze(MEAL), env, { quota: q, fetch });
    expect(res.status).toBe(502);
    expect([...q.counts.values()].every((n) => n === 0)).toBe(true);
  });

  it('turns Groq rate limits into clear messages', async () => {
    const perMinute = vi.fn(async () => new Response('{"error":{"message":"Rate limit reached on requests per minute (RPM)"}}', { status: 429 }));
    const busy = await handle(analyze(MEAL), env, { quota: memoryQuota(), fetch: perMinute });
    expect(busy.status).toBe(429);
    expect(((await busy.json()) as { error: string }).error).toBe('busy');
    const perDay = vi.fn(async () => new Response('{"error":{"message":"Rate limit reached on requests per day (RPD)"}}', { status: 429 }));
    const daily = await handle(analyze(MEAL), env, { quota: memoryQuota(), fetch: perDay });
    expect(((await daily.json()) as { error: string }).error).toBe('free_quota');
  });

  it('never leaks the key in errors', async () => {
    const rejected = vi.fn(async () => new Response('{"error":{"message":"Invalid API Key gsk_test_key"}}', { status: 401 }));
    const res = await handle(analyze(MEAL), env, { quota: memoryQuota(), fetch: rejected });
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain('gsk_');
  });

  it('falls back to simpler JSON mode if Groq rejects the strict schema', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('{"error":{"message":"json_schema not supported"}}', { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":1}' } }] }), { status: 200 }));
    const res = await handle(analyze(MEAL), env, { quota: memoryQuota(), fetch });
    expect(res.status).toBe(200);
    const second = JSON.parse((fetch.mock.calls[1] as [string, RequestInit])[1].body as string);
    expect(second.response_format).toEqual({ type: 'json_object' });
    expect(second.messages[0].content).toContain('JSON Schema');
  });

  it('validates input', async () => {
    const q = memoryQuota();
    const fetch = groqOk('{}');
    expect((await handle(analyze('not json'), env, { quota: q, fetch })).status).toBe(400);
    expect((await handle(analyze({ task: 'meal_analysis' }), env, { quota: q, fetch })).status).toBe(400);
    expect((await handle(analyze({ task: 'nutrition_label', note: 'hi' }), env, { quota: q, fetch })).status).toBe(400);
    expect((await handle(analyze({ task: 'meal_analysis', imageBase64: 'not base64!' }), env, { quota: q, fetch })).status).toBe(400);
    expect((await handle(analyze({ task: 'nutrition_label', imageBase64: 'aGVsbG8=' }), env, { quota: q, fetch })).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('says so clearly when the key has not been added yet', async () => {
    const res = await handle(analyze(MEAL), { ...env, GROQ_API_KEY: undefined }, { quota: memoryQuota(), fetch: groqOk('{}') });
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toBe('not_configured');
  });

  it('sends photos as a JPEG data URL', () => {
    const body = buildBody('m', TASKS.nutrition_label, 'Read this nutrition label.', 'aGVsbG8=', 'strict_schema');
    expect(body.messages[1].content).toContainEqual({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,aGVsbG8=' } });
  });
});
