/** Keeps a meal that isn't saved yet through a page reload, in this browser tab only. Apps don't reload, so there it does nothing. */
import { useEffect } from 'react';
import { Platform } from 'react-native';

const store = () => (Platform.OS === 'web' && typeof sessionStorage !== 'undefined' ? sessionStorage : null);
const keyFor = (page: string) => `calories-unsaved:${page}`;

/** What this page was holding when it was reloaded, if anything. */
export function getUnsaved<T>(page: string): T | null {
  try {
    const text = store()?.getItem(keyFor(page));
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null; // storage switched off, or not ours
  }
}

function put(page: string, value: object | null) {
  try {
    if (value) store()?.setItem(keyFor(page), JSON.stringify(value));
    else store()?.removeItem(keyFor(page));
    return true;
  } catch {
    return false;
  }
}

/** Keeps `value` while it isn't null. Leaving the page, by saving or going back, lets it go; a reload doesn't. */
export function useUnsaved(page: string, value: object | null) {
  useEffect(() => {
    // The photo is by far the biggest part, so it goes first if there's no room.
    if (!value || put(page, value)) return;
    put(page, { ...value, photo: undefined });
  }, [page, value]);
  useEffect(() => () => void put(page, null), [page]);
}
