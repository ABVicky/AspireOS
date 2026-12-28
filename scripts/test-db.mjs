// A separate local database for the tests. It starts empty, and stops when the tests end, so the demo is never slowed down or changed.
import { spawn } from 'node:child_process';
import { envWithJava } from './java.mjs';
export const PORTS = { DB_PORT: '8180', AUTH_PORT: '9199' };
export async function startTestDb() {
  const k = spawn('node_modules/.bin/firebase', ['emulators:start', '--only', 'auth,firestore', '--project', 'demo-tests', '--config', 'firebase.test.json'], { env: envWithJava(), stdio: ['ignore', 'pipe', 'pipe'] }); let out = '', over = false; const gone = new Promise((ok) => k.on('exit', () => { over = true; ok(); })); for (const s of [k.stdout, k.stderr]) s.on('data', (d) => { out += d; });
  const stop = async () => { if (!over) k.kill('SIGINT'); await gone; }; process.on('SIGINT', () => stop().then(() => process.exit(130))); process.on('SIGTERM', () => stop().then(() => process.exit(143)));
  for (let i = 0; i < 90 && !over; i++) { if (out.includes('All emulators ready')) return stop; await new Promise((r) => setTimeout(r, 500)); }
  await stop(); throw new Error(`The test database did not start.\n${out.slice(-900)}`);
}
