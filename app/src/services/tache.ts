// src/services/taches.service.ts
import {
  collection,
  doc,
  getDocs,
  getDoc,
  query,
  where,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import type {
  PeriodeId,
  Tache,
  NouvelleTache,
  NouvelleOccurrence,
  NouvelleStatsJour,
} from '@/types/todo';

/** Ce que l'utilisateur saisit dans le formulaire */
export interface TacheForm {
  libelle: string;
  description: string | null;
  valeur: number;
  periodeId: PeriodeId;
  categorieId: string | null;
  categorieLibelle: string | null;
  dateEcheance: string | null; // 'YYYY-MM-DD', obligatoire pour 'ponctuelle'
}

// ---------- Dates ----------
const pad = (n: number) => String(n).padStart(2, '0');

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Le jour actuel ('YYYY-MM-DD') dans le fuseau de l'utilisateur */
export function jourDansFuseau(timezone: string): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: timezone });
}

/** Premier jour de la période qui contient `jour` (règle : "mensuel = le 1er") */
export function premierJourPeriode(
  periodeId: PeriodeId,
  jour: string,
  dateEcheance: string | null
): string {
  const [y, m, d] = jour.split('-').map(Number);
  switch (periodeId) {
    case 'ponctuelle':
      return dateEcheance ?? jour;
    case 'journaliere':
      return jour;
    case 'hebdomadaire': {
      const dt = new Date(y, m - 1, d);
      dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7)); // retour au lundi
      return toISODate(dt);
    }
    case 'mensuelle':
      return `${y}-${pad(m)}-01`;
    case 'annuelle':
      return `${y}-01-01`;
  }
}

// ---------- Lecture ----------
export async function getTachesActives(userId: string): Promise<Tache[]> {
  const snap = await getDocs(
    query(collection(db, 'taches'), where('userId', '==', userId), where('actif', '==', true))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as NouvelleTache & { createdAt: Timestamp }) }));
}

// ---------- Création ----------
/**
 * Crée en UNE transaction :
 *  1. la tâche
 *  2. sa première occurrence (période en cours)
 *  3. la mise à jour de stats_jour (tâches journalières uniquement)
 */
export async function creerTache(
  userId: string,
  timezone: string,
  form: TacheForm,
  remplacerId?: string
): Promise<Tache> {
  const jour = jourDansFuseau(timezone);
  const datePeriode = premierJourPeriode(form.periodeId, jour, form.dateEcheance);

  const tacheRef = doc(collection(db, 'taches')); // ID automatique
  const occRef = doc(db, 'occurrences', `${tacheRef.id}_${datePeriode}`);
  const statsRef = doc(db, 'stats_jour', `${userId}_${datePeriode}`);
  const journaliere = form.periodeId === 'journaliere';

  const nouvelleTache: NouvelleTache = {
    userId,
    periodeId: form.periodeId,
    categorieId: form.categorieId,
    categorieLibelle: form.categorieLibelle,
    libelle: form.libelle.trim(),
    description: form.description,
    valeur: form.valeur,
    dateEcheance: form.dateEcheance,
    actif: true,
    streakActuel: 0,
    meilleurStreak: 0,
    derniereCompletion: null,
  };

  const occurrence: NouvelleOccurrence = {
    userId,
    tacheId: tacheRef.id,
    libelle: nouvelleTache.libelle,
    periodeId: form.periodeId,
    categorieId: form.categorieId,
    valeur: form.valeur,
    datePeriode,
    dateDebut: null,
    dateCompletion: null,
    dureeMinutes: null,
    complete: false,
    valeurRealisee:0
  };

  await runTransaction(db, async (tx) => {
    // Toutes les lectures AVANT les écritures
    const ancienneRef = remplacerId ? doc(db, 'taches', remplacerId) : null;
    const ancienne = ancienneRef ? await tx.get(ancienneRef) : null;
    if (ancienneRef && (!ancienne?.exists() || ancienne.data().userId !== userId || ancienne.data().remplaceePar)) {
      throw new Error('Cette version ne peut plus être modifiée.');
    }
    const statsSnap = journaliere ? await tx.get(statsRef) : null;
    if (ancienneRef) tx.update(ancienneRef, { actif: false, remplaceePar: tacheRef.id });

    tx.set(tacheRef, { ...nouvelleTache, createdAt: serverTimestamp() });
    tx.set(occRef, occurrence);

    if (journaliere) {
      const s: NouvelleStatsJour = (statsSnap?.data() as NouvelleStatsJour | undefined) ?? {
        userId,
        jour: datePeriode,
        total: 0,
        terminees: 0,
        taux: 0,
        valeurTotale: 0,
        valeurTerminee: 0,
      };
      const total = s.total + 1;
      tx.set(statsRef, {
        ...s,
        total,
        valeurTotale: s.valeurTotale + form.valeur,
        taux: Math.round((100 * s.terminees) / total),
      });
    }
  });

  // Objet pour l'affichage local (createdAt approximatif jusqu'au prochain chargement)
  return { id: tacheRef.id, ...nouvelleTache, createdAt: Timestamp.now() };
}
/** Désactivation logique : conserver la tâche et tout son historique. */
export async function desactiverTache(userId: string, tacheId: string): Promise<void> {
  const ref = doc(db, 'taches', tacheId);
  await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data().userId !== userId) {
      throw new Error('Tâche inaccessible.');
    }
    tx.update(ref, { actif: false });
  });
}

export async function getTache(userId: string, id: string): Promise<Tache> {
  const snap = await getDoc(doc(db, 'taches', id));
  if (!snap.exists() || snap.data().userId !== userId) throw new Error('Tâche inaccessible.');
  return { id: snap.id, ...snap.data() } as Tache;
}
export async function getToutesTaches(userId: string): Promise<Tache[]> {
  const snap = await getDocs(query(collection(db, 'taches'), where('userId', '==', userId)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Tache));
}
export async function reactiverTache(userId: string, id: string): Promise<void> {
  const ref = doc(db, 'taches', id);
  await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data().userId !== userId || snap.data().remplaceePar) {
      throw new Error('Cette version ne peut pas être réactivée.');
    }
    tx.update(ref, { actif: true });
  });
}
