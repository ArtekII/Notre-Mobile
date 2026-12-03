// src/services/taches.service.ts
import {
  collection,
  doc,
  getDocs,
  getDocsFromCache,
  getDoc,
  query,
  where,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { debutOccurrence, dureeDepuis, estTerminee, majStreak, type StreakMaj } from './suivi';
import type {
  PeriodeId,
  Tache,
  NouvelleTache,
  NouvelleOccurrence,
  NouvelleStatsJour,
  Occurrence,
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
/** `depuisCache` : lecture du cache local uniquement (affichage immédiat au lancement). */
export async function getTachesActives(userId: string, depuisCache = false): Promise<Tache[]> {
  const q = query(collection(db, 'taches'), where('userId', '==', userId), where('actif', '==', true));
  const snap = await (depuisCache ? getDocsFromCache(q) : getDocs(q));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as NouvelleTache & { createdAt: Timestamp }) }));
}

// ---------- Création ----------
/**
 * Crée en UNE transaction :
 *  1. la tâche
 *  2. son occurrence de la période en cours
 *  3. la mise à jour de stats_jour (tâches journalières uniquement)
 *
 * Modification (`remplacerId`) : une nouvelle version remplace l'ancienne.
 *  - Même période en cours : la progression de l'occurrence en cours est
 *    reprise par la nouvelle version (l'ancienne occurrence est supprimée).
 *  - Journalière → journalière : la série (streak) est conservée.
 *  - stats_jour retire l'ancienne version du jour avant d'ajouter la nouvelle.
 */
