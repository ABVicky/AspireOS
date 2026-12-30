// Starts everything on this computer: local database, sample data, and the app.
// Nothing here touches a real Firebase project ("demo-" projects are local only).
import { spawn } from 'node:child_process';
import { existsSync, renameSync } from 'node:fs';
import { envWithJava } from './java.mjs';
const env = envWithJava();
const kids = [];
const run = (args) => { const k = spawn('npx', args, { stdio: 'inherit', env }); kids.push(k); return k; };
const stop = () => { kids.forEach((k) => k.kill('SIGINT')); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
// A saved demo in .demo-save (firebase emulators:export) is loaded once instead of fresh sample data, then kept as .demo-save-loaded.
const saved = existsSync('.demo-save');
run(['firebase', 'emulators:start', '--only', 'auth,firestore', '--project', 'demo-aspire', ...(saved ? ['--import', '.demo-save'] : [])]).on('exit', (c) => { stop(); process.exit(c ?? 0); });
for (let i = 0; ; i++) {
  try { await fetch('http://127.0.0.1:8080'); await fetch('http://127.0.0.1:9099'); break; }
  catch { if (i > 90) { console.error('The local database did not start.'); stop(); process.exit(1); } await new Promise((r) => setTimeout(r, 1000)); }
}
if (saved) { if (!existsSync('.demo-save-loaded')) renameSync('.demo-save', '.demo-save-loaded'); else renameSync('.demo-save', `.demo-save-loaded-${Date.now()}`); }
else { const { seed } = await import('./seed.mjs'); await seed(); const { seedRewards } = await import('./seed-rewards.mjs'); await seedRewards(); }
run(['vite', '--mode', 'demo', '--host', '127.0.0.1']);
