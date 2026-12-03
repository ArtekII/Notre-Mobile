// src/types/models.ts
import type { Timestamp } from 'firebase/firestore';

// ---------- Périodes ----------
export type PeriodeId =
  | 'ponctuelle'
  | 'journaliere'
  | 'hebdomadaire'
  | 'mensuelle'
  | 'annuelle';

/** periodes/{code} : l'id est le code de la période */
export interface Periode {
  id: PeriodeId;
  libelle: string;
  ordre: number;
}

// ---------- Utilisateur ----------
/** users/{uid} : pas de champ id, l'ID du document est l'UID Firebase Auth */
export interface UserProfile {
  nom: string;
  prenom: string;
  email: string;
  timezone: string; // ex. 'Indian/Antananarivo'
  createdAt: Timestamp;
}

// ---------- Catégories ----------
/** categories/{categorieId} */
export interface Categorie {
  id: string;
  libelle: string;
  ordre: number;
}

// ---------- Tâches ----------
/** taches/{tacheId} */
export interface Tache {
  remplaceePar?: string;
  id: string;
  userId: string;
  periodeId: PeriodeId;
  categorieId: string | null;
  categorieLibelle: string | null; // copie du libellé (pas de JOIN en Firestore)
  libelle: string;
  description: string | null;
  valeur: number;
  createdAt: Timestamp;
  dateEcheance: string | null; // 'YYYY-MM-DD', pour les tâches ponctuelles
  actif: boolean; // false = supprimée (suppression logique)

  // streak (tâches journalières)
  streakActuel: number;
  meilleurStreak: number;
  derniereCompletion: string | null; // 'YYYY-MM-DD'
  meilleurAvantJour?: number | null; // meilleure série avant la réalisation du jour
}

// ---------- Occurrences ----------
/** occurrences/{tacheId}_{datePeriode} */
export interface Occurrence {
  id: string;
  userId: string;
  tacheId: string;
  libelle: string;
  periodeId: PeriodeId;
  categorieId: string | null;
  valeur: number;
  valeurRealisee: number;

  datePeriode: string; // 'YYYY-MM-DD' : 1er jour de la période, dans le fuseau de l'utilisateur
  dateDebut: Timestamp | null;
  dateCompletion: Timestamp | null;
  dureeMinutes: number | null;
  complete: boolean;
}

// ---------- Statistiques du jour ----------
/** stats_jour/{userId}_{YYYY-MM-DD} */
export interface StatsJour {
  id: string;
  userId: string;
  jour: string; // 'YYYY-MM-DD'
  total: number;
  terminees: number;
  taux: number; // 0 à 100
  valeurTotale: number;
  valeurTerminee: number;
}

// ---------- Types pour l'écriture ----------
// L'id n'est pas un champ du document (il vient du chemin) : on l'enlève à l'écriture.
export type NouvelleCategorie = Omit<Categorie, 'id'>;
export type NouvelleTache = Omit<Tache, 'id' | 'createdAt'>;
export type NouvelleOccurrence = Omit<Occurrence, 'id'>;
export type NouvelleStatsJour = Omit<StatsJour, 'id'>;