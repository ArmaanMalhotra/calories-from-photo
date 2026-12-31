/**
 * Provider adapters. Each one sends the same prompt + schema to a different AI
 * company's API using plain `fetch`, and returns the raw JSON text.
 *
 * "free" goes to this app's own small server (see hosted.ts), which holds a shared Groq key.
 * The others use the person's own key, stored on their device (see settings.ts) and sent
 * only to the company it belongs to.
 */
import { Platform } from 'react-native';

import { canRecognise } from '../recognise';
import { FREE_AI_URL, getDeviceId } from './hosted';
import { MEAL_SCHEMA, SYSTEM_PROMPT, withoutAdditionalProperties } from './schema';

export type ProviderId = 'device' | 'free' | 'gemini' | 'claude' | 'openai';

export interface ModelOption {
  id: string;
  label: string;
}

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  /** One word, for the picker. */
  shortName: string;
  company: string;
  /** False for recognition on this device and the hosted AI. */
  needsKey: boolean;
  keyUrl: string;
  keyHint: string;
  models: ModelOption[];
  privacyNote: string;
}

/** Model IDs verified against provider docs in December 2026. */
export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  device: {
    id: 'device',
    name: 'Built in',
    shortName: 'Built in',
    company: 'this device',
    needsKey: false,
    keyUrl: '',
    keyHint: '',
    models: [{ id: 'siglip2-base', label: 'SigLIP 2, running on this device' }],
    privacyNote: 'Photos are recognised on this device and never uploaded.',
  },
  free: {
    id: 'free',
    name: 'Free AI (built in)',
    shortName: 'Free',
    company: 'Groq',
    needsKey: false,
    keyUrl: '',
    keyHint: '',
    // Chosen on the server (worker/wrangler.jsonc); shown here for information.
    models: [{ id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B, run by Groq' }],
    privacyNote:
      'Photos pass through this app’s small server, which doesn’t store them, to Groq. Groq’s privacy policy applies.',
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    company: 'Google',
    needsKey: true,
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'Free tier available. Starts with "AIza".',
    models: [
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite (fast, cheapest)' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite' },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (more accurate)' },
    ],
    privacyNote: 'On Google’s free tier, Google may use your photos to improve its products. Paid keys are not used for training.',
  },
  claude: {
    id: 'claude',
    name: 'Anthropic Claude',
    shortName: 'Claude',
    company: 'Anthropic',
    needsKey: true,
    keyUrl: 'https://platform.claude.com/settings/keys',
    keyHint: 'Paid only ($5 minimum). Starts with "sk-ant-".',
    models: [
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (fast, cheapest)' },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (more accurate)' },
    ],
    privacyNote: 'Anthropic does not train on API data by default.',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    company: 'OpenAI',
    needsKey: true,
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'Paid only ($5 minimum). Starts with "sk-".',
    models: [
      { id: 'gpt-6-luna', label: 'GPT-6 Luna (fast, cheapest)' },
      { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra (more accurate)' },
    ],
    privacyNote: 'OpenAI does not train on API data by default and keeps it up to 30 days.',
  },
};

/**
 * The services to offer, best default first. Recognition on this device is offered where it works;
 * the free AI is left out until its server has a real address.
 */
export function availableProviders(): ProviderId[] {
  return (Object.keys(PROVIDERS) as ProviderId[]).filter((id) =>
    id === 'device' ? canRecognise : id === 'free' ? !!FREE_AI_URL : true
  );
}

export interface AnalyzeInput {
  imageBase64?: string; // JPEG
  userText: string;
  /** The person's own note, before it's wrapped into userText (the free server builds its own prompt). */
  note?: string;
}

/** What to ask for: the system prompt and the JSON schema the answer must follow. */
export interface TaskSpec {
  name: string; // short identifier, e.g. "meal_analysis"
  system: string;
  schema: object;
}

export const MEAL_TASK: TaskSpec = { name: 'meal_analysis', system: SYSTEM_PROMPT, schema: MEAL_SCHEMA };

