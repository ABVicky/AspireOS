import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
// Firebase and React rarely change, so phones keep them saved between updates of the app.
const groups = [{ name: 'firebase', test: /node_modules\/(@firebase|firebase|idb)\// }, { name: 'react', test: /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\// }];
/** Writes sw.js: the list of every file in this build, and a version that changes whenever one of them does. */
const offline = (): Plugin => ({
  name: 'orbit-offline', apply: 'build', enforce: 'post',
  generateBundle: { order: 'post', handler(_, bundle) {
    const h = createHash('sha256'), built = Object.values(bundle).filter((f) => f.fileName !== 'index.html' && !f.fileName.endsWith('.map')).sort((a, b) => a.fileName.localeCompare(b.fileName)), own = readdirSync('public').filter((f) => !f.startsWith('.')).sort();
    for (const f of [...built, bundle['index.html']]) h.update(f.fileName).update(f.type === 'chunk' ? f.code : f.source); for (const f of own) h.update(readFileSync(`public/${f}`));
    const code = readFileSync('scripts/sw.js', 'utf8'); h.update(code);
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: code.replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(['/', ...built.map((f) => `/${f.fileName}`), ...own.map((f) => `/${f}`)])) });
  } },
});
export default defineConfig({ plugins: [react(), offline()], server: { port: 5173, strictPort: true }, build: { chunkSizeWarningLimit: 700, rolldownOptions: { output: { postBanner: '/*! Copyright (c) 2026 Vicky Prasad Mahato, https://abvicky.in. All rights reserved. Not to be used for commercial purposes without written consent. */', codeSplitting: { groups } } } } });
