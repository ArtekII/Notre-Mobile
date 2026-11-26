# Plan de réalisation de l'application TODO

Référence fonctionnelle : [fonctionalite.md](fonctionalite.md).

Nous avancerons étape par étape. Chaque étape sera validée avant de passer à la suivante ; les cases seront cochées au fur et à mesure.

## Premier objectif

Un utilisateur peut se connecter, créer une tâche, enregistrer sa progression et retrouver ses données après avoir rechargé l'application.

Deux exemples doivent fonctionner :

- « Lire un chapitre » : `valeur = 0`, validation par case à cocher.
- « Boire 10 verres d'eau » : `valeur = 10`, saisie numérique de la quantité réalisée.

## 1. Faire fonctionner la base Ionic/Vue

- [x] Vérifier le chargement des fichiers TypeScript et des dépendances via le lancement et la compilation.
- [x] Mettre à jour `app/index.html` pour charger `src/main.ts`.
- [x] Créer une page simple `app/src/views/TachesPage.vue`.
- [x] Corriger `app/src/router/index.ts` : les redirections doivent mener à une route existante, et les composants importés doivent exister.
- [x] Vérifier l'affichage dans le navigateur et la compilation.

Commandes à lancer depuis le dossier du projet :

Prérequis : installer Node.js avec npm (version de Node compatible avec `app/package.json`, au minimum 22.12), puis ouvrir un nouveau terminal. Vérifier avec `node --version` et `npm --version`.

```powershell
cd app
npm ci
npm run dev
```

Pour vérifier la compilation, lancer `npm run build` depuis `app`.

Ouvrir l'adresse affichée par Vite, normalement `http://localhost:8100`. La page doit afficher « Mes tâches ». Arrêter le serveur avec `Ctrl+C`. Si PowerShell bloque le script npm, utiliser `npm.cmd` à la place de `npm`.

**Validation :** l'application ouvre la page des tâches sans erreur bloquante.

**État :** étape terminée ; lancement et compilation confirmés par l'utilisateur.

## 2. Connecter Firebase et gérer les comptes

- [x] Créer un projet Firebase, enregistrer l'application Web et créer Cloud Firestore.
- [x] Activer Email/Password dans Firebase Authentication.
- [x] Ajouter l'initialisation dans `app/src/services/firebase.ts` et documenter les variables d'environnement nécessaires.
- [x] Créer les pages d'inscription et de connexion, puis ajouter la déconnexion.
- [x] Ajouter l'enregistrement du profil dans `users/{uid}` ; les mots de passe restent gérés par Authentication.
- [x] Protéger les routes et écrire les règles Firestore limitant chaque utilisateur à ses propres données.
- [ ] Publier `firestore.rules` dans la console Firebase.
- [ ] Valider le parcours avec le projet Firebase réel.

**Validation :** inscription, connexion et déconnexion fonctionnent ; un second compte ne peut pas lire ou modifier les données du premier.

**État :** code implémenté, compilation réussie et tests locaux réussis avec les émulateurs et Chrome. Publication des règles et validation sur le projet réel en attente.

La configuration Web Firebase est lue depuis `app/.env.local`, à partir du modèle `app/.env.example`. Les champs correspondent à l'objet `firebaseConfig` des paramètres de l'application Web dans la console Firebase. Redémarrer Vite après une modification des variables. Le service exporte `auth` pour les comptes et `db` pour Firestore.

### Vérification de l'étape 2

1. Dans **Firestore Database → Rules**, remplacer les règles par le contenu de [firestore.rules](firestore.rules), puis publier.
2. Relancer `npm run dev` depuis `app` et ouvrir `/taches` sans être connecté : l'application doit rediriger vers `/connexion`.
3. Ouvrir l'inscription, saisir le prénom, le nom, l'e-mail et deux mots de passe identiques, puis créer le compte.
4. Vérifier l'arrivée sur « Mes tâches » et la présence du profil dans `users/{uid}` dans Firestore.
5. Recharger la page : la session et le profil doivent être conservés.
6. Se déconnecter, vérifier que `/taches` est protégé, essayer un mauvais mot de passe, puis se reconnecter avec le bon.