export class AiError extends Error {
  constructor(
    message: string,
    public kind: 'auth' | 'rate_limit' | 'network' | 'refused' | 'bad_output' | 'server' = 'server'
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 60_000;

/** Sends a JSON POST; returns the response and its parsed body (null if not JSON). */
async function send(url: string, headers: Record<string, string>, body: unknown): Promise<{ res: Response; json: any; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (e: any) {
    throw new AiError(
      e?.name === 'AbortError'
        ? 'The AI took too long to answer. Please try again.'
        : 'Couldn’t reach the AI service. Check your internet connection.',
      'network'
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON error page */
  }
  return { res, json, text };
}

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<any> {
  const { res, json, text } = await send(url, headers, body);
  if (!res.ok) {
    const detail = json?.error?.message ?? json?.message ?? text.slice(0, 200);
    if (res.status === 401 || res.status === 403 || /api key/i.test(detail ?? '')) {
      throw new AiError('Your API key was rejected. Check it in Settings.', 'auth');
    }
    if (res.status === 429) {
      throw new AiError('Too many requests, or your free quota is used up. Wait a minute and try again.', 'rate_limit');
    }
    throw new AiError(`The AI service returned an error (${res.status}): ${detail}`, 'server');
  }
  return json;
}

/** Runs `first`; if it fails with a 400 whose message matches `pattern`, runs `fallback` instead. */
async function retryWithout<T>(first: () => Promise<T>, fallback: () => Promise<T>, pattern: RegExp): Promise<T> {
  try {
    return await first();
  } catch (e) {
    if (e instanceof AiError && e.kind === 'server' && /\(400\)/.test(e.message) && pattern.test(e.message)) {
      return fallback();
    }
    throw e;
  }
}

async function callGemini(model: string, key: string, input: AnalyzeInput, task: TaskSpec): Promise<string> {
  const parts: any[] = [{ text: input.userText }];
  if (input.imageBase64) parts.push({ inlineData: { mimeType: 'image/jpeg', data: input.imageBase64 } });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const body = (withThinking: boolean) => ({
    systemInstruction: { parts: [{ text: task.system }] },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: withoutAdditionalProperties(task.schema),
      ...(withThinking ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}),
    },
  });
  // Not every model accepts a thinking level; if one rejects it, retry with the model's default.
  const json = await retryWithout(() => post(url, { 'x-goog-api-key': key }, body(true)), () =>
    post(url, { 'x-goog-api-key': key }, body(false)), /thinking/i);
  const candidate = json?.candidates?.[0];
  if (!candidate) {
    throw new AiError('Gemini declined to analyse this image.', 'refused');
  }
  const text = (candidate.content?.parts ?? [])
    .filter((p: any) => typeof p.text === 'string' && !p.thought)
    .map((p: any) => p.text)
    .join('');
  if (!text) throw new AiError('Gemini returned an empty answer.', 'bad_output');
  return text;
}

async function callClaude(model: string, key: string, input: AnalyzeInput, task: TaskSpec): Promise<string> {
  const content: any[] = [];
  if (input.imageBase64) {
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: input.imageBase64 } });
  }
  content.push({ type: 'text', text: input.userText });

  const json = await post(
    'https://api.anthropic.com/v1/messages',
    {
      'x-api-key': key,
      'anthropic-version': '2026-10-21',
      // Browsers must opt in to calling the API directly. The key is the user's own, kept on their device.
      ...(Platform.OS === 'web' ? { 'anthropic-dangerous-direct-browser-access': 'true' } : {}),
    },
    {
      model,
      max_tokens: 8000,
      system: task.system,
      messages: [{ role: 'user', content }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: task.schema } },
    }
  );
  if (json?.stop_reason === 'refusal') throw new AiError('Claude declined to analyse this image.', 'refused');
  if (json?.stop_reason === 'max_tokens') throw new AiError('The answer was cut off. Please try again.', 'bad_output');
  const text = (json?.content ?? [])
    .filter((b: any) => b.type === 'text')
    .map((b: any) => b.text)
    .join('');
  if (!text) throw new AiError('Claude returned an empty answer.', 'bad_output');
  return text;
}

async function callOpenAI(model: string, key: string, input: AnalyzeInput, task: TaskSpec): Promise<string> {
  const content: any[] = [{ type: 'input_text', text: input.userText }];
  if (input.imageBase64) {
    content.push({ type: 'input_image', image_url: `data:image/jpeg;base64,${input.imageBase64}`, detail: 'auto' });
  }

  const body = (withReasoning: boolean) => ({
    model,
    instructions: task.system,
    input: [{ role: 'user', content }],
    ...(withReasoning ? { reasoning: { effort: 'low' } } : {}),
    text: { format: { type: 'json_schema', name: task.name, strict: true, schema: task.schema } },
  });
  const headers = { authorization: `Bearer ${key}` };
  const url = 'https://api.openai.com/v1/responses';
  const json = await retryWithout(() => post(url, headers, body(true)), () => post(url, headers, body(false)), /reasoning/i);
  const parts = (json?.output ?? [])
    .filter((o: any) => o.type === 'message')
    .flatMap((o: any) => o.content ?? []);
  if (parts.some((p: any) => p.type === 'refusal')) throw new AiError('OpenAI declined to analyse this image.', 'refused');
  const text = parts
    .filter((p: any) => p.type === 'output_text')
    .map((p: any) => p.text)
    .join('');
  if (!text) throw new AiError('OpenAI returned an empty answer.', 'bad_output');
  return text;
}

/** The free built-in AI: our server adds the shared key and picks the model. */
async function callFree(input: AnalyzeInput, task: TaskSpec): Promise<string> {
  if (!FREE_AI_URL) throw new AiError('The free AI isn’t available yet. Choose another service in Settings.', 'auth');
  const { res, json } = await send(
    `${FREE_AI_URL}/v1/analyze`,
    { 'x-device-id': await getDeviceId() },
    { task: task.name, imageBase64: input.imageBase64, note: input.note }
  );
  if (!res.ok) {
    const message: string = json?.message ?? `The free AI had a problem (${res.status}). Please try again.`;
    const kind = res.status === 429 ? 'rate_limit' : res.status === 504 ? 'network' : res.status >= 500 ? 'server' : 'bad_output';
    throw new AiError(message, kind);
  }
  if (typeof json?.text !== 'string' || !json.text) throw new AiError('The free AI returned an empty answer.', 'bad_output');
  return json.text;
}

export function callProvider(
  provider: ProviderId,
  model: string,
  key: string,
  input: AnalyzeInput,
  task: TaskSpec = MEAL_TASK
): Promise<string> {
  switch (provider) {
    case 'device':
      return Promise.reject(new AiError('This needs an AI service. Choose one in Settings.', 'auth'));
    case 'free':
      return callFree(input, task);
    case 'gemini':
      return callGemini(model, key, input, task);
    case 'claude':
      return callClaude(model, key, input, task);
    case 'openai':
      return callOpenAI(model, key, input, task);
  }
}
