/**
 * Web version of the database provider: loads the saved state from the browser's
 * IndexedDB once, then hands the same in-memory WebDb to every screen.
 */
import { createContext, use, useContext, type ReactNode } from 'react';

import { emptyState, WebDb, type WebState } from './db.web';

const IDB_NAME = 'calories-from-photo';
const STORE = 'kv';
const KEY = 'state';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGet(idb: IDBDatabase): Promise<WebState | undefined> {
  return new Promise((resolve, reject) => {
    const req = idb.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve(req.result as WebState | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(idb: IDBDatabase, state: WebState): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(state, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function openWebDb(): Promise<WebDb> {
  try {
    const idb = await openIdb();
    const saved = await idbGet(idb);
    // Ask the browser not to clear our data when space is low (best effort).
    navigator.storage?.persist?.().catch(() => {});
    return new WebDb(saved?.version === 1 ? saved : emptyState(), (s) => idbPut(idb, s));
  } catch {
    // Private browsing or storage blocked: the app still works, but nothing is saved.
    return new WebDb(emptyState());
  }
}

let dbPromise: Promise<WebDb> | null = null;
const DbContext = createContext<WebDb | null>(null);

/** Must be rendered inside a <Suspense> boundary. */
export function DbProvider({ children }: { children: ReactNode }) {
  dbPromise ??= openWebDb();
  const db = use(dbPromise);
  return <DbContext.Provider value={db}>{children}</DbContext.Provider>;
}

export function useDb(): WebDb {
  const db = useContext(DbContext);
  if (!db) throw new Error('useDb must be used inside <DbProvider>');
  return db;
}
