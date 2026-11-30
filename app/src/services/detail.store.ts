import { ref } from 'vue';

export interface DetailTache {
  libelle: string;
  description: string | null;
  periode: string;
  categorie: string | null;
  accomplie: boolean;
  quand: string;
  progression: string;
  completeLe: string | null;
  duree: string | null;
  echeance: string | null;
  streak: number | null;
  meilleurStreak: number | null;
}

// Tâche actuellement affichée sur la page de détails
export const detailCourant = ref<DetailTache | null>(null);