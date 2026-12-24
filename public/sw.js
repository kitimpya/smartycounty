// Makes repeat visits open at once: pages and files already on the phone are shown first, then refreshed.
const PAGES = 'pages-1', FILES = 'files-1', PLAIN = /^\/(api|ws|og|healthz|admin|sitemap\.xml|robots\.txt)/;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== PAGES && k !== FILES).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
const trim = async (name, max) => { const c = await caches.open(name), k = await c.keys(); await Promise.all(k.slice(0, Math.max(0, k.length - max)).map((x) => c.delete(x))); };
self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || PLAIN.test(url.pathname) || request.headers.has('range')) return;
  if (request.mode === 'navigate') {
    if (url.search) return; // sign-in and payment links always go to the server
    e.respondWith((async () => {
      const c = await caches.open(PAGES), old = await c.match(url.pathname);
      const fresh = fetch(request).then(async (r) => { if (r.ok && !r.redirected) { await c.put(url.pathname, r.clone()); trim(PAGES, 40); } return r; });
      if (!old) return fresh;
      e.waitUntil(fresh.catch(() => {}));
      return old;
    })());
    return;
  }
  if (/^\/(assets|fonts|art|wear|cards|avatar)\//.test(url.pathname)) e.respondWith((async () => {
    const c = await caches.open(FILES), old = await c.match(url.pathname);
    if (old) return old;
    const r = await fetch(request);
    if (r.status === 200) { e.waitUntil(c.put(url.pathname, r.clone()).then(() => trim(FILES, 500))); }
    return r;
  })());
});
