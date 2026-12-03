// src/services/suivi.ts
// Règles de suivi partagées (sans accès à Firestore) : dates dans le fuseau du
// profil, durée de réalisation et séries (streaks) des tâches journalières.
import type { Timestamp } from 'firebase/firestore';
import type { PeriodeId } from '@/types/todo';

// ---------- Dates ('YYYY-MM-DD') ----------
function decalerJour(jour: string, n: number): string {
  const [y, m, d] = jour.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export const jourPrecedent = (jour: string) => decalerJour(jour, -1);
export const jourSuivant = (jour: string) => decalerJour(jour, 1);

/** Le jour ('YYYY-MM-DD') d'un instant, dans le fuseau donné. */
export function jourDeInstant(instant: Date, timezone: string): string {
  return instant.toLocaleDateString('en-CA', { timeZone: timezone });
}

/** Écart (ms) entre l'heure locale du fuseau et l'heure UTC à cet instant. */
function decalageFuseau(instant: number, timezone: string): number {
  const parties = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const v = (type: string) => Number(parties.find((p) => p.type === type)?.value);
  const local = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'), v('second'));
  return local - Math.floor(instant / 1000) * 1000;
}

/** Instant correspondant à 00:00 du jour `jour` dans le fuseau donné. */
export function minuitDansFuseau(jour: string, timezone: string): Date {
  const [y, m, d] = jour.split('-').map(Number);
  const cible = Date.UTC(y, m - 1, d);
  // Deux passes suffisent, y compris autour d'un changement d'heure.
  let instant = cible;
  for (let i = 0; i < 2; i++) instant = cible - decalageFuseau(instant, timezone);
  return new Date(instant);
}

// ---------- Réalisation ----------
/** Une tâche à valeur 0 est une case à cocher : valeurRealisee vaut 0 ou 1. */
export function estTerminee(valeur: number, valeurRealisee: number): boolean {
  return valeur === 0 ? valeurRealisee > 0 : valeurRealisee >= valeur;
}

/**
 * Début d'une occurrence, point de départ du délai de réalisation :
 *  - tâche récurrente : 00:00 du premier jour de la période (fuseau du profil),
 *    ou la création de la tâche si elle a été créée en cours de période ;
 *  - tâche ponctuelle : la création de la tâche.
 */
export function debutOccurrence(
  periodeId: PeriodeId,
  datePeriode: string,
  createdAt: Timestamp | null | undefined,
  timezone: string
): Date | null {
  const creation = createdAt?.toDate?.() ?? null;
  if (periodeId === 'ponctuelle') return creation;
  const debut = minuitDansFuseau(datePeriode, timezone);
  return creation && creation > debut ? creation : debut;
}

/** Temps écoulé (minutes) entre le début de l'occurrence et sa réalisation. */
export function dureeDepuis(debut: Date | null, fin: Timestamp): number | null {
  if (!debut) return null;
  return Math.max(0, Math.round((fin.toMillis() - debut.getTime()) / 60000));
}

// ---------- Séries (tâches journalières) ----------
export interface StreakMaj {
  streakActuel: number;
  meilleurStreak: number;
  derniereCompletion: string | null; // 'YYYY-MM-DD'
  /** Meilleure série avant la réalisation du jour, pour l'annuler proprement. */
  meilleurAvantJour: number | null;
}

/**
 * Nouvelle série après un changement d'état de l'occurrence du jour,
 * ou null si la série ne change pas.
 */
export function majStreak(
  etat: Partial<StreakMaj>,
  jour: string,
  complete: boolean,
  etaitComplete: boolean
): StreakMaj | null {
  const streakActuel = etat.streakActuel ?? 0;
  const meilleurStreak = etat.meilleurStreak ?? 0;
  const derniere = etat.derniereCompletion ?? null;

  if (complete && !etaitComplete && derniere !== jour) {
    const serie = derniere === jourPrecedent(jour) ? streakActuel + 1 : 1;
    return {
      streakActuel: serie,
      meilleurStreak: Math.max(meilleurStreak, serie),
      derniereCompletion: jour,
      meilleurAvantJour: meilleurStreak,
    };
  }

  if (!complete && etaitComplete && derniere === jour) {
    // Annulation de la réalisation du jour.
    const serie = Math.max(0, streakActuel - 1);
    return {
      streakActuel: serie,
      meilleurStreak: Math.max(etat.meilleurAvantJour ?? meilleurStreak, serie),
      derniereCompletion: serie > 0 ? jourPrecedent(jour) : null,
      meilleurAvantJour: null,
    };
  }

  return null;
}

/**
 * Série à afficher : la valeur enregistrée ne change qu'à la réalisation.
 * Si ni aujourd'hui ni hier n'ont été réalisés, la série est interrompue.
 */
export function streakAffiche(
  t: { streakActuel?: number; derniereCompletion?: string | null },
  jour: string
): number {
  const derniere = t.derniereCompletion ?? null;
  return derniere === jour || derniere === jourPrecedent(jour) ? t.streakActuel ?? 0 : 0;
}
