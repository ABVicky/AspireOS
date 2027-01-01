import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, disableNetwork, enableNetwork, getFirestore } from 'firebase/firestore';
const e = import.meta.env;
export const DEMO = e.VITE_DEMO === '1';
export const configured = Boolean(e.VITE_FIREBASE_API_KEY && e.VITE_FIREBASE_PROJECT_ID);
const app = initializeApp({ apiKey: e.VITE_FIREBASE_API_KEY || 'missing', projectId: e.VITE_FIREBASE_PROJECT_ID || 'missing', authDomain: e.VITE_FIREBASE_AUTH_DOMAIN, appId: e.VITE_FIREBASE_APP_ID });
// Email and password only. `getAuth` would also load the code for Google, phone and pop-up sign-in.
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
export const db = getFirestore(app);
if (DEMO) {
  connectAuthEmulator(auth, `http://127.0.0.1:${e.VITE_AUTH_PORT || 9099}`, { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', Number(e.VITE_DB_PORT || 8080));
}
let last = 0, heard = 0;
/** The database has just answered, so the connection works. */
export const alive = () => { heard = Date.now(); };
/** Opens a new connection to the database, as refreshing the page would. After a laptop sleeps or changes Wi-Fi, the old one can look fine while nothing gets through. Changes still waiting are sent on the new one.
 * Never while answers are still coming in: a change on its way would be sent twice, and the second one refused. */
export function reconnect() { const now = Date.now(); if (now - last < 15_000 || now - heard < 7000) return; last = now; void disableNetwork(db).then(() => enableNetwork(db)).catch((e) => console.warn('Could not reconnect:', e)); }
