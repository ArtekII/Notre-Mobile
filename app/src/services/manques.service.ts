// src/services/manques.service.ts
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { lotsDe } from './occurrences.service';
import { jourDansFuseau, premierJourPeriode } from './tache';
import type { NouvelleOccurrence, PeriodeId, Tache } from '@/types/todo';

type PeriodeRecurrente = Exclude<PeriodeId, 'ponctuelle'>;

/** Nombre de périodes passées analysées (limite le nombre de documents lus) */
export const FENETRE: Record<PeriodeRecurrente, number> = {
  journaliere: 14,
  hebdomadaire: 8,
  mensuelle: 6,
  annuelle: 2,
};

export interface PeriodeManquee {
  cle: string; // `${tacheId}_${datePeriode}`
  tache: Tache;
  datePeriode: string; // 'YYYY-MM-DD' : début de la période (ou date d'échéance)
  dateFin: string; // 'YYYY-MM-DD' : dernier jour de la période
  valeurRealisee: number;
  valeurObjectif: number;
}

// ---------- Calcul de dates (UTC, sur des chaînes 'YYYY-MM-DD') ----------
function ajouterJours(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function periodeSuivante(id: PeriodeRecurrente, debut: string): string {
  const [y, m] = debut.split('-').map(Number);
  switch (id) {
    case 'journaliere':
      return ajouterJours(debut, 1);
    case 'hebdomadaire':
      return ajouterJours(debut, 7);
    case 'mensuelle':
      return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
    case 'annuelle':
      return `${y + 1}-01-01`;
  }
}

function periodePrecedente(id: PeriodeRecurrente, debut: string): string {
  const [y, m] = debut.split('-').map(Number);
  switch (id) {
    case 'journaliere':
      return ajouterJours(debut, -1);
    case 'hebdomadaire':
      return ajouterJours(debut, -7);
    case 'mensuelle':
      return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
    case 'annuelle':
      return `${y - 1}-01-01`;
  }
}

/** Débuts des périodes TERMINÉES (avant la période en cours) à analyser pour une tâche récurrente */
function periodesTerminees(t: Tache, jour: string, timezone: string): string[] {
  const id = t.periodeId as PeriodeRecurrente;
  const courante = premierJourPeriode(id, jour, null);

  // La période qui contient la création de la tâche est la première à compter.
  const creation = t.createdAt?.toDate
    ? t.createdAt.toDate().toLocaleDateString('en-CA', { timeZone: timezone })
    : jour;
  const premiere = premierJourPeriode(id, creation, null);

  let limite = courante;
  for (let i = 0; i < FENETRE[id]; i++) limite = periodePrecedente(id, limite);

  const debut = premiere > limite ? premiere : limite;
  const resultat: string[] = [];
  for (let d = debut; d < courante; d = periodeSuivante(id, d)) resultat.push(d);
  return resultat;
}

// ---------- Calcul principal ----------
/**
 * Retourne les périodes terminées sans que la tâche soit accomplie.
 * Une occurrence absente de la base = rien n'a été fait (0 sur l'objectif).
 *  - journalière : chaque jour passé
 *  - hebdomadaire : chaque semaine passée (signalée dès le lundi suivant)
 *  - mensuelle : chaque mois passé (signalé dès le 1er)
 *  - annuelle : chaque année passée (signalée dès le 1er janvier)
 *  - ponctuelle : échéance dépassée
 */
export async function getPeriodesManquees(
  userId: string,
  timezone: string,
  taches: Tache[]
): Promise<PeriodeManquee[]> {
  const jour = jourDansFuseau(timezone);

  type Prevu = { tache: Tache; datePeriode: string; dateFin: string };
  const prevus: Prevu[] = [];

  for (const t of taches) {
    if (t.periodeId === 'ponctuelle') {
      if (t.dateEcheance && t.dateEcheance < jour) {
        prevus.push({ tache: t, datePeriode: t.dateEcheance, dateFin: t.dateEcheance });
      }
      continue;
    }
    const id = t.periodeId as PeriodeRecurrente;
    for (const debut of periodesTerminees(t, jour, timezone)) {
      prevus.push({ tache: t, datePeriode: debut, dateFin: ajouterJours(periodeSuivante(id, debut), -1) });
    }
  }

  const occurrences = new Map<string, NouvelleOccurrence>();

  // Tâches récurrentes : une seule requête (nécessite un index composite userId + datePeriode)
  const recurrentes = prevus.filter((p) => p.tache.periodeId !== 'ponctuelle');
  if (recurrentes.length) {
    const depuis = recurrentes.reduce(
      (min, p) => (p.datePeriode < min ? p.datePeriode : min),
      recurrentes[0].datePeriode
    );
    const snap = await getDocs(
      query(
        collection(db, 'occurrences'),
        where('userId', '==', userId),
        where('datePeriode', '>=', depuis)
      )
    );
    snap.forEach((d) => occurrences.set(d.id, d.data() as NouvelleOccurrence));
  }

  // Tâches ponctuelles : leur échéance peut être ancienne, on les regroupe dans
  // un `in` plutôt que de faire un getDoc par tâche.
  const datesPonctuelles = [
    ...new Set(
      prevus
        .filter((p) => p.tache.periodeId === 'ponctuelle')
        .map((p) => p.datePeriode)
    ),
  ];
  for (const lot of lotsDe(datesPonctuelles)) {
    const snap = await getDocs(
      query(
        collection(db, 'occurrences'),
        where('userId', '==', userId),
        where('datePeriode', 'in', lot)
      )
    );
    snap.forEach((d) => occurrences.set(d.id, d.data() as NouvelleOccurrence));
  }

  const manquees: PeriodeManquee[] = [];
  for (const p of prevus) {
    const cle = `${p.tache.id}_${p.datePeriode}`;
    const occ = occurrences.get(cle);
    if (occ?.complete) continue;
    manquees.push({
      cle,
      tache: p.tache,
      datePeriode: p.datePeriode,
      dateFin: p.dateFin,
      valeurRealisee: occ?.valeurRealisee ?? 0,
      valeurObjectif: p.tache.valeur,
    });
  }

  // Les plus récentes d'abord
  return manquees.sort((a, b) => b.dateFin.localeCompare(a.dateFin));
}