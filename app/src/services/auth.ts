import { shallowReadonly, shallowRef } from 'vue';
import type { User } from 'firebase/auth';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, getDocFromCache, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';
import { CATEGORIES_PAR_DEFAUT } from '@/constants/constants_categories';
import type { UserProfile } from '@/types/todo';

const session = shallowRef(auth.currentUser);
export const currentUser = shallowReadonly(session);

type RegistrationProfile = Omit<UserProfile, 'createdAt'>;

interface Registration extends RegistrationProfile {
  password: string;
}

type ProfilInitial = Omit<UserProfile, 'createdAt'>;

// Le profil change très peu : on le garde en mémoire pour éviter une lecture
// Firestore à chaque entrée dans une vue.
const cache = shallowRef<{ uid: string; profile: UserProfile } | null>(null);
let enCours: { uid: string; promesse: Promise<UserProfile> } | null = null;

onAuthStateChanged(auth, (user) => {
  session.value = user;
  // Changement de compte ou déconnexion : le profil en cache n'est plus valable.
  if (!user || cache.value?.uid !== user.uid) {
    cache.value = null;
    enCours = null;
  }
});

// Keep names available for a retry if profile creation fails after account creation.
let pendingProfile: { uid: string; profile: RegistrationProfile } | null = null;

export async function register({ password, ...profile }: Registration) {
  const { user } = await createUserWithEmailAndPassword(auth, profile.email, password);
  pendingProfile = { uid: user.uid, profile };
  cache.value = null;
  enCours = null;
  return user;
}

export async function login(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function logout() {
  await signOut(auth);
  pendingProfile = null;
  cache.value = null;
  enCours = null;
}

async function chargerProfil(user: User, uid: string): Promise<UserProfile> {
  const profileRef = doc(db, 'users', uid);
  const draft = pendingProfile?.uid === uid ? pendingProfile.profile : null;

  // Lecture simple : une transaction coûte plusieurs allers-retours réseau.
  const snapshot = await getDoc(profileRef);
  if (snapshot.exists()) {
    if (draft) {
      await updateProfile(user, { displayName: `${draft.prenom} ${draft.nom}`.trim() });
      pendingProfile = null;
    }
    return snapshot.data() as UserProfile;
  }

  // Première connexion seulement : la transaction évite deux créations concurrentes.
  if (draft) {
    await updateProfile(user, { displayName: `${draft.prenom} ${draft.nom}`.trim() });
  }

  const initial: ProfilInitial = draft ?? {
    nom: '',
    prenom: user.displayName || '',
    email: user.email || '',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };

  const profile = await runTransaction(db, async (transaction) => {
    const fresh = await transaction.get(profileRef);
    if (fresh.exists()) return fresh.data() as UserProfile;
    const nouveau = { ...initial, createdAt: serverTimestamp() } as UserProfile;
    transaction.set(profileRef, nouveau);

    // Catégories par défaut avec userId : elles sont ainsi visibles par le filtre
    // de getCategories(uid) et autorisées par les règles Firestore.
    for (const c of CATEGORIES_PAR_DEFAUT) {
      transaction.set(doc(db, 'categories', `${uid}_${c.slug}`), {
        userId: uid,
        libelle: c.libelle,
        ordre: c.ordre,
      });
    }
    return nouveau;
  });

  if (pendingProfile?.uid === uid) pendingProfile = null;
  return profile;
}

/**
 * Profil de l'utilisateur connecté, mis en cache pour la session.
 * Les appels simultanés partagent la même lecture réseau.
 */
/**
 * Profil sans attendre le réseau : mémoire de la session, sinon cache local
 * Firestore. null si aucun des deux ne l'a encore (premier lancement).
 */
export async function lireProfilEnCache(): Promise<UserProfile | null> {
  const user = auth.currentUser;
  if (!user) return null;
  if (cache.value?.uid === user.uid) return cache.value.profile;
  try {
    const snap = await getDocFromCache(doc(db, 'users', user.uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch {
    return null; // absent du cache
  }
}

export function loadUserProfile(): Promise<UserProfile> {
  const user = auth.currentUser;
  if (!user) return Promise.reject(new Error('Une connexion est nécessaire.'));

  const uid = user.uid;
  const cached = cache.value;
  if (cached?.uid === uid) return Promise.resolve(cached.profile);
  if (enCours?.uid === uid) return enCours.promesse;

  const promesse = chargerProfil(user, uid)
    .then((profile) => {
      if (auth.currentUser?.uid === uid) cache.value = { uid, profile };
      return profile;
    })
    .finally(() => {
      if (enCours?.promesse === promesse) enCours = null;
    });

  enCours = { uid, promesse };
  return promesse;
}

export function authErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : '';

  const messages: Record<string, string> = {
    'auth/invalid-email': 'Veuillez saisir une adresse e-mail valide.',
    'auth/email-already-in-use': 'Cette adresse e-mail possède déjà un compte. Connectez-vous.',
    'auth/invalid-credential': 'Adresse e-mail ou mot de passe incorrect.',
    'auth/user-not-found': 'Adresse e-mail ou mot de passe incorrect.',
    'auth/wrong-password': 'Adresse e-mail ou mot de passe incorrect.',
    'auth/user-disabled': 'Ce compte est désactivé.',
    'auth/weak-password': 'Le mot de passe doit contenir au moins 6 caractères.',
    'auth/password-does-not-meet-requirements': 'Le mot de passe ne respecte pas les exigences du compte.',
    'auth/too-many-requests': 'Trop de tentatives. Veuillez réessayer plus tard.',
    'auth/network-request-failed': 'Connexion impossible. Vérifiez votre accès à Internet.',
    'auth/operation-not-allowed': 'La connexion par e-mail est momentanément indisponible.',
  };

  return messages[code] || 'Une erreur est survenue. Veuillez réessayer.';
}
