import { PORTS } from './test-db.mjs';
import { spawn } from 'node:child_process';
import { envWithJava } from './java.mjs';
const cmd = process.argv.slice(2).join(' ');
spawn('npx', ['firebase', 'emulators:exec', '--only', 'auth,firestore', '--project', 'demo-tests', '--config', 'firebase.test.json', cmd], { stdio: 'inherit', env: { ...envWithJava(), ...PORTS } })
  .on('exit', (c) => process.exit(c ?? 1));
