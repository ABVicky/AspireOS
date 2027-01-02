// Installing Orbit like a normal app, and noticing when a newer version has been published.
import { useSyncExternalStore } from 'react';

interface Ask extends Event { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
/** ask: the browser can install it now. ios, mac: done by hand in Safari. other: the browser has to offer it. */
export type Install = 'installed' | 'ask' | 'ios' | 'mac' | 'other';
/** What to tell someone in each case. */
export const HOW: Record<Install, string> = {
  installed: 'Orbit is installed on this device.', ask: 'Opens in its own window, with its own icon.',
  ios: 'In Safari, press Share, then "Add to Home Screen".', mac: 'In Safari, open the File menu and choose "Add to Dock".',
  other: 'Open Orbit in Chrome or Edge and choose Install in the address bar or the browser menu.',
};
let asked: Ask | null = null, done = false, fresh = false; const users = new Set<() => void>(), tell = () => users.forEach((f) => f());
const own = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const way = (): Install => {
  if (done || own()) return 'installed'; if (asked) return 'ask'; const a = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(a) || (/Macintosh/.test(a) && navigator.maxTouchPoints > 1)) return 'ios';
  return /Macintosh.*Safari/.test(a) && !/Chrome|Chromium|Edg|Firefox/.test(a) ? 'mac' : 'other';
};
const watch = (f: () => void) => { users.add(f); return () => { users.delete(f); }; };
export const useInstall = () => useSyncExternalStore(watch, way);
/** True once a newer version is saved and this page is still the old one. */
export const useFresh = () => useSyncExternalStore(watch, () => fresh);
export async function install() { const a = asked; if (!a) return; await a.prompt(); await a.userChoice; asked = null; tell(); }

export function startPwa() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); asked = e as Ask; tell(); });
  addEventListener('appinstalled', () => { done = true; asked = null; tell(); });
  if (!import.meta.env.PROD) return;
  const mine = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.getAttribute('src') ?? '';
  /** A file of this version is gone. If the site has a newer page, say so. */
  addEventListener('vite:preloadError', () => { if (navigator.onLine) void fetch('/', { cache: 'no-store' }).then((r) => r.ok ? r.text() : mine).then((t) => { if (!t.includes(mine)) { fresh = true; tell(); } }).catch(() => {}); });
  const compare = async () => { const names = (await caches.keys()).filter((k) => k.startsWith('orbit-')), page = await (await caches.open(names.at(-1)!)).match('/', { ignoreVary: true }); if (page && !(await page.text()).includes(mine)) { fresh = true; tell(); } };
  if (!('serviceWorker' in navigator)) return;
  const begin = async () => {
    const r = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }); let last = Date.now();
    navigator.serviceWorker.addEventListener('controllerchange', () => void compare().catch(() => {}));
    // An installed app can stay open for days, so it looks for a new version when someone comes back to it, at most every half hour.
    const look = () => { if (document.hidden || !navigator.onLine || Date.now() - last < 30 * 60_000) return; last = Date.now(); void r.update().catch(() => {}); };
    document.addEventListener('visibilitychange', look); setInterval(look, 60 * 60_000);
  };
  const go = () => void begin().catch((e) => console.warn('Offline opening is off:', e));
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}