La création du compte et l'enregistrement du profil sont deux opérations distinctes. Si le profil échoue, la page des tâches propose **Réessayer** ; le compte est déjà créé. Les prénoms et noms saisis restent disponibles pour réessayer dans la session ouverte. Il n'est pas nécessaire de recréer le compte.

### Tests locaux

Depuis `app`, lancer `npm run test:auth`. Le script démarre les émulateurs Authentication et Firestore avec les règles du dépôt, puis teste les comptes, les profils, le refus d'accès entre utilisateurs et le parcours dans Chrome sans interface visible.

Prérequis : Java 21 ou supérieur et Google Chrome (chemin Windows par défaut ; personnalisable avec `CHROME_PATH`). Le premier lancement télécharge les outils et l'émulateur. Les tests utilisent exclusivement le projet fictif `demo-notre-mobile` et n'écrivent pas dans la base réelle. Ils ne publient pas les règles en production.

## 3. Créer et afficher des tâches ponctuelles

- [ ] Définir les types partagés dans `app/src/types/` et les opérations de données dans `app/src/services/`.
- [ ] Créer un formulaire : libellé, description, valeur, unité et échéance facultative.
- [ ] Vérifier que le libellé est renseigné et que la valeur est positive ou nulle.
- [ ] Enregistrer la tâche et son occurrence initiale sous le compte connecté.
- [ ] Afficher la liste et permettre la modification et l'archivage des tâches.

**Validation :** une tâche créée apparaît dans la liste et reste présente après rechargement.

## 4. Enregistrer la progression et la réalisation

- [ ] Afficher une case à cocher si `valeur = 0`, sinon un champ numérique.
- [ ] Enregistrer la quantité réalisée séparément de l'objectif, sur l'occurrence.
- [ ] Refuser les quantités négatives ; considérer l'objectif atteint dès que la quantité est supérieure ou égale à la valeur cible.
- [ ] Afficher la progression, plafonnée à 100 %, et enregistrer la date de réalisation.
- [ ] Vérifier la persistance après rechargement et après une nouvelle connexion.

**Validation :** les deux exemples du premier objectif fonctionnent ; saisir 6 verres sur 10 affiche 60 %, puis 10 ou plus termine l'occurrence.

## 5. Ajouter les tâches récurrentes

- [ ] Commencer par la fréquence journalière, avec une occurrence distincte pour chaque date prévue.
- [ ] Utiliser une identité unique par tâche et date prévue pour éviter les doublons.
- [ ] Conserver l'objectif et l'unité de chaque occurrence pour préserver l'historique si la tâche change.
- [ ] Gérer les dates selon le fuseau horaire du profil et définir l'effet des modifications ou de l'archivage sur les prochaines occurrences.
- [ ] Ajouter ensuite les fréquences hebdomadaire, mensuelle et annuelle ; préciser le jour prévu et les limites de chaque période.

**Validation :** terminer la tâche aujourd'hui ne termine pas celle de demain ; les réalisations précédentes restent consultables. Les tâches mensuelles sont prévues le premier du mois.

## 6. Ajouter l'historique, le tableau de bord et les streaks

- [ ] Afficher l'historique des occurrences et leur délai de réalisation.
- [ ] Calculer les statistiques à partir des occurrences : nombre prévu, nombre terminé et progression.
- [ ] Définir le calcul de progression globale et le comportement lorsqu'aucune tâche n'est prévue.
- [ ] Calculer les streaks par tâche journalière : jours consécutifs terminés à 100 %, avec interruption lorsqu'une journée prévue est manquée.
- [ ] Vérifier les résultats sur plusieurs jours, avec des tâches terminées, partielles et manquées.

**Validation :** les statistiques correspondent à l'historique ; une journée encore en cours n'est pas considérée comme manquée.

## Répartition possible à deux

- **Interface :** pages, navigation, formulaires et composants Ionic.
- **Données :** Firebase, authentification, règles d'accès et services.

Avant de travailler séparément, convenir ensemble des types, des noms de champs et des fonctions des services. Intégrer et vérifier les deux parties à chaque étape.

**Prochaine étape : étape 2, connecter Firebase et gérer les comptes.**
