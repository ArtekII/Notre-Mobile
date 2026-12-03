import { getApp, getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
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
/**
 * Cache local Firestore (IndexedDB) : les données déjà lues restent disponibles
 * au lancement suivant et hors ligne. useTodo les affiche immédiatement, puis
 * les met à jour depuis le serveur.
 * `typeof indexedDB` protège les tests SSR, qui n'ont pas de navigateur.
 */
const persistanceDisponible = typeof indexedDB !== 'undefined';

function creerFirestore(): Firestore {
  try {
    return initializeFirestore(firebaseApp, {
      localCache: persistanceDisponible
        ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
        : memoryLocalCache(),
    });
  } catch {
    // Déjà initialisé (rechargement à chaud de Vite) : on réutilise l'instance.
    return getFirestore(firebaseApp);
  }
}

export const db = creerFirestore();

if (import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

/** Conservé pour compatibilité : indique si le cache persistant est utilisé. */
export const persistanceActivee: Promise<boolean> = Promise.resolve(persistanceDisponible);
