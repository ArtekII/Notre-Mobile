// scripts/clear.ts : équivalent de DELETE / TRUNCATE pour Firestore
//
// Utilisation (PowerShell) :
//   npx tsx scripts/clear.ts periodes                 -> supprime toute la collection
//   npx tsx scripts/clear.ts periodes/journaliere     -> supprime un seul document
//   npx tsx scripts/clear.ts periodes taches          -> plusieurs cibles à la suite
//
// Émulateur : définir FIRESTORE_EMULATOR_HOST et FIREBASE_PROJECT_ID (comme pour seed.ts)
// Vraie base : GOOGLE_APPLICATION_CREDENTIALS + FIREBASE_PROJECT_ID, sans FIRESTORE_EMULATOR_HOST

import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as readline from 'node:readline/promises';

const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId) {
  console.error('FIREBASE_PROJECT_ID est requis.');
  process.exit(1);
}

const cibles = process.argv.slice(2);
if (cibles.length === 0) {
  console.error('Précisez au moins une collection ou un document, ex. : periodes');
  process.exit(1);
}

initializeApp({ projectId });
const db = getFirestore();
const surEmulateur = !!process.env.FIRESTORE_EMULATOR_HOST;

// Garde-fou : sur la vraie base, il faut retaper l'ID du projet
async function confirmer() {
  if (surEmulateur) return;
  console.warn(`ATTENTION : suppression sur la VRAIE base "${projectId}" : ${cibles.join(', ')}`);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const reponse = await rl.question("Tapez l'ID du projet pour confirmer : ");
  rl.close();
  if (reponse.trim() !== projectId) {
    console.log('Annulé.');
    process.exit(0);
  }
}

async function main() {
  await confirmer();

  for (const chemin of cibles) {
    const segments = chemin.split('/').filter(Boolean);
    // nombre de segments pair = document, impair = collection
    const ref = segments.length % 2 === 0 ? db.doc(chemin) : db.collection(chemin);

    // recursiveDelete supprime aussi les sous-collections éventuelles
    await db.recursiveDelete(ref);
    console.log(`Supprimé : ${chemin}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});