/**
 * The free AI server (see ../../../../worker). It holds the app's shared Groq key, so people
 * can scan without their own key. This address is public on purpose — the key is not in it.
 * For local testing, set EXPO_PUBLIC_FREE_AI_URL (e.g. http://localhost:8787).
 */
import { getItem, setItem } from '../secure-storage';

/** Paste the address the setup script prints here. Until then the free AI stays hidden and is never chosen. */
const DEPLOYED_URL = 'https://calories-from-photo-ai.REPLACE-ME.workers.dev';

/** Returns a usable server address, or '' for a placeholder or anything that isn't a web address. */
export function configuredUrl(url: string | undefined): string {
  const u = (url ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[^\s/]+/.test(u) && !/replace-me/i.test(u) ? u : '';
}

export const FREE_AI_URL = configuredUrl(process.env.EXPO_PUBLIC_FREE_AI_URL) || configuredUrl(DEPLOYED_URL);

const DEVICE_ID_KEY = 'ai.device-id';

/**
 * A random id for this phone/browser, used only by the free AI server to share out the daily
 * free scans fairly. It isn't linked to anything about you.
 */
export async function getDeviceId(): Promise<string> {
  const existing = await getItem(DEVICE_ID_KEY);
  if (existing) return existing;
  let id = '';
  for (let i = 0; i < 32; i++) id += Math.floor(Math.random() * 16).toString(16);
  try {
    await setItem(DEVICE_ID_KEY, id);
  } catch {
    /* storage blocked: use a fresh id this time */
  }
  return id;
}
