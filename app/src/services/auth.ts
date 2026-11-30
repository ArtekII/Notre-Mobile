import { shallowReadonly, shallowRef } from 'vue';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { UserProfile } from '@/types/todo';

const session = shallowRef(auth.currentUser);
export const currentUser = shallowReadonly(session);

type RegistrationProfile = Omit<UserProfile, 'createdAt'>;

interface Registration extends RegistrationProfile {
  password: string;
}

onAuthStateChanged(auth, (user) => {
  session.value = user;
});

// Keep names available for a retry if profile creation fails after account creation.
let pendingProfile: { uid: string; profile: RegistrationProfile } | null = null;

export async function register({ password, ...profile }: Registration) {
  const { user } = await createUserWithEmailAndPassword(auth, profile.email, password);
  pendingProfile = { uid: user.uid, profile };
  return user;
}

export async function login(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function logout() {
  await signOut(auth);
  pendingProfile = null;
}

export async function loadUserProfile(): Promise<UserProfile> {
  const user = auth.currentUser;
  if (!user) throw new Error('Une connexion est nécessaire.');

  const draft = pendingProfile?.uid === user.uid ? pendingProfile.profile : null;
  if (draft) {
    await updateProfile(user, { displayName: `${draft.prenom} ${draft.nom}`.trim() });
  }

  const profileRef = doc(db, 'users', user.uid);
  const initialProfile = draft
    ? draft
    : {
        nom: '',
        prenom: user.displayName || '',
        email: user.email || '',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };

  const profile = await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(profileRef);
    if (snapshot.exists()) return snapshot.data() as UserProfile;
    const newProfile = { ...initialProfile, createdAt: serverTimestamp() };
    transaction.set(profileRef, newProfile);
    return newProfile as UserProfile;
  });
  if (pendingProfile?.uid === user.uid) pendingProfile = null;
  return profile;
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
