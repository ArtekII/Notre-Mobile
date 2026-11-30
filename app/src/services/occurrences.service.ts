// src/services/occurrences.service.ts
import { collection, doc, getDocs, query, runTransaction, Timestamp, where } from 'firebase/firestore';
import { db } from './firebase';
import { jourDansFuseau, premierJourPeriode } from './tache';
import type {
  NouvelleOccurrence,
  NouvelleStatsJour,
  NouvelleTache,
  Occurrence,
  Tache,
} from '@/types/todo';

export interface StreakMaj {
  streakActuel: number;
  meilleurStreak: number;
  derniereCompletion: string | null;
}

function jourPrecedent(jour: string): string {
  const [y, m, d] = jour.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** Jour, début de période et ID de l'occurrence en cours pour une tâche */
export function periodeCourante(tache: Tache, timezone: string) {
  const jour = jourDansFuseau(timezone);
  const datePeriode = premierJourPeriode(tache.periodeId, jour, tache.dateEcheance);
  return { jour, datePeriode, occId: `${tache.id}_${datePeriode}` };
}

/** Une tâche à valeur 0 est une case à cocher : valeurRealisee vaut 0 ou 1. */
export function estTerminee(valeur: number, valeurRealisee: number): boolean {
  return valeur === 0 ? valeurRealisee > 0 : valeurRealisee >= valeur;
}

/** Découpe une liste pour respecter la limite de 10 valeurs d'un `where('champ', 'in', …)`. */
export function lotsDe<T>(valeurs: T[], taille = 10): T[][] {
  const lots: T[][] = [];
  for (let i = 0; i < valeurs.length; i += taille) lots.push(valeurs.slice(i, i + taille));
  return lots;
}

// ---------- Lecture : occurrence en cours de chaque tâche ----------
/**
 * Une seule requête pour toutes les tâches (au lieu d'un getDoc par tâche).
 * Les dates de période courante sont au plus une par type de périodicité :
 * elles tiennent donc dans un `in` Firestore (découpé en lots de 10).
 */
export async function getProgressions(
  userId: string,
  timezone: string,
  taches: Tache[]
): Promise<Record<string, Occurrence>> {
  // Materialize every daily task before counting progress, including untouched tasks.
  const quotidiennes = taches.filter(t => t.periodeId === 'journaliere');
  if (quotidiennes.length) {
    const jour = jourDansFuseau(timezone);
    const statsRef = doc(db, 'stats_jour', `${userId}_${jour}`);
    await runTransaction(db, async tx => {
      const stats = await tx.get(statsRef);
      const refs = quotidiennes.map(t => doc(db, 'occurrences', `${t.id}_${jour}`));
      const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
      const s: NouvelleStatsJour = (stats.data() as NouvelleStatsJour | undefined) ?? {
        userId, jour, total: 0, terminees: 0, taux: 0, valeurTotale: 0, valeurTerminee: 0,
      };
      snapshots.forEach((snap, i) => {
        if (snap.exists()) return;
        const t = quotidiennes[i];
        tx.set(refs[i], {
          userId, tacheId: t.id, libelle: t.libelle, periodeId: t.periodeId,
          categorieId: t.categorieId, valeur: t.valeur, valeurRealisee: 0,
          datePeriode: jour, dateDebut: null, dateCompletion: null,
          dureeMinutes: null, complete: false,
        });
        s.total += 1;
        s.valeurTotale += t.valeur;
      });
      s.taux = s.total ? Math.round(100 * s.terminees / s.total) : 0;
      tx.set(statsRef, s);
    });
  }
  if (!taches.length) return {};

  const attendues = new Map<string, string>(); // occId -> tacheId
  const dates = new Set<string>();
  for (const t of taches) {
    const { occId, datePeriode } = periodeCourante(t, timezone);
    attendues.set(occId, t.id);
    dates.add(datePeriode);
  }

  const progressions: Record<string, Occurrence> = {};
  for (const lot of lotsDe([...dates])) {
    const snap = await getDocs(
      query(
        collection(db, 'occurrences'),
        where('userId', '==', userId),
        where('datePeriode', 'in', lot)
      )
    );
    snap.forEach((d) => {
      const tacheId = attendues.get(d.id);
      if (tacheId) progressions[tacheId] = { id: d.id, ...(d.data() as NouvelleOccurrence) };
    });
  }
  return progressions;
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
      dureeMinutes: complete
        ? etaitComplete
          ? avant?.dureeMinutes ?? null
          : dateDebut
            ? Math.round((maintenant.toMillis() - dateDebut.toMillis()) / 60000)
            : null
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
      const t = tacheSnap.data() as NouvelleTache;
      let streakActuel = t.streakActuel ?? 0;
      let meilleurStreak = t.meilleurStreak ?? 0;
      let derniere = t.derniereCompletion ?? null;
      let change = false;

      if (complete && !etaitComplete && derniere !== jour) {
        streakActuel = derniere === jourPrecedent(jour) ? streakActuel + 1 : 1;
        meilleurStreak = Math.max(meilleurStreak, streakActuel);
        derniere = jour;
        change = true;
      } else if (!complete && etaitComplete && derniere === jour) {
        // annulation de la complétion du jour
        streakActuel = Math.max(0, streakActuel - 1);
        derniere = streakActuel > 0 ? jourPrecedent(jour) : null;
        change = true;
      }

      if (change) {
        streak = { streakActuel, meilleurStreak, derniereCompletion: derniere };
        tx.update(tacheRef, streak);
      }
    }

    return { occurrence: { id: occId, ...occurrence }, streak };
  });
}