export async function creerTache(
  userId: string,
  timezone: string,
  form: TacheForm,
  remplacerId?: string
): Promise<{ tache: Tache; occurrence: Occurrence }> {
  const jour = jourDansFuseau(timezone);
  const datePeriode = premierJourPeriode(form.periodeId, jour, form.dateEcheance);
  const maintenant = Timestamp.now();

  const tacheRef = doc(collection(db, 'taches')); // ID automatique
  const occRef = doc(db, 'occurrences', `${tacheRef.id}_${datePeriode}`);
  const statsRef = doc(db, 'stats_jour', `${userId}_${jour}`); // concerne les journalières
  const journaliere = form.periodeId === 'journaliere';

  const { nouvelleTache, occurrence } = await runTransaction(db, async (tx) => {
    // ----- Lectures (toutes AVANT les écritures) -----
    const ancienneRef = remplacerId ? doc(db, 'taches', remplacerId) : null;
    const ancienneSnap = ancienneRef ? await tx.get(ancienneRef) : null;
    const ancienne = ancienneSnap?.exists() ? (ancienneSnap.data() as NouvelleTache & { createdAt?: Timestamp }) : null;
    if (ancienneRef && (!ancienne || ancienne.userId !== userId || ancienne.remplaceePar)) {
      throw new Error('Cette version ne peut plus être modifiée.');
    }

    // Occurrence en cours de l'ancienne version
    const ancPeriode = ancienne ? premierJourPeriode(ancienne.periodeId, jour, ancienne.dateEcheance) : null;
    const ancOccRef = ancienne ? doc(db, 'occurrences', `${remplacerId}_${ancPeriode}`) : null;
    const ancOccSnap = ancOccRef ? await tx.get(ancOccRef) : null;
    const ancOcc = ancOccSnap?.exists() ? (ancOccSnap.data() as NouvelleOccurrence) : null;
    const ancJournaliere = ancienne?.periodeId === 'journaliere';

    // Reprise de la progression si la période en cours est la même
    const reprise =
      ancienne && ancOcc && ancienne.periodeId === form.periodeId && ancPeriode === datePeriode ? ancOcc : null;
    // L'ancienne occurrence disparaît si elle est reprise, ou si c'est une
    // journalière non terminée (elle fausserait les stats du jour).
    const supprimerAncOcc = !!ancOcc && (!!reprise || (ancJournaliere && !ancOcc.complete));
    const retirerDesStats = !!ancOcc && ancJournaliere && supprimerAncOcc;

    const statsSnap = journaliere || retirerDesStats ? await tx.get(statsRef) : null;

    // ----- Nouvelle occurrence -----
    const realisee = reprise?.valeurRealisee ?? 0;
    const etaitComplete = reprise?.complete ?? false;
    const complete = reprise ? estTerminee(form.valeur, realisee) : false;
    const debut = debutOccurrence(form.periodeId, datePeriode, ancienne?.createdAt ?? maintenant, timezone);

    const occurrence: NouvelleOccurrence = {
      userId,
      tacheId: tacheRef.id,
      libelle: form.libelle.trim(),
      periodeId: form.periodeId,
      categorieId: form.categorieId,
      valeur: form.valeur,
      datePeriode,
      dateDebut: reprise?.dateDebut ?? null,
      dateCompletion: complete ? (etaitComplete ? reprise?.dateCompletion ?? maintenant : maintenant) : null,
      dureeMinutes: complete
        ? etaitComplete
          ? reprise?.dureeMinutes ?? null
          : dureeDepuis(debut, maintenant)
        : null,
      complete,
      valeurRealisee: realisee,
    };

    // ----- Série : conservée d'une version journalière à l'autre -----
    let streak: StreakMaj = { streakActuel: 0, meilleurStreak: 0, derniereCompletion: null, meilleurAvantJour: null };
    if (journaliere && ancJournaliere && ancienne) {
      streak = {
        streakActuel: ancienne.streakActuel ?? 0,
        meilleurStreak: ancienne.meilleurStreak ?? 0,
        derniereCompletion: ancienne.derniereCompletion ?? null,
        meilleurAvantJour: ancienne.meilleurAvantJour ?? null,
      };
      // Le nouvel objectif peut terminer (ou ne plus terminer) la journée.
      streak = majStreak(streak, jour, complete, etaitComplete) ?? streak;
    }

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
      ...streak,
    };

    // ----- Écritures -----
    if (ancienneRef) tx.update(ancienneRef, { actif: false, remplaceePar: tacheRef.id });
    if (ancOccRef && supprimerAncOcc) tx.delete(ancOccRef);
    tx.set(tacheRef, { ...nouvelleTache, createdAt: serverTimestamp() });
    tx.set(occRef, occurrence);

    if (statsSnap) {
      const s: NouvelleStatsJour = (statsSnap.data() as NouvelleStatsJour | undefined) ?? {
        userId,
        jour,
        total: 0,
        terminees: 0,
        taux: 0,
        valeurTotale: 0,
        valeurTerminee: 0,
      };
      if (retirerDesStats && ancOcc) {
        s.total -= 1;
        s.valeurTotale -= ancOcc.valeur;
        if (ancOcc.complete) s.terminees -= 1;
        s.valeurTerminee -= Math.min(ancOcc.valeurRealisee, ancOcc.valeur);
      }
      if (journaliere) {
        s.total += 1;
        s.valeurTotale += form.valeur;
        if (complete) s.terminees += 1;
        s.valeurTerminee += Math.min(realisee, form.valeur);
      }
      s.total = Math.max(0, s.total);
      s.terminees = Math.min(Math.max(0, s.terminees), s.total);
      s.valeurTotale = Math.max(0, s.valeurTotale);
      s.valeurTerminee = Math.max(0, s.valeurTerminee);
      s.taux = s.total ? Math.round((100 * s.terminees) / s.total) : 0;
      tx.set(statsRef, s);
    }

    return { nouvelleTache, occurrence };
  });

  // Objets pour l'affichage local (createdAt approximatif jusqu'au prochain chargement)
  return {
    tache: { id: tacheRef.id, ...nouvelleTache, createdAt: maintenant },
    occurrence: { id: occRef.id, ...occurrence },
  };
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
