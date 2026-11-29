import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { CATEGORIES_PAR_DEFAUT } from '../src/constants/constants_categories';

initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
const db = getFirestore();

async function main() {
  const batch = db.batch();

  for (const { slug, libelle } of CATEGORIES_PAR_DEFAUT) {
    batch.set(db.collection('categories').doc(slug), { libelle });
  }

  await batch.commit();
  console.log('3 catégories ajoutées dans la collection categories.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
