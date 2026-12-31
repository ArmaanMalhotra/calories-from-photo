/** Opening offline (see scripts/offline/) and adding the site to a Home Screen or dock. */
import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';

export type InstallWay = 'button' | 'iphone' | null;

interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

const base = (Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '';
let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const setOffer = (e: InstallPrompt | null) => {
  offer = e;
  listeners.forEach((l) => l());
};

export function startOffline() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // no banner; Settings has a button
    setOffer(e as InstallPrompt);
  });
  window.addEventListener('appinstalled', () => setOffer(null));
  if (__DEV__ || !('serviceWorker' in navigator)) return;
  // After the first screen, so saving files for later never slows it down.
  const register = () => navigator.serviceWorker.register(`${base}/service-worker.js`).catch(() => {});
  if (document.readyState === 'complete') setTimeout(register, 1500);
  else window.addEventListener('load', () => setTimeout(register, 1500));
}

const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** iPads say they're Macs, but Macs have no touch screen. */
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const way = (): InstallWay => (installed() ? null : offer ? 'button' : isApple() ? 'iphone' : null);

export function useInstall() {
  const now = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    way,
    () => null
  );
  return {
    way: now,
    install: async () => {
      await offer?.prompt();
      setOffer(null); // each offer works once
    },
  };
}
