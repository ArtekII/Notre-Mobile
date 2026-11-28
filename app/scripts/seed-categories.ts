// scripts/seed-categories.ts
// Crée les catégories par défaut pour les utilisateurs qui n'en ont pas encore.
// Ne touche PAS aux catégories déjà existantes (si un utilisateur a renommé "Urgent",
// son libellé est conservé).
//
// Tous les utilisateurs de la collection "users" (PowerShell) :
//   $env:FIREBASE_PROJECT_ID="<id-du-projet>"
//   npx tsx scripts/seed-categories.ts
//
// Un seul utilisateur :
//   npx tsx scripts/seed-categories.ts 4UDMX2HNRASKtvSYxaJGvvNvGfu2
//
// Émulateur : définir aussi FIRESTORE_EMULATOR_HOST="localhost:8080"
// Vraie base : définir GOOGLE_APPLICATION_CREDENTIALS, sans FIRESTORE_EMULATOR_HOST

import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { CATEGORIES_PAR_DEFAUT } from '../src/constants/constants_categories';

const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId) {
  console.error('FIREBASE_PROJECT_ID est requis.');
  process.exit(1);
}

initializeApp({ projectId });
const db = getFirestore();
const cible = process.argv[2]; // UID optionnel

async function main() {
  const users = await db.collection('users').get();
  const writer = db.bulkWriter(); // gère automatiquement les lots
  let utilisateurs = 0;
  let crees = 0;

  for (const u of users.docs) {
    const uid = u.id;
    if (cible && uid !== cible) continue;
    utilisateurs++;

    const refs = CATEGORIES_PAR_DEFAUT.map((c) =>
      db.collection('categories').doc(`${uid}_${c.slug}`)
    );
    const existants = await db.getAll(...refs);

    existants.forEach((snap, i) => {
      if (snap.exists) return; // déjà là : on ne touche pas
      const c = CATEGORIES_PAR_DEFAUT[i];
      writer.set(refs[i], { userId: uid, libelle: c.libelle, ordre: c.ordre });
      crees++;
    });
  }

  await writer.close();
  console.log(`${utilisateurs} utilisateur(s) traité(s), ${crees} catégorie(s) créée(s).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
