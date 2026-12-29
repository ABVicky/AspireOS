import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
// Firebase and React rarely change, so phones keep them saved between updates of the app.
const groups = [{ name: 'firebase', test: /node_modules\/(@firebase|firebase|idb)\// }, { name: 'react', test: /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\// }];
export default defineConfig({ plugins: [react()], server: { port: 5173, strictPort: true }, build: { chunkSizeWarningLimit: 700, rolldownOptions: { output: { postBanner: '/*! Copyright (c) 2026 Vicky Prasad Mahato, https://abvicky.in. All rights reserved. Not to be used for commercial purposes without written consent. */', codeSplitting: { groups } } } } });
