/**
 * The free AI server (see ../../../../worker). It holds the app's shared Groq key, so people
 * can scan without their own key. This address is public on purpose — the key is not in it.
 * For local testing, set EXPO_PUBLIC_FREE_AI_URL (e.g. http://localhost:8787).
 */
import { getItem, setItem } from '../secure-storage';

export const FREE_AI_URL = process.env.EXPO_PUBLIC_FREE_AI_URL || 'https://calories-from-photo-ai.REPLACE-ME.workers.dev';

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
