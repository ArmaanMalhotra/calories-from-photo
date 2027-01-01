/** One short-lived "Deleted. Undo" at a time, wherever in the app it was offered. */
import { useSyncExternalStore } from 'react';

interface Offer {
  text: string;
  undo: () => unknown;
  /** Runs once it's too late to undo. */
  late?: () => void;
}

let offer: Offer | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const set = (next: Offer | null) => {
  offer = next;
  listeners.forEach((l) => l());
};

export function offerUndo(next: Offer, ms = 8000) {
  clearTimeout(timer);
  offer?.late?.();
  set(next);
  timer = setTimeout(() => {
    offer?.late?.();
    set(null);
  }, ms);
}

export function takeUndo() {
  clearTimeout(timer);
  const undo = offer?.undo;
  set(null);
  return undo?.();
}

export const useUndo = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => offer,
    () => null
  );
