// src/services/periodes.service.ts
import { collection, getDocs, getDocsFromCache, orderBy, query } from 'firebase/firestore';
import { db } from './firebase';
import type { Periode } from '@/types/todo';

/**
 * Valeurs de secours si la collection `periodes` est vide ou inaccessible.
 * Idéalement, seedez la collection avec les mêmes documents (id = code).
 */
export const PERIODES_PAR_DEFAUT: Periode[] = [
  { id: 'ponctuelle', libelle: 'Ponctuelle (datée)', ordre: 1 },
  { id: 'journaliere', libelle: 'Journalière', ordre: 2 },
  { id: 'hebdomadaire', libelle: 'Hebdomadaire', ordre: 3 },
  { id: 'mensuelle', libelle: 'Mensuelle', ordre: 4 },
  { id: 'annuelle', libelle: 'Annuelle', ordre: 5 },
];

/** periodes/{code} : l'ID du document est le code (PeriodeId) */
export async function getPeriodes(depuisCache = false): Promise<Periode[]> {
  try {
    const q = query(collection(db, 'periodes'), orderBy('ordre'));
    const snap = await (depuisCache ? getDocsFromCache(q) : getDocs(q));
    if (snap.empty) return PERIODES_PAR_DEFAUT;
    return snap.docs.map((d) => ({ id: d.id as Periode['id'], ...(d.data() as Omit<Periode, 'id'>) }));
  } catch {
    return PERIODES_PAR_DEFAUT;
  }
}