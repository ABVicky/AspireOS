// Orbit as an installed app: can be installed, opens without internet, and offers a new version. Runs inside npm run test:screens.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';
if (!process.env.SITE) { console.log('Run this with: npm run test:screens -- pwa'); process.exit(1); }
// Its own copy of the built site, so a "new version" can be published in the middle of the test.
const dir = mkdtempSync(join(tmpdir(), 'orbit-pwa-')), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }; cpSync(process.env.SITE, dir, { recursive: true });
const web = createServer((q, r) => { let f = join(dir, new URL(q.url, 'http://x').pathname); if (!extname(f) || !existsSync(f)) f = join(dir, 'index.html'); r.setHeader('Content-Type', T[extname(f)]); r.end(readFileSync(f)); }); await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
const U = `http://127.0.0.1:${web.address().port}`, shots = process.env.SHOTS, step = (t) => console.log('ok ', t), errors = []; const b = await chromium.launch({ channel: 'chrome' });
try {
  const c = await b.newContext({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' }), p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(U); const get = p.getByRole('button', { name: 'Install Orbit' }), offer = () => p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.askedToInstall = (window.askedToInstall ?? 0) + 1; }; e.userChoice = Promise.resolve({ outcome: 'dismissed' }); dispatchEvent(e); });
  await get.click(); await p.locator('.get-app').getByText(/Chrome or Edge|Add to Dock|Install in the/).waitFor(); await offer(); await get.click(); assert.equal(await p.evaluate(() => window.askedToInstall), 1); if (shots) await p.screenshot({ path: `${shots}/pwa-login.png` });
  await p.evaluate(() => dispatchEvent(new Event('appinstalled'))); await get.waitFor({ state: 'detached' }); await p.reload(); await get.waitFor(); step('the login screen has an Install button, which goes once it is installed');
  const ph = await b.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' }), i = await ph.newPage(); await i.goto(U); await i.getByRole('button', { name: 'Install Orbit' }).tap(); await i.getByText('press Share, then "Add to Home Screen"').waitFor(); await i.setViewportSize({ width: 320, height: 700 }); assert.ok(await i.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await i.setViewportSize({ width: 375, height: 812 }); await i.waitForTimeout(700); if (shots) await i.screenshot({ path: `${shots}/pwa-login-phone.png` }); await ph.close(); step('on an iPhone it says how');
  await p.getByRole('button', { name: /Zoya/ }).click(); await p.locator('.shell').waitFor();
  const cdp = await c.newCDPSession(p), m = await cdp.send('Page.getAppManifest'); assert.deepEqual(m.errors, []); const d = JSON.parse(m.data); for (const i of d.icons) assert.ok(existsSync(join(dir, i.src)), i.src);
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller); assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.filter((e) => e.errorId !== 'in-incognito'), []); step('Chrome says it can be installed');
  const kept = await p.evaluate(async () => { const l = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) l.push(new URL(r.url).pathname); return l; }); assert.ok(kept.includes('/') && kept.length > 15); assert.deepEqual(kept.filter((x) => x !== '/' && !/^\/(assets\/|orbit|aspire\.png|manifest)/.test(x)), []); step('only the app\'s own files are kept on the device, no work data');
  assert.equal(await p.locator('.offline').count(), 0, 'the first visit is not an update');

  await p.getByRole('link', { name: 'Settings', exact: true }).click(); const row = p.locator('.choices li', { hasText: 'Orbit app' }); await row.waitFor();
  await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.askedToInstall = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
  if (shots) await p.screenshot({ path: `${shots}/pwa-settings.png` }); await row.getByRole('button', { name: 'Install' }).click(); assert.equal(await p.evaluate(() => window.askedToInstall), true); await p.evaluate(() => dispatchEvent(new Event('appinstalled'))); await row.getByText('Orbit is installed on this device.').waitFor(); step('Settings has an Install button, and says so once it is installed');

  await c.setOffline(true); await p.goto(`${U}/tasks`); await p.getByRole('heading', { name: 'You are offline' }).waitFor(); if (shots) await p.screenshot({ path: `${shots}/pwa-offline.png` }); assert.equal(await p.getByText("You do not have access yet").count(), 0); step('opened without internet, it says so and not "no access"');
  await c.setOffline(false); await p.locator('.shell').waitFor(); assert.equal(new URL(p.url()).pathname, '/tasks'); await p.locator('main h1').waitFor(); step('it carries on by itself, on the same page, when the internet is back');

  // A new version: the main file gets a new name, as it does in a real build.
  const old = readFileSync(join(dir, 'index.html'), 'utf8').match(/assets\/(index-[^"]+\.js)/)[1], next = 'index-newer.js'; const swap = (f) => writeFileSync(join(dir, f), readFileSync(join(dir, f), 'utf8').replaceAll(old, next)); renameSync(join(dir, 'assets', old), join(dir, 'assets', next)); for (const f of ['index.html', ...readdirSync(join(dir, 'assets')).filter((x) => x.endsWith('.js')).map((x) => `assets/${x}`), 'sw.js']) swap(f); writeFileSync(join(dir, 'sw.js'), readFileSync(join(dir, 'sw.js'), 'utf8').replace(/orbit-[0-9a-f]{12}/, 'orbit-000000000002'));
  await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }); const note = p.getByText('A new version of Orbit is ready.'); await note.waitFor(); if (shots) await p.screenshot({ path: `${shots}/pwa-new.png` });
  assert.equal(await p.evaluate(async (f) => (await fetch(`/assets/${f}`)).headers.get('content-type'), old), 'text/javascript', 'the open page can still load its old files'); step('an open page is told about a new version and keeps working');
  await p.getByRole('button', { name: 'Refresh now' }).click(); await p.waitForFunction((f) => document.querySelector('script[type=module]').src.includes(f), next); await p.locator('.shell').waitFor(); await p.waitForTimeout(500); assert.equal(await note.count(), 0); step('refreshing opens the new version');
  await p.setViewportSize({ width: 320, height: 640 }); await p.goto(`${U}/settings`); await p.locator('.choices').waitFor(); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (shots) await p.screenshot({ path: `${shots}/pwa-phone.png`, fullPage: true }); step('fits a small phone');
  assert.deepEqual(errors, []); step('no page errors');
} catch (e) { console.error('FAILED', e.message); process.exitCode = 1; } finally { await b.close(); web.close(); web.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); }
