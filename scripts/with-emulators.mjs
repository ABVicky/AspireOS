import { spawn } from 'node:child_process';
import { envWithJava } from './java.mjs';
const cmd = process.argv.slice(2).join(' ');
spawn('npx', ['firebase', 'emulators:exec', '--only', 'auth,firestore', '--project', 'demo-aspire', cmd], { stdio: 'inherit', env: envWithJava() })
  .on('exit', (c) => process.exit(c ?? 1));
