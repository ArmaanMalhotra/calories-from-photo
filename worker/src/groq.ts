/**
 * Calls Groq's OpenAI-compatible chat API with the shared key.
 * Docs: https://console.groq.com/docs/vision, /docs/structured-outputs, /docs/reasoning
 */
import type { Task } from './tasks';

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const TIMEOUT_MS = 45_000;

/** A failure with a status code and a message that is safe to show app users. */
export class ServiceError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
  }
}

type Variant = 'strict_schema' | 'json_object' | 'json_object_plain';

/**
 * Request body for one attempt. We start with the strictest option (the answer is forced
 * to match the schema) and fall back to looser ones if Groq rejects a parameter, because
 * Groq's preview models change capabilities without notice.
 */
export function buildBody(model: string, task: Task, userText: string, imageBase64: string | undefined, variant: Variant) {
  const content: unknown[] = [{ type: 'text', text: userText }];
  if (imageBase64) content.push({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${imageBase64}` } });

  const system =
    variant === 'strict_schema'
      ? task.system
      : `${task.system}\n\nReply with only a JSON object (no other text) that follows this JSON Schema exactly:\n${JSON.stringify(task.schema)}`;

  return {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content },
    ],
    response_format:
      variant === 'strict_schema'
        ? { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: task.schema } }
        : { type: 'json_object' },
    // "none" = no hidden thinking: faster, and it keeps us well inside Groq's free tokens-per-minute.
    ...(variant === 'json_object_plain' ? {} : { reasoning_effort: 'none' }),
    temperature: 0.6,
    max_completion_tokens: 4096,
  };
}

const VARIANTS: Variant[] = ['strict_schema', 'json_object', 'json_object_plain'];

export async function callGroq(
  opts: { apiKey: string; model: string; task: Task; userText: string; imageBase64?: string },
  fetchImpl: typeof fetch = fetch
): Promise<string> {
  let lastError: ServiceError | null = null;
  for (const variant of VARIANTS) {
    try {
      return await attempt(opts, variant, fetchImpl);
    } catch (e) {
      // Only a 400 "bad request" means "try a simpler request"; anything else is final.
      if (e instanceof ServiceError && e.code === 'bad_request') {
        lastError = e;
        continue;
      }
      throw e;
    }
  }
  throw new ServiceError(502, 'upstream', `The free AI couldn’t handle this request. ${lastError?.message ?? ''}`.trim());
}

async function attempt(
  opts: { apiKey: string; model: string; task: Task; userText: string; imageBase64?: string },
  variant: Variant,
  fetchImpl: typeof fetch
): Promise<string> {
  let res: Response;
  try {
    res = await fetchImpl(GROQ_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${opts.apiKey}` },
      body: JSON.stringify(buildBody(opts.model, opts.task, opts.userText, opts.imageBase64, variant)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e: any) {
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') {
      throw new ServiceError(504, 'timeout', 'The free AI took too long to answer. Please try again.');
    }
    throw new ServiceError(502, 'upstream', 'Couldn’t reach the free AI service. Please try again.');
  }

  const raw = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(raw);
  } catch {
    /* not JSON */
  }

  if (!res.ok) {
    const detail = String(json?.error?.message ?? '').slice(0, 300);
    if (res.status === 400) throw new ServiceError(400, 'bad_request', detail);
    if (res.status === 401 || res.status === 403) {
      throw new ServiceError(503, 'misconfigured', 'The free AI isn’t set up correctly right now (the server’s key was rejected).');
    }
    if (res.status === 413) throw new ServiceError(413, 'too_large', 'That photo is too large. Try another one.');
    if (res.status === 429) {
      const daily = /per day|\bRPD\b|\bTPD\b|daily/i.test(detail);
      throw daily
        ? new ServiceError(429, 'free_quota', 'Today’s free scans are used up for everyone. Try again tomorrow, or add your own free Gemini key in Settings.')
        : new ServiceError(429, 'busy', 'The free AI is busy right now. Wait a minute and try again.');
    }
    if (res.status === 404 || /model/i.test(detail)) {
      throw new ServiceError(502, 'upstream', 'The free AI model isn’t available right now. Try again later, or use your own key in Settings.');
    }
    throw new ServiceError(502, 'upstream', `The free AI service had a problem (${res.status}). Please try again.`);
  }

  const choice = json?.choices?.[0];
  if (choice?.finish_reason === 'length') {
    throw new ServiceError(502, 'bad_output', 'The AI’s answer was cut off. Please try again.');
  }
  let text: string = typeof choice?.message?.content === 'string' ? choice.message.content : '';
  // In case the model's thinking ever comes back inline.
  text = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  if (!text) throw new ServiceError(502, 'bad_output', 'The free AI returned an empty answer. Please try again.');
  return text;
}
