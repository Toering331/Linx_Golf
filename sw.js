// Keeps a copy of the app on the phone so it opens with no signal.
// The version comes from index.html (APP_VERSION), so each release gets a fresh copy.
const V = new URL(self.location).searchParams.get('v') || '0';
const CACHE = 'linx-golf-' + V;
const FILES = ['./', 'golf_challenges.json', 'live.js?v=' + V];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('linx-golf-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// Newest version when there is signal, the saved copy when it is missing or slow.
async function fresh(e, key) {
  const cache = await caches.open(CACHE), saved = await cache.match(key);
  const net = fetch(e.request).then(r => { if (r.ok) e.waitUntil(cache.put(key, r.clone())); return r; });
  if (!saved) return net;
  net.catch(() => {});
  return Promise.race([net.catch(() => saved), new Promise(r => setTimeout(r, 3000, saved))]);
}
async function kept(e) {
  const cache = await caches.open(CACHE), saved = await cache.match(e.request);
  if (saved) return saved;
  const r = await fetch(e.request);
  if (r.ok || r.type === 'opaque') e.waitUntil(cache.put(e.request, r.clone()));
  return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return e.respondWith(kept(e));
  const base = new URL('./', self.location);
  if (u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return;
  if (e.request.mode === 'navigate') { if (u.pathname === base.pathname || u.pathname === base.pathname + 'index.html') e.respondWith(fresh(e, './')); }
  else if (u.pathname.endsWith('/golf_challenges.json')) e.respondWith(fresh(e, 'golf_challenges.json'));
  else if (u.pathname.endsWith('/live.js')) e.respondWith(kept(e));
});
