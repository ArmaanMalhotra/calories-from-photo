/** The "Log a meal" sheet is opened from several places but exists once; this is what they share. */
import { useSyncExternalStore } from 'react';

interface LogState {
  open: boolean;
  /** The day being looked at, or undefined for today. New meals go here. */
  day?: string;
}

let state: LogState = { open: false };
const listeners = new Set<() => void>();
const set = (next: Partial<LogState>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const useLog = () => useSyncExternalStore(subscribe, () => state, () => state);
export const openLog = () => set({ open: true });
export const closeLog = () => set({ open: false });
export const setLogDay = (day?: string) => state.day !== day && set({ day });

const onLogged = new Set<() => void>();
/** Something was logged without leaving the screen. */
export const mealLogged = () => onLogged.forEach((l) => l());
/** Calls back whenever that happens; returns a function that stops it. */
export function whenMealLogged(callback: () => void) {
  onLogged.add(callback);
  return () => {
    onLogged.delete(callback);
  };
}
