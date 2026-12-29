import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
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
