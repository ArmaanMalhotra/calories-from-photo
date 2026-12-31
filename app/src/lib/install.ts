/** Opening offline and adding the site to a Home Screen. Web only (install.web.ts): the iPhone app has no need. */
export type InstallWay = 'button' | 'iphone' | null;

export function startOffline() {}
/** How this browser can add the app, or null if it can't or already has. */
export const useInstall = (): { way: InstallWay; install: () => Promise<void> } => ({ way: null, install: async () => {} });
