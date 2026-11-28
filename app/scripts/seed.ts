// scripts/seed.ts : équivalent des "INSERT INTO" pour Firestore
//
// Installation :  npm i -D firebase-admin tsx
//
// Émulateur (PowerShell) :
//   $env:FIRESTORE_EMULATOR_HOST="localhost:8080"
//   $env:FIREBASE_PROJECT_ID="<id-du-projet>"
//   npx tsx scripts/seed.ts
//
// Vraie base : ne pas définir FIRESTORE_EMULATOR_HOST, et définir
//   $env:GOOGLE_APPLICATION_CREDENTIALS="C:\chemin\serviceAccountKey.json"  (clé à ne JAMAIS committer)
//
// Pour ajouter aussi les catégories d'un utilisateur :
//   $env:SEED_UID="4UDMX2HNRASKtvSYxaJGvvNvGfu2"

import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { CATEGORIES_PAR_DEFAUT } from '../src/constants/constants_categories';

initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
const db = getFirestore();

// ---------- données à insérer ----------
const periodes = [
  { id: 'ponctuelle',   libelle: 'Ponctuelle',   ordre: 1 },
  { id: 'journaliere',  libelle: 'Journalière',  ordre: 2 },
  { id: 'hebdomadaire', libelle: 'Hebdomadaire', ordre: 3 },
  { id: 'mensuelle',    libelle: 'Mensuelle',    ordre: 4 },
  { id: 'annuelle',     libelle: 'Annuelle',     ordre: 5 },
];

async function main() {
  const batch = db.batch();

  // periodes/{code}  (set = ré-exécutable sans créer de doublons)
  for (const { id, ...champs } of periodes) {
    batch.set(db.collection('periodes').doc(id), champs);
  }

  // categories : seulement si SEED_UID est défini
  const uid = process.env.SEED_UID;
  if (uid) {
    CATEGORIES_PAR_DEFAUT.forEach(({ slug, libelle, ordre }) => {
      // ID fixe => pas de doublons si on relance le script
      const id = `${uid}_${slug}`;
      batch.set(db.collection('categories').doc(id), {
        userId: uid,
        libelle,
        ordre,
      });
    });
  }

  await batch.commit();
  console.log('Seed terminé.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
