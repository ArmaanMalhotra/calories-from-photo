/**
 * Keeps the website's data in the browser's IndexedDB.
 *
 *   "log"         everything except photos (WebState, version 2)
 *   "photo:<id>"  one photo each
 *   "state"       how version 1 stored it: one record with the photos inside. Moved over when found.
 */
import { withDefaults } from './extras';
import { emptyState, isPhotoRef, mealKey, WebDb, type PhotoChanges, type WebState, type WebStorage } from './db.web';

const IDB_NAME = 'calories-from-photo';
const STORE = 'kv';
const LOG = 'log';
const OLD = 'state';

type OldState = Omit<WebState, 'version' | 'extras'> & { version: 1 };
interface StoredPhoto {
  type: string;
  bytes: ArrayBuffer;
}

const done = <T,>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Could not save'));
  });

function openIdb(): Promise<IDBDatabase> {
  const req = indexedDB.open(IDB_NAME, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE);
  return done(req);
}

export function toBytes(dataUrl: string): StoredPhoto {
  const [head, body] = dataUrl.split(',', 2);
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { type: /^data:([\w/+.-]+)/.exec(head)?.[1] ?? 'image/jpeg', bytes: bytes.buffer };
}

/**
 * Moves a version 1 record into the current log. Usually the current log is empty, but a tab left open on the
 * old version can write version 1 again later, so anything already here is kept and only new meals are added.
 */
export function moveOld(old: OldState, now: WebState): { state: WebState; photos: Record<string, string> } {
  const have = new Set(now.meals.map(mealKey));
  const photos: Record<string, string> = {};
  const refs = new Map<string, string>();
  let nextId = Math.max(now.nextId, old.nextId ?? 1, 1);
  const ids = new Set(now.meals.map((m) => m.id));
  const meals = [...now.meals];
  for (const m of old.meals ?? []) {
    if (have.has(mealKey(m))) continue;
    let photoUri = m.photoUri;
    if (photoUri?.startsWith('data:')) {
      let ref = refs.get(photoUri);
      if (!ref) {
        ref = `photo:v1-${m.id}-${Date.now().toString(36)}`;
        refs.set(photoUri, ref);
        photos[ref] = photoUri;
      }
      photoUri = ref;
    }
    const id = ids.has(m.id) ? nextId++ : m.id;
    ids.add(id);
    meals.push({ ...m, id, photoUri });
  }
  nextId = Math.max(nextId, ...meals.map((m) => m.id + 1));
  return {
    state: { ...now, profile: now.profile ?? old.profile ?? null, meals, weights: { ...old.weights, ...now.weights }, nextId },
    photos,
  };
}

class IdbStorage implements WebStorage {
  private channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(IDB_NAME);
  constructor(private idb: IDBDatabase) {}

  async load(): Promise<WebState> {
    const store = this.idb.transaction(STORE, 'readonly').objectStore(STORE);
    const [saved, old] = await Promise.all([done(store.get(LOG)), done(store.get(OLD))]);
    if (saved && saved.version !== 2) throw new Error('Saved by a newer version of this page');
    let state: WebState = saved ? { ...emptyState(), ...saved, extras: withDefaults(saved.extras) } : emptyState();
    if (old?.version === 1) {
      const moved = moveOld(old, state);
      state = moved.state;
      // One transaction: either everything has moved and the old record goes, or nothing changes.
      const tx = this.idb.transaction(STORE, 'readwrite');
      const s = tx.objectStore(STORE);
      for (const [ref, url] of Object.entries(moved.photos)) s.put(toBytes(url), ref);
      s.put(state, LOG);
      s.delete(OLD);
      await finished(tx);
    }
    return state;
  }

  async save(state: WebState, photos: PhotoChanges) {
    const added = Object.entries(photos.added).map(([ref, url]) => [ref, toBytes(url)] as const);
    const tx = this.idb.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    for (const [ref, photo] of added) store.put(photo, ref);
    for (const ref of photos.removed) store.delete(ref);
    store.put(state, LOG);
    await finished(tx);
    this.channel?.postMessage('saved');
  }

  async readPhoto(ref: string): Promise<string | null> {
    if (!isPhotoRef(ref)) return null;
    const p = (await done(this.idb.transaction(STORE, 'readonly').objectStore(STORE).get(ref))) as StoredPhoto | undefined;
    return p ? URL.createObjectURL(new Blob([p.bytes], { type: p.type })) : null;
  }

  /** Another tab saved something: without this, the next save here would undo it. */
  onOtherTab(callback: (state: WebState) => void) {
    if (this.channel) this.channel.onmessage = async () => callback(await this.load());
  }
}

/** Opens the saved log. `changed` is called when another tab changes it. */
export async function openWebDb(changed: () => void): Promise<WebDb> {
  let storage: IdbStorage;
  try {
    storage = new IdbStorage(await openIdb());
  } catch {
    // Storage is blocked: the app still works, and says that nothing is kept.
    return new WebDb(emptyState(), undefined, 'blocked');
  }
  // A read error must not look like an empty log, or the next save would overwrite it: let it surface.
  const db = new WebDb(await storage.load(), storage);
  storage.onOtherTab((state) => {
    db.replace(state);
    changed();
  });
  // Ask the browser not to clear our data when space is low (best effort).
  navigator.storage?.persist?.().catch(() => {});
  return db;
}
