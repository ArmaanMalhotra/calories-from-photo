/**
 * AI settings. API keys live only in private on-device storage (the iPhone Keychain, or this
 * browser's storage on the web version), never in the database, code, or logs.
 */
import { availableProviders, PROVIDERS, type ProviderId } from './ai/providers';
import { deleteItem, getItem, setItem } from './secure-storage';

const PROVIDER_KEY = 'ai.provider';
const MODEL_KEY = (p: ProviderId) => `ai.model.${p}`;
const API_KEY = (p: ProviderId) => `ai.apikey.${p}`;
// Consent is per destination: agreeing to send photos to Google doesn't mean agreeing to Groq.
const CONSENT_KEY = (p: ProviderId) => (p === 'free' ? 'ai.consent.free.v1' : 'ai.consent.v1');

export interface AiSettings {
  provider: ProviderId;
  model: string;
  apiKey: string | null;
  consented: boolean;
  /** True when scanning can work: built in, the free AI, or a service with a key saved. */
  ready: boolean;
  /** True when an online AI will be used (for detailed estimates; on iPhone also for nutrition labels). */
  online: boolean;
}

/** Someone's saved choice, unless that service isn't available in this build. */
function isProvider(v: string | null): v is ProviderId {
  return v != null && (availableProviders() as string[]).includes(v);
}

export async function loadAiSettings(): Promise<AiSettings> {
  const stored = await getItem(PROVIDER_KEY);
  let provider: ProviderId = isProvider(stored) ? stored : availableProviders()[0];
  // Gemini used to be the default without being saved as a choice: keep using it for people who added a key.
  if (!isProvider(stored) && provider === 'device' && (await getItem(API_KEY('gemini')))) provider = 'gemini';
  const model = await getModel(provider);
  const apiKey = await getApiKey(provider);
  const consented = (await getItem(CONSENT_KEY(provider))) === 'yes';
  return { provider, model, apiKey, consented, ...readiness(provider, apiKey) };
}

export function readiness(provider: ProviderId, apiKey: string | null) {
  const ready = !PROVIDERS[provider].needsKey || !!apiKey;
  return { ready, online: ready && provider !== 'device' };
}

export async function getApiKey(provider: ProviderId) {
  return PROVIDERS[provider].needsKey ? getItem(API_KEY(provider)) : null;
}

export async function getModel(provider: ProviderId) {
  const saved = await getItem(MODEL_KEY(provider));
  const models = PROVIDERS[provider].models;
  return saved && models.some((m) => m.id === saved) ? saved : models[0].id;
}

export async function getConsent(provider: ProviderId) {
  return (await getItem(CONSENT_KEY(provider))) === 'yes';
}

export async function setProvider(provider: ProviderId) {
  await setItem(PROVIDER_KEY, provider);
}

export async function setModel(provider: ProviderId, model: string) {
  await setItem(MODEL_KEY(provider), model);
}

export async function setApiKey(provider: ProviderId, key: string) {
  const trimmed = key.trim();
  if (trimmed) await setItem(API_KEY(provider), trimmed);
  else await deleteItem(API_KEY(provider));
}

export async function setConsent(provider: ProviderId, yes: boolean) {
  if (yes) await setItem(CONSENT_KEY(provider), 'yes');
  else await deleteItem(CONSENT_KEY(provider));
}

/** Withdraws consent for every AI service. */
export async function withdrawAllConsent() {
  await Promise.all((Object.keys(PROVIDERS) as ProviderId[]).map((p) => deleteItem(CONSENT_KEY(p))));
}

export function maskKey(key: string | null) {
  if (!key) return 'Not set';
  return key.length <= 8 ? '••••' : `${key.slice(0, 4)}••••${key.slice(-4)}`;
}
