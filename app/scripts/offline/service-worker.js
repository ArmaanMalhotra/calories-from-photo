// Lets the app open and work without a connection. Built by scripts/offline/build.mjs, which fills in the file list.
// - The app's own files are saved on the first visit and answered from there.
// - Pages come from the network when it answers quickly, so a new version shows up at the next visit.
// - The photo recogniser's engine is saved when it's first used; its model is kept by recogniser/worker.js.
const FILES = /*FILES*/ [];
const VERSION = /*VERSION*/ 'dev';
const APP = `app-${VERSION}`;
const ENGINE = `engine-${/*ENGINE*/ 'dev'}`;
const page = new URL('./', self.registration.scope).href;
const known = new Set(FILES.map((f) => new URL(f, page).href));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP).then((cache) => cache.addAll([page, ...known].map((url) => new Request(url, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => /^(app|engine)-/.test(n) && n !== APP && n !== ENGINE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

const saved = (url) => caches.open(APP).then((cache) => cache.match(url));

/** Inner addresses are all the same page; the app reads the address itself. */
async function openPage(request) {
  const network = fetch(request);
  network.catch(() => {});
  const late = new Promise((resolve) => setTimeout(resolve, 4000));
  const res = await Promise.race([network.catch(() => null), late]);
  // GitHub Pages answers inner addresses with a 404 that holds the app, which is fine.
  if (res && (res.ok || res.status === 404)) return res;
  return (await saved(page)) ?? network;
}

async function engineFile(request) {
  const cache = await caches.open(ENGINE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = request.url.split(/[?#]/)[0];
  if (request.method !== 'GET' || !url.startsWith(page)) return;
  if (request.mode === 'navigate') {
    if (!/\.html$/.test(url)) event.respondWith(openPage(request));
  } else if (known.has(url)) {
    event.respondWith(saved(url).then((hit) => hit ?? fetch(request)));
  } else if (url.startsWith(`${page}recogniser/`) && !/recogniser\/model-/.test(url)) {
    event.respondWith(engineFile(request));
  }
});
