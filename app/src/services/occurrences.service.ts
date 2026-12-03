// src/services/occurrences.service.ts
import { collection, doc, getDocs, getDocsFromCache, query, runTransaction, Timestamp, where } from 'firebase/firestore';
import { db } from './firebase';
import { jourDansFuseau, premierJourPeriode } from './tache';
import { debutOccurrence, dureeDepuis, estTerminee, majStreak, type StreakMaj } from './suivi';
import type {
  NouvelleOccurrence,
  NouvelleStatsJour,
  NouvelleTache,
  Occurrence,
  Tache,
} from '@/types/todo';

// Réexportés pour les imports existants.
export { estTerminee, type StreakMaj };

/** Jour, début de période et ID de l'occurrence en cours pour une tâche */
export function periodeCourante(tache: Tache, timezone: string) {
  const jour = jourDansFuseau(timezone);
  const datePeriode = premierJourPeriode(tache.periodeId, jour, tache.dateEcheance);
  return { jour, datePeriode, occId: `${tache.id}_${datePeriode}` };
}

/** Découpe une liste pour respecter la limite de 10 valeurs d'un `where('champ', 'in', …)`. */
export function lotsDe<T>(valeurs: T[], taille = 10): T[][] {
  const lots: T[][] = [];
  for (let i = 0; i < valeurs.length; i += taille) lots.push(valeurs.slice(i, i + taille));
  return lots;
}

// ---------- Lecture : occurrence en cours de chaque tâche ----------
/**
 * Lit l'occurrence en cours de chaque tâche, puis crée seulement celles des
 * tâches journalières qui manquent encore aujourd'hui.
 *
 * Lecture : une requête `in` par lot de 10 dates (au plus une date par type de
 * périodicité, donc en pratique une seule requête), lancées en parallèle.
 * Écriture : la transaction ne s'exécute qu'au premier chargement de la journée
 * (ou après l'ajout d'une tâche journalière sans occurrence). Les autres
 * chargements ne font donc plus aucune écriture ni aller-retour supplémentaire.
 */
export async function getProgressions(
  userId: string,
  timezone: string,
  taches: Tache[],
  depuisCache = false // cache local uniquement : lecture seule, aucune création
): Promise<Record<string, Occurrence>> {
  if (!taches.length) return {};

  const attendues = new Map<string, string>(); // occId -> tacheId
  const dates = new Set<string>();
  for (const t of taches) {
    const { occId, datePeriode } = periodeCourante(t, timezone);
    attendues.set(occId, t.id);
    dates.add(datePeriode);
  }

  const progressions: Record<string, Occurrence> = {};
  const snaps = await Promise.all(
    lotsDe([...dates]).map((lot) => {
      const q = query(
        collection(db, 'occurrences'),
        where('userId', '==', userId),
        where('datePeriode', 'in', lot)
      );
      return depuisCache ? getDocsFromCache(q) : getDocs(q);
    })
  );
  for (const snap of snaps) {
    snap.forEach((d) => {
      const tacheId = attendues.get(d.id);
      if (tacheId) progressions[tacheId] = { id: d.id, ...(d.data() as NouvelleOccurrence) };
    });
  }

  // Tâches journalières sans occurrence aujourd'hui : on les matérialise pour
  // qu'elles comptent dans stats_jour, même si l'utilisateur n'y touche pas.
  const manquantes = taches.filter((t) => t.periodeId === 'journaliere' && !progressions[t.id]);
  if (manquantes.length && !depuisCache) {
    try {
      Object.assign(progressions, await creerOccurrencesDuJour(userId, timezone, manquantes));
    } catch (cause) {
      // Hors ligne ou conflit : on garde ce qui a été lu. Ces tâches s'affichent
      // à 0, et l'occurrence sera créée au prochain chargement ou à la première saisie.
      console.error('[occurrences du jour]', cause);
    }
  }
  return progressions;
}

/**
 * Crée en UNE transaction les occurrences du jour manquantes et met à jour
 * stats_jour. L'existence est revérifiée dans la transaction : si un autre
 * appareil les a créées entre-temps, elles ne sont pas comptées deux fois.
 */
