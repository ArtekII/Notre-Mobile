import { getApp, getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  enableMultiTabIndexedDbPersistence,
  getFirestore,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const requiredSettings = {
  VITE_FIREBASE_API_KEY: firebaseConfig.apiKey,
  VITE_FIREBASE_AUTH_DOMAIN: firebaseConfig.authDomain,
  VITE_FIREBASE_PROJECT_ID: firebaseConfig.projectId,
  VITE_FIREBASE_APP_ID: firebaseConfig.appId,
};
const missingSettings = Object.entries(requiredSettings)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missingSettings.length) {
  throw new Error(`Configuration Firebase incomplète (${missingSettings.join(', ')}). Vérifiez app/.env.local, puis redémarrez Vite.`);
}

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);

if (import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

/**
 * Cache local Firestore : les données déjà lues sont disponibles immédiatement
 * (et hors ligne) au lieu d'attendre le premier aller-retour réseau.
 * À activer avant la première requête, donc ici au chargement du module.
 * `typeof indexedDB` protège les tests SSR, qui n'ont pas de navigateur.
 */
export const persistanceActivee: Promise<boolean> =
  typeof indexedDB !== 'undefined'
    ? enableMultiTabIndexedDbPersistence(db)
        .then(() => true)
        .catch((error) => {
          console.warn('[firebase] persistance locale indisponible :', error);
          return false;
        })
    : Promise.resolve(false);
