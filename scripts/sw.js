/*! Copyright (c) 2026 Vicky Prasad Mahato, https://abvicky.in. All rights reserved. Not to be used for commercial purposes without written consent. */
// Lets Orbit open without internet. vite.config.ts fills in the version and the list of files at each build.
// It keeps only the app's own files. Tasks, brands and people are never saved here.
const NAME = 'orbit-__VERSION__', FILES = __FILES__;
self.addEventListener('install', (e) => {
  // Files in /assets have their contents in their name, so a copy the browser already holds is always right.
  e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: f.startsWith('/assets/') ? 'default' : 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // The version before this one stays, because a page that is still open may need its files.
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('orbit-') && k !== NAME).slice(0, -1).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const saved = (what) => caches.open(NAME).then((c) => c.match(what, { ignoreVary: true })).then((r) => r ?? caches.match(what, { ignoreVary: true }));
/** The newest page when there is internet, the saved one when there is none or it takes over 3 seconds. */
async function page(url) {
  const net = fetch(url, { cache: 'no-cache' }), old = await saved('/'); if (!old) return net;
  const slow = new Promise((ok) => setTimeout(() => ok(old), 3000));
  return Promise.race([net.then((r) => r.ok ? r : old, () => old), slow]);
}
self.addEventListener('fetch', (e) => {
  const { request: r } = e, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/__/')) return;
  if (r.mode === 'navigate') e.respondWith(page(u.href));
  else if (u.pathname.startsWith('/assets/') || FILES.includes(u.pathname)) e.respondWith(saved(u.pathname).then((x) => x ?? fetch(r)));
});
