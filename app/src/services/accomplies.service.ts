import { collection, getDocs, query, where, Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import type { NouvelleOccurrence, PeriodeId } from '@/types/todo';

export interface Accomplie {
  id: string;
  tacheId: string;
  libelle: string;
  periodeId: PeriodeId;
  categorieLibelle: string | null;
  valeurRealisee: number;
  valeurObjectif: number;
}

// jourIso = 'YYYY-MM-DD' (jour dans le fuseau de l'utilisateur)
export async function getAccompliesLe(
  uid: string,
  jourIso: string,
  categories: Record<string, string> = {}
): Promise<Accomplie[]> {
  const [a, m, j] = jourIso.split('-').map(Number);
  const debut = new Date(a, m - 1, j, 0, 0, 0);
  const fin = new Date(a, m - 1, j + 1, 0, 0, 0);

  const snap = await getDocs(
    query(
      collection(db, 'occurrences'),
      where('userId', '==', uid),
      where('dateCompletion', '>=', Timestamp.fromDate(debut)),
      where('dateCompletion', '<', Timestamp.fromDate(fin))
    )
  );

  return snap.docs.map((d) => {
    const o = d.data() as NouvelleOccurrence;
    return {
      id: d.id,
      tacheId: o.tacheId,
      libelle: o.libelle,
      periodeId: o.periodeId,
      categorieLibelle: o.categorieId ? categories[o.categorieId] ?? null : null,
      valeurRealisee: o.valeurRealisee,
      valeurObjectif: o.valeur,
    };
  });
}