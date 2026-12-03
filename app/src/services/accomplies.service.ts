import { collection, getDocs, query, where, Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import { jourSuivant, minuitDansFuseau } from './suivi';
import type { NouvelleOccurrence, PeriodeId } from '@/types/todo';

export interface Accomplie {
  id: string;
  tacheId: string;
  libelle: string;
  periodeId: PeriodeId;
  categorieLibelle: string | null;
  valeurRealisee: number;
  valeurObjectif: number;
  datePeriode: string; // 'YYYY-MM-DD' : début de la période (ou échéance)
  dateCompletion: Date | null;
  dureeMinutes: number | null;
}

/**
 * Occurrences terminées pendant le jour `jourIso` ('YYYY-MM-DD').
 * Les bornes du jour sont calculées dans le fuseau du profil, comme le reste de l'app.
 */
export async function getAccompliesLe(
  uid: string,
  jourIso: string,
  timezone: string,
  categories: Record<string, string> = {}
): Promise<Accomplie[]> {
  const debut = minuitDansFuseau(jourIso, timezone);
  const fin = minuitDansFuseau(jourSuivant(jourIso), timezone);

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
      datePeriode: o.datePeriode,
      dateCompletion: o.dateCompletion?.toDate?.() ?? null,
      dureeMinutes: typeof o.dureeMinutes === 'number' ? o.dureeMinutes : null,
    };
  });
}
