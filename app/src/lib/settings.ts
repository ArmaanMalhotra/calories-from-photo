/**
 * AI provider settings. API keys live only in the iOS Keychain (expo-secure-store),
 * never in the database, code, or logs.
 */
import * as SecureStore from 'expo-secure-store';

import { PROVIDERS, type ProviderId } from './ai/providers';

const PROVIDER_KEY = 'ai.provider';
const MODEL_KEY = (p: ProviderId) => `ai.model.${p}`;
const API_KEY = (p: ProviderId) => `ai.apikey.${p}`;
const CONSENT_KEY = 'ai.consent.v1';

export interface AiSettings {
  provider: ProviderId;
  model: string;
  apiKey: string | null;
  consented: boolean;
}

function isProvider(v: string | null): v is ProviderId {
  return v === 'gemini' || v === 'claude' || v === 'openai';
}

export async function loadAiSettings(): Promise<AiSettings> {
  const stored = await SecureStore.getItemAsync(PROVIDER_KEY);
  const provider: ProviderId = isProvider(stored) ? stored : 'gemini';
  const model = (await SecureStore.getItemAsync(MODEL_KEY(provider))) ?? PROVIDERS[provider].models[0].id;
  const apiKey = await SecureStore.getItemAsync(API_KEY(provider));
  const consented = (await SecureStore.getItemAsync(CONSENT_KEY)) === 'yes';
  return { provider, model, apiKey, consented };
}

export async function getApiKey(provider: ProviderId) {
  return SecureStore.getItemAsync(API_KEY(provider));
}

export async function getModel(provider: ProviderId) {
  return (await SecureStore.getItemAsync(MODEL_KEY(provider))) ?? PROVIDERS[provider].models[0].id;
}

export async function setProvider(provider: ProviderId) {
  await SecureStore.setItemAsync(PROVIDER_KEY, provider);
}

export async function setModel(provider: ProviderId, model: string) {
  await SecureStore.setItemAsync(MODEL_KEY(provider), model);
}

export async function setApiKey(provider: ProviderId, key: string) {
  const trimmed = key.trim();
  if (trimmed) await SecureStore.setItemAsync(API_KEY(provider), trimmed);
  else await SecureStore.deleteItemAsync(API_KEY(provider));
}

export async function setConsent(yes: boolean) {
  if (yes) await SecureStore.setItemAsync(CONSENT_KEY, 'yes');
  else await SecureStore.deleteItemAsync(CONSENT_KEY);
}

export function maskKey(key: string | null) {
  if (!key) return 'Not set';
  return key.length <= 8 ? '••••' : `${key.slice(0, 4)}••••${key.slice(-4)}`;
}
