// Buttons must never stay dead until the page is refreshed: on a stuck connection, after a dialog closes by itself, or under something in front of them.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const U = process.env.APP ?? 'http://127.0.0.1:5173', DB = process.env.DB_PORT ?? '8080'; const b = await chromium.launch({ channel: 'chrome' }); const errors = []; let failed = 0;
const as = async (who, motion = 'reduce') => { const c = await b.newContext({ viewport: { width: 1366, height: 950 }, reducedMotion: motion }); const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`)); await p.goto(U); await p.getByRole('button', { name: new RegExp(who) }).click(); await p.locator('.shell').waitFor(); await p.waitForTimeout(500); const l = p.getByRole('button', { name: /^(Decide later|Later)$/ }); while (await l.count()) { await l.first().click(); await p.waitForTimeout(100); } return p; };
const check = async (name, f) => { const t = Date.now(); try { await f(); console.log('ok ', name, `(${((Date.now() - t) / 1000).toFixed(1)}s)`); } catch (e) { failed++; console.log('FAILED', name, `(${((Date.now() - t) / 1000).toFixed(1)}s)`, e.message.slice(0, 400)); } };
/** The connection looks fine but nothing gets through on it any more, as after a laptop sleeps or changes Wi-Fi. With `all`, new connections fail too. */
const stick = async (p, all) => { const old = new Set(); let on = false, off = false; const sid = (u) => new URL(u).searchParams.get('SID');
  p.on('request', (r) => { const s = r.url().includes(`:${DB}/`) && sid(r.url()); if (s && !on) old.add(s); });
  await p.route((u) => u.port === DB, (r) => { const s = sid(r.request().url()); if (!off && on && (all || old.has(s))) return; return r.continue().catch(() => {}); });
  return { start: () => { on = true; }, end: () => { off = true; } }; };
const quick = async (p, words) => { const f = p.locator('form.quick').getByRole('textbox'); await f.fill(words); await f.press('Enter'); };
try {
  await Promise.all([
    check('a stuck connection is replaced, and the change is saved without a refresh', async () => {
      const p = await as('Vivek'), line = await stick(p); await p.goto(`${U}/`); await p.locator('form.quick').waitFor(); await p.waitForTimeout(1500); await quick(p, 'Before it sticks'); await p.getByText('Before it sticks').first().waitFor(); await p.waitForTimeout(800);
      line.start(); const t = Date.now(); await quick(p, 'While it is stuck'); await p.waitForFunction(() => !document.querySelector('form.quick input').value, null, { timeout: 60000 }); const took = (Date.now() - t) / 1000; assert.ok(took < 12, `took ${took} seconds`);
      assert.equal(await p.getByText(/Still saving/).count(), 0); await quick(p, 'And one more'); await p.waitForFunction(() => !document.querySelector('form.quick input').value, null, { timeout: 4000 }); await p.reload(); for (const x of ['While it is stuck', 'And one more']) await p.getByText(x).first().waitFor();
    }),
    check('with no connection at all, the button works again and says what is happening', async () => {
      const p = await as('Sameer'), line = await stick(p, true); await p.goto(`${U}/projects/bloom`); await p.locator('.board .task').first().waitFor(); await p.waitForTimeout(1500); line.start();
      await p.getByRole('button', { name: 'Add task' }).first().click(); const d = p.getByRole('dialog'); await d.getByLabel('Task', { exact: true }).fill('Saved on a bad line'); await d.getByLabel('Due date').fill('2030-01-05'); await d.getByLabel('Who').selectOption({ label: 'Harsh Patel' }); await d.getByRole('button', { name: 'Add task' }).click();
      await p.waitForTimeout(17000); assert.equal(await p.locator('dialog button[type=submit][disabled]').count(), 0, 'the button is still switched off after 17 seconds'); await p.getByText(/Still saving/).first().waitFor();
      line.end(); await p.locator('.note', { hasText: 'Task given to Harsh Patel' }).waitFor({ timeout: 40000 }); await p.reload(); await p.locator('.board .task', { hasText: 'Saved on a bad line' }).waitFor(); assert.equal(await p.locator('.board .task', { hasText: 'Saved on a bad line' }).count(), 1);
    }),
    check('a slow connection that still works is left alone, so nothing is sent twice', async () => {
      const p = await as('Sameer'); await p.goto(`${U}/projects/saffron`); const box = p.locator('.month'); await box.getByRole('button', { name: 'Next month' }).click(); await box.getByText('0 of 22 done').waitFor(); await box.getByRole('button', { name: 'Plan 22 more' }).click(); const d = p.getByRole('dialog', { name: 'Plan the month' });
      await p.route((u) => u.port === DB && u.pathname.includes('/Write/'), async (r) => { if (r.request().method() === 'POST') await new Promise((ok) => setTimeout(ok, 700)); await r.continue().catch(() => {}); });
      await d.getByRole('button', { name: 'Add 22 tasks' }).click(); await d.waitFor({ state: 'detached', timeout: 20000 }); await p.locator('.note', { hasText: '22 tasks added' }).waitFor({ timeout: 40000 }); assert.equal(await p.locator('.note.bad').count(), 0); await box.getByRole('button', { name: /^Plan \d+ more/ }).waitFor({ state: 'detached' });
    }),
    check('a dialog the browser closed by itself can be opened again', async () => {
      const p = await as('Divya'); await p.goto(`${U}/tasks`); const open = p.getByRole('button', { name: 'Add task' }).first(); await open.click(); await p.locator('dialog[open]').waitFor(); await p.evaluate(() => document.querySelector('dialog[open]').close()); await p.waitForTimeout(300); await open.click(); await p.locator('dialog[open]').waitFor({ timeout: 3000 });
    }),
    check('New Year: nothing under the boy or his words is blocked', async () => {
      const p = await as('Zoya', 'no-preference'); if (!await p.locator('.ny-note').count()) return; await p.locator('.ny-boy').waitFor(); const seen = new Set();
      for (let i = 0; i < 24; i++) { for (const x of await p.evaluate(() => { const out = []; for (const q of ['.ny-boy > svg', '.ny-say']) { const el = document.querySelector(q); if (!el) continue; const r = el.getBoundingClientRect(); for (const [fx, fy] of [[.5, .5], [.3, .7], [.95, .3], [.1, .5]]) { const hit = document.elementFromPoint(Math.min(innerWidth - 2, r.left + r.width * fx), r.top + r.height * fy); if (hit?.closest('.ny-boy') && !(hit.closest('.ny-say button') && getComputedStyle(el).visibility === 'visible')) out.push(`${q} at opacity ${getComputedStyle(el).opacity === '0' ? 0 : 1}`); } } return out; })) seen.add(x); await p.waitForTimeout(250); }
      assert.deepEqual([...seen], []);
    }),
  ]);
  await check('no page errors', async () => assert.deepEqual(errors, []));
} finally { await b.close(); process.exitCode = failed ? 1 : 0; }
