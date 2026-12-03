// src/services/categories.service.ts
import {
  collection,
  doc,
  getDocs,
  getDocsFromCache,
  query,
  where,
  limit,
  writeBatch,
  addDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import type { Categorie } from '@/types/todo';
import { CATEGORIES_PAR_DEFAUT } from '@/constants/constants_categories';

// ---------- Catégories par défaut ----------
// Définies dans src/constants/constants_categories.ts (partagées avec les scripts seed).
export { CATEGORIES_PAR_DEFAUT };

/**
 * Crée les catégories par défaut d'un utilisateur.
 * IDs fixes (`{uid}_{slug}`) => pas de doublons si l'appel est répété.
 * Utilisé lorsque le compte ne possède encore aucune catégorie.
 */
export function ajouterCategoriesParDefaut(batch: ReturnType<typeof writeBatch>, uid: string) {
  for (const c of CATEGORIES_PAR_DEFAUT) {
    batch.set(doc(db, 'categories', `${uid}_${c.slug}`), {
      userId: uid,
      libelle: c.libelle,
      ordre: c.ordre,
    });
  }
}

// ---------- Lecture ----------
/** `depuisCache` : lecture du cache local uniquement, sans créer les catégories par défaut. */
export async function getCategories(uid: string, depuisCache = false): Promise<Categorie[]> {
  const categoriesQuery = query(collection(db, 'categories'), where('userId', '==', uid));
  let snap = await (depuisCache ? getDocsFromCache(categoriesQuery) : getDocs(categoriesQuery));
  // Les anciens comptes n'ont pas forcément de catégories personnelles.
  // Initialiser avant de retourner la liste évite une course avec le profil.
  if (snap.empty && !depuisCache) {
    const batch = writeBatch(db);
    ajouterCategoriesParDefaut(batch, uid);
    await batch.commit();
    snap = await getDocs(categoriesQuery);
  }
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Categorie, 'id'>) }))
    .sort((a, b) => (a.ordre ?? 999) - (b.ordre ?? 999) || a.libelle.localeCompare(b.libelle));
}

// ---------- Ajout d'une catégorie personnalisée ----------
export async function ajouterCategorie(uid: string, libelle: string, ordre: number) {
  const ref = await addDoc(collection(db, 'categories'), {
    userId: uid,
    libelle: libelle.trim(),
    ordre,
  });
  return ref.id;
}

// ---------- Renommage ----------
// Le libellé est copié dans chaque tâche (categorieLibelle) : il faut aussi les mettre à jour.
export async function renommerCategorie(uid: string, categorieId: string, libelle: string) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'categories', categorieId), { libelle: libelle.trim() });

  const taches = await getDocs(
    query(
      collection(db, 'taches'),
      where('userId', '==', uid),
      where('categorieId', '==', categorieId)
    )
  );
  taches.forEach((t) => batch.update(t.ref, { categorieLibelle: libelle.trim() }));

  await batch.commit(); // limite : 500 opérations par batch
}

// ---------- Suppression ----------
// Pas de clé étrangère en Firestore : on vérifie nous-mêmes qu'aucune tâche n'utilise la catégorie.
export async function supprimerCategorie(uid: string, categorieId: string) {
  const utilisee = await getDocs(
    query(
      collection(db, 'taches'),
      where('userId', '==', uid),
      where('categorieId', '==', categorieId),
      limit(1)
    )
  );
  if (!utilisee.empty) {
    throw new Error('Catégorie utilisée par des tâches : réaffectez-les avant de la supprimer.');
  }
  await deleteDoc(doc(db, 'categories', categorieId));
}