async function creerOccurrencesDuJour(
  userId: string,
  timezone: string,
  quotidiennes: Tache[]
): Promise<Record<string, Occurrence>> {
  const jour = jourDansFuseau(timezone);
  const statsRef = doc(db, 'stats_jour', `${userId}_${jour}`);
  const refs = quotidiennes.map((t) => doc(db, 'occurrences', `${t.id}_${jour}`));

  return runTransaction(db, async (tx) => {
    // Toutes les lectures AVANT les écritures, lancées en parallèle.
    const [stats, ...snapshots] = await Promise.all([tx.get(statsRef), ...refs.map((ref) => tx.get(ref))]);
    const s: NouvelleStatsJour = (stats.data() as NouvelleStatsJour | undefined) ?? {
      userId, jour, total: 0, terminees: 0, taux: 0, valeurTotale: 0, valeurTerminee: 0,
    };

    const resultat: Record<string, Occurrence> = {};
    let creees = 0;
    snapshots.forEach((snap, i) => {
      const t = quotidiennes[i];
      if (snap.exists()) {
        resultat[t.id] = { id: snap.id, ...(snap.data() as NouvelleOccurrence) };
        return;
      }
      const occurrence: NouvelleOccurrence = {
        userId, tacheId: t.id, libelle: t.libelle, periodeId: t.periodeId,
        categorieId: t.categorieId, valeur: t.valeur, valeurRealisee: 0,
        datePeriode: jour, dateDebut: null, dateCompletion: null,
        dureeMinutes: null, complete: false,
      };
      tx.set(refs[i], occurrence);
      resultat[t.id] = { id: refs[i].id, ...occurrence };
      s.total += 1;
      s.valeurTotale += t.valeur;
      creees += 1;
    });

    if (creees) {
      s.taux = s.total ? Math.round(100 * s.terminees / s.total) : 0;
      tx.set(statsRef, s);
    }
    return resultat;
  });
}

// ---------- Écriture : enregistrer ce qui a été fait ----------
/**
 * En UNE transaction :
 *  1. crée ou met à jour l'occurrence de la période en cours
 *  2. met à jour stats_jour (tâches journalières)
 *  3. met à jour le streak de la tâche (tâches journalières)
 */
export async function enregistrerProgression(
  userId: string,
  timezone: string,
  tache: Tache,
  valeurRealisee: number
): Promise<{ occurrence: Occurrence; streak: StreakMaj | null }> {
  const { jour, datePeriode, occId } = periodeCourante(tache, timezone);
  const occRef = doc(db, 'occurrences', occId);
  const tacheRef = doc(db, 'taches', tache.id);
  const statsRef = doc(db, 'stats_jour', `${userId}_${datePeriode}`);
  const journaliere = tache.periodeId === 'journaliere';
  const realisee = Number.isFinite(valeurRealisee) ? Math.max(0, valeurRealisee) : 0;
  const maintenant = Timestamp.now();

  return runTransaction(db, async (tx) => {
    // Toutes les lectures AVANT les écritures
    const occSnap = await tx.get(occRef);
    const statsSnap = journaliere ? await tx.get(statsRef) : null;
    const tacheSnap = journaliere ? await tx.get(tacheRef) : null;

    const existante = occSnap.exists();
    const avant = existante ? (occSnap.data() as NouvelleOccurrence) : null;
    const ancienneRealisee = avant?.valeurRealisee ?? 0;
    const etaitComplete = avant?.complete ?? false;
    const complete = estTerminee(tache.valeur, realisee);

    // --- 1. occurrence ---
    const dateDebut = avant?.dateDebut ?? (realisee > 0 ? maintenant : null);
    const occurrence: NouvelleOccurrence = {
      userId,
      tacheId: tache.id,
      libelle: tache.libelle,
      periodeId: tache.periodeId,
      categorieId: tache.categorieId,
      valeur: tache.valeur,
      datePeriode,
      dateDebut,
      dateCompletion: complete ? (etaitComplete ? avant?.dateCompletion ?? maintenant : maintenant) : null,
      // Délai depuis le début de l'occurrence (et non depuis la première saisie).
      dureeMinutes: complete
        ? etaitComplete
          ? avant?.dureeMinutes ?? null
          : dureeDepuis(debutOccurrence(tache.periodeId, datePeriode, tache.createdAt, timezone), maintenant)
        : null,
      complete,
      valeurRealisee: realisee,
    };
    tx.set(occRef, occurrence);

    // --- 2. stats_jour (journalières uniquement) ---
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
      let { total, terminees, valeurTotale, valeurTerminee } = s;
      if (!existante) {
        // occurrence créée à la volée (nouveau jour) : elle entre dans le total
        total += 1;
        valeurTotale += tache.valeur;
      }
      if (complete && !etaitComplete) terminees += 1;
      if (!complete && etaitComplete) terminees = Math.max(0, terminees - 1);
      valeurTerminee += Math.min(realisee, tache.valeur) - Math.min(ancienneRealisee, tache.valeur);

      tx.set(statsRef, {
        ...s,
        total,
        terminees,
        valeurTotale,
        valeurTerminee,
        taux: total ? Math.round((100 * terminees) / total) : 0,
      });
    }

    // --- 3. streak (journalières uniquement) ---
    let streak: StreakMaj | null = null;
    if (journaliere && tacheSnap?.exists()) {
      streak = majStreak(tacheSnap.data() as NouvelleTache, jour, complete, etaitComplete);
      if (streak) tx.update(tacheRef, { ...streak });
    }

    return { occurrence: { id: occId, ...occurrence }, streak };
  });
}
