/**
 * Web version of secure-storage.ts. Browsers have no Keychain, so values (including any AI
 * key) are kept in this browser's localStorage, on this device only.
 */
export async function getItem(key: string): Promise<string | null> {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // storage blocked (e.g. some private-browsing modes)
  }
}

export async function setItem(key: string, value: string) {
  window.localStorage.setItem(key, value);
}

export async function deleteItem(key: string) {
  window.localStorage.removeItem(key);
}
