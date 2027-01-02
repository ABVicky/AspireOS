// Runs the screen tests side by side. Starts its own database (see test-db.mjs), so the demo can be on or off. Each group gets its own copy of the sample
// data and its own port, so the tests cannot disturb each other, or what you see in the demo.
// To run only some: npm run test:screens -- tasks home
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { PORTS, startTestDb } from './test-db.mjs';
import { basename, extname, join, normalize } from 'node:path';
const GROUPS = [['workflow', 'settings', 'rewards', 'upload', 'fill'], ['review-flow', 'dashboard', 'phone', 'photo'], ['tasks', 'home', 'people', 'buttons', 'views'], ['work', 'motion', 'pwa', 'private', 'sidebar', 'trust', 'bulk']];
const only = process.argv.slice(2), extra = only.filter((x) => x.endsWith('.mjs')), names = only.filter((x) => !x.endsWith('.mjs'));
const groups = GROUPS.map((g) => g.filter((n) => !only.length || names.includes(n)).map((n) => `tests/${n}.e2e.mjs`)); extra.forEach((x, i) => groups[i % groups.length].push(x));
const run = (cmd, args, env) => new Promise((ok) => { let out = ''; const k = spawn(cmd, args, { env: { ...process.env, ...PORTS, ...env } }); k.stdout.on('data', (d) => { out += d; }); k.stderr.on('data', (d) => { out += d; }); k.on('exit', (code) => ok({ code, out })); });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
/** Serves a built copy. Any address that is not a file opens the app, except a missing file in /assets, as in firebase.json. */
const serve = (dir, port) => new Promise((ok, no) => { const s = createServer((q, r) => { let f = join(dir, normalize(new URL(q.url, 'http://x').pathname)); if (q.url.startsWith('/assets/') && !existsSync(f)) { r.statusCode = 404; return r.end(); } if (!existsSync(f) || !extname(f)) f = join(dir, 'index.html'); r.setHeader('Content-Type', TYPES[extname(f)] ?? 'application/octet-stream'); r.end(readFileSync(f)); }); s.on('error', no); s.listen(port, '127.0.0.1', () => ok(s)); });
let bad = 0; const home = mkdtempSync(join(tmpdir(), 'aspire-screens-')); const name = (i) => `demo-screens-${i + 1}`;
// Vite builds one at a time for a project; each takes well under a second.
for (const i of groups.keys()) { const m = await run('node_modules/.bin/vite', ['build', '--mode', 'demo', '--outDir', join(home, name(i)), '--emptyOutDir'], { VITE_FIREBASE_PROJECT_ID: name(i), VITE_DB_PORT: PORTS.DB_PORT, VITE_AUTH_PORT: PORTS.AUTH_PORT }); if (m.code) { console.log(m.out); process.exit(1); } }
const stop = await startTestDb();
const logins = await run('node', ['scripts/seed.mjs'], { SEED_PROJECT: 'demo-tests' }); if (logins.code) { console.log(logins.out); await stop(); process.exit(1); }
await Promise.all(groups.map(async (files, i) => {
  if (!files.length) return; const SEED_PROJECT = name(i), port = 5181 + i, APP = `http://127.0.0.1:${port}`; let web;
  try {
    web = await serve(join(home, SEED_PROJECT), port);
    for (const f of files) {
      const s = await run('node', ['scripts/seed.mjs'], { SEED_PROJECT }); if (s.code) throw new Error(s.out);
      const t0 = Date.now(), r = await run('node', [f], { APP, SITE: join(home, SEED_PROJECT) }), ok = (r.out.match(/^ok /gm) ?? []).length; if (r.code) bad++;
      console.log(`${r.code ? 'FAILED' : 'passed'}  ${basename(f)}  ${ok} checks, ${Math.round((Date.now() - t0) / 1000)}s`); const rest = r.out.split('\n').filter((l) => l && !l.startsWith('ok ')).join('\n'); if (rest) console.log(rest.slice(0, 900));
    }
  } catch (e) { bad++; console.log('FAILED', e.message); } finally { web?.close(); web?.closeAllConnections(); }
}));
await stop();
rmSync(home, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
