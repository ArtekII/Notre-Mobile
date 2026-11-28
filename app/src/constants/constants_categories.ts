// src/constants/constants_categories.ts
// Aucune dépendance Firebase : importable par l'application ET par les scripts Node (seed).

export const CATEGORIES_PAR_DEFAUT = [
  { slug: 'urgent', libelle: 'Urgent', ordre: 1 },
  { slug: 'important', libelle: 'Important', ordre: 2 },
  { slug: 'pas-important', libelle: 'Pas important', ordre: 3 },
] as const;
