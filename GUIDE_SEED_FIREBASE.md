# Initialiser Firestore avec un script TypeScript

Ce guide décrit comment préparer des données de départ (« seed ») dans un émulateur Firestore, puis les utiliser dans une application. La méthode s'adapte à d'autres projets : installer les dépendances, configurer le projet et le port, démarrer l'émulateur, puis exécuter le script.

Les exemples utilisent le projet `todo-d580e` et la structure de ce dépôt. Les lanceurs `seed` et `clear` ciblent l'émulateur local ; les lanceurs `seed-online` ciblent Firestore en ligne.

## 1. Repérer les fichiers et les dossiers

```text
Notre-Mobile/
├── firebase.json          # Configuration des émulateurs
├── firestore.rules        # Règles Firestore
├── scripts/               # Lanceurs depuis la racine du dépôt
│   ├── seed.bat           # Initialisation locale sous Windows
│   ├── seed.sh            # Initialisation locale sous shell Unix
│   ├── seed-online.bat    # Initialisation en ligne sous Windows
│   ├── seed-online.sh     # Initialisation en ligne sous shell Unix
│   ├── seed-categories.bat # Catégories locales sous Windows
│   ├── seed-categories.sh # Catégories locales sous shell Unix
│   ├── seed-categories-online.bat # Catégories en ligne sous Windows
│   ├── seed-categories-online.sh  # Catégories en ligne sous shell Unix
│   ├── clear.bat          # Nettoyage local sous Windows
│   └── clear.sh           # Nettoyage local sous shell Unix
└── app/
    ├── package.json       # Dépendances Node.js
    ├── .env.local         # Configuration de l'application Vue
    └── scripts/
        ├── seed.ts        # Code qui écrit les données
        ├── seed-categories.ts # Ajout des catégories manquantes
        └── clear.ts       # Code qui supprime les cibles demandées
```

Lancer les émulateurs depuis la racine, où se trouve `firebase.json`. Installer les dépendances et exécuter directement `seed.ts` depuis `app`, où se trouve `package.json`. Les lanceurs se placent automatiquement dans `app`, même si leur chemin contient des espaces.

## 2. Préparer l'environnement une seule fois

Installer Node.js et un JDK Java compatible avec l'émulateur Firestore. Ce dépôt demande Node.js **22.12 ou supérieur** dans `app/package.json` ; un JDK 21 convient pour préparer l'environnement.

Vérifier les outils dans un terminal :

```text
node --version
npm --version
java -version
```

Depuis la racine du dépôt, installer les dépendances de l'application :

```sh
cd app
npm install
cd ..
```

Dans un nouveau projet où elles ne sont pas encore déclarées, ajouter les dépendances du seed depuis le dossier contenant son `package.json` :

```sh
npm i -D firebase-admin tsx
```

`firebase-admin` écrit dans Firestore ; `tsx` exécute le fichier TypeScript. Cette installation ne doit pas être répétée à chaque lancement. Les commandes suivantes utilisent `npx firebase-tools`, sans imposer une installation globale de la CLI ; le premier lancement peut télécharger les outils nécessaires.

Dans ce dépôt, `firebase.json` est déjà configuré. Pour un autre projet qui ne possède pas cette configuration, lancer `npx firebase-tools init emulators` depuis sa racine et sélectionner les services nécessaires.

## 3. Choisir les paramètres

| Paramètre | Valeur dans ce dépôt | Rôle |
| --- | --- | --- |
| ID du projet | `todo-d580e` | Identifie les données utilisées |
| `FIRESTORE_EMULATOR_HOST` | `127.0.0.1:8080` | Adresse de l'émulateur, sans `http://` |
| `FIREBASE_PROJECT_ID` | `todo-d580e` | Variable lue par notre `seed.ts` |
| `GCLOUD_PROJECT` | `todo-d580e` | Variable de projet reconnue par le SDK Admin |
| Port Authentication | `9099` | Émulateur d'authentification utilisé par l'application |

Utiliser le même ID pour la commande de démarrage, le seed et `VITE_FIREBASE_PROJECT_ID` dans `app/.env.local`. [Connexion du SDK Admin à l'émulateur](https://firebase.google.com/docs/emulator-suite/connect_firestore#admin_sdks).

Les fichiers `scripts/seed.bat` et `scripts/seed.sh` fixent actuellement eux-mêmes l'ID et l'adresse. Pour les réutiliser sur un autre projet, modifier leurs affectations ainsi que les commandes ci-dessous. Une variable définie auparavant dans le terminal sera remplacée par ces lanceurs. Adapter aussi le chemin `../app` si la structure change.

## 4. Démarrer les émulateurs dans un premier terminal

Se placer à la racine du dépôt. Sous Windows, par exemple :

```powershell
cd "C:\Users\HP Pavilion\Documents\GitHub\Notre-Mobile"
```

Lancer ensuite :

```sh
npx firebase-tools emulators:start --only auth,firestore --project todo-d580e
```

Attendre le message **« All emulators ready »** et laisser ce terminal ouvert. Les lanceurs de seed ne démarrent pas les émulateurs. Pour un seed utilisant seulement Firestore, `--only firestore` suffit ; l'application de ce dépôt utilise également Authentication.

## 5. Exécuter le seed dans un deuxième terminal

Se placer à nouveau à la racine du dépôt et choisir la commande correspondant au terminal.

### Windows PowerShell

```powershell
.\scripts\seed.bat
```

Il est aussi possible de double-cliquer sur `seed.bat` dans le dossier `scripts`. Sa fenêtre reste ouverte avec `pause` pour permettre de lire le résultat ; appuyer sur une touche après la fin du script.

### Git Bash, Linux ou macOS

```sh
sh scripts/seed.sh
```

Cette commande ne nécessite pas de rendre le fichier exécutable avec `chmod`.

### Exécution manuelle sans lanceur

Depuis la racine, sous PowerShell :

```powershell
cd app
$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
$env:FIREBASE_PROJECT_ID="todo-d580e"
$env:GCLOUD_PROJECT=$env:FIREBASE_PROJECT_ID
npx tsx scripts/seed.ts
```

Depuis la racine, sous un shell Unix ou Git Bash :

```sh
cd app
export FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
export FIREBASE_PROJECT_ID="todo-d580e"
export GCLOUD_PROJECT="$FIREBASE_PROJECT_ID"
npx tsx scripts/seed.ts
```

Garder chaque affectation sur une seule ligne. `seed.ts` utilise `process.env` : il ne charge pas automatiquement `app/.env.local`.

## 6. Vérifier le résultat

Le message de succès attendu est :

```text
Seed terminé.
```

Le script actuel écrit cinq documents dans `periodes` : `ponctuelle`, `journaliere`, `hebdomadaire`, `mensuelle` et `annuelle`. Leurs identifiants sont fixes : relancer le seed réécrit ces documents sans créer de doublons. Les champs concernés reprennent les valeurs du script.

Pour lire cette collection depuis PowerShell pendant que l'émulateur fonctionne :

```powershell
Invoke-RestMethod -Uri 'http://127.0.0.1:8080/v1/projects/todo-d580e/databases/(default)/documents/periodes'
```

L'interface graphique des émulateurs est activée sur [http://localhost:4000](http://localhost:4000) dans le `firebase.json` actuel. Ouvrir son onglet Firestore pour consulter les données locales. Ces écritures ne s'affichent pas dans la console Firebase du projet hébergé.

Le script peut aussi créer les catégories `Urgent`, `Important` et `Pas important` si `SEED_UID` est défini. Depuis la racine, sous PowerShell :

```powershell
$env:SEED_UID="uid-de-votre-utilisateur-local"
.\scripts\seed.bat
```

Sous Git Bash, Linux ou macOS :

```sh
SEED_UID="uid-de-votre-utilisateur-local" sh scripts/seed.sh
```

Utiliser l'UID de l'utilisateur de l'émulateur Authentication. Le seed ne crée pas ce compte. Dans l'implémentation actuelle, les catégories sont écrites dans la collection racine `categories`, avec un champ `userId` ; adapter le code si l'application attend des sous-collections sous `users/{uid}`.

## 7. Utiliser les données dans l'application

Dans `app/.env.local`, conserver les paramètres Firebase requis par l'application et définir :

```dotenv
VITE_FIREBASE_PROJECT_ID=todo-d580e
VITE_USE_FIREBASE_EMULATORS=true
```

Dans un troisième terminal, depuis la racine :

```sh
cd app
npm run dev
```

Redémarrer Vite après toute modification de `.env.local`. L'application utilise alors les émulateurs Firestore et Authentication configurés dans `app/src/services/firebase.ts`. Les deux premiers terminaux restent disponibles pour les émulateurs et le seed.

## 8. Résoudre les erreurs courantes

| Symptôme | Cause ou vérification | Action |
| --- | --- | --- |
| Le seed reste après l'affichage du projet et du port | L'émulateur peut être arrêté ou inaccessible | Arrêter le seed avec `Ctrl+C`, démarrer les émulateurs, attendre leur disponibilité, puis relancer |
| `Metadata string value ... contains illegal characters` | L'ID du projet contient un retour à la ligne ou un caractère indésirable | Réaffecter l'ID sur une seule ligne, puis réaffecter `GCLOUD_PROJECT` |
| `seed.ts` introuvable | Mauvais chemin ou fichier absent | Vérifier `app/scripts/seed.ts` ; la commande d'exécution ne crée pas ce fichier |
| `tsx` ou une dépendance manque | Dépendances absentes dans `app` | Lancer `npm install` dans `app`, ou ajouter `firebase-admin` et `tsx` si nécessaire |
| `java` introuvable | JDK absent du `PATH` | Installer un JDK compatible, puis rouvrir le terminal |
| Port 8080 déjà utilisé | Autre service ou autre émulateur déjà démarré | Identifier le service ; réutiliser le bon émulateur ou adapter les ports dans toutes les configurations concernées |
| Le seed réussit mais l'application ne voit rien | ID de projet, mode émulateur ou chemin de collection différent | Vérifier `.env.local`, redémarrer Vite et comparer les collections lues avec celles écrites par le seed |
| `seed.sh` affiche des erreurs avec `\r` | Fichier enregistré avec des fins de ligne Windows | Enregistrer `seed.sh` avec des fins de ligne LF dans l'éditeur |

Pour vérifier le port sous PowerShell :

```powershell
Test-NetConnection 127.0.0.1 -Port 8080
```

`TcpTestSucceeded: True` confirme une connexion TCP au port ; cela ne garantit pas à lui seul qu'il s'agit du bon service Firestore.

Les avertissements `npm warn` affichés à l'installation ne prouvent pas un échec du seed. Lire l'erreur produite par son exécution pour identifier la cause.

## 9. Conserver les données entre deux sessions

Pour exporter les données à l'arrêt, utiliser cette commande à la place du démarrage simple, depuis la racine :

```sh
npx firebase-tools emulators:start --only auth,firestore --project todo-d580e --export-on-exit=./emulator-data
```

Arrêter les émulateurs avec `Ctrl+C` et laisser l'export se terminer. Lors d'une session suivante, après création de cet export :

```sh
npx firebase-tools emulators:start --only auth,firestore --project todo-d580e --import=./emulator-data --export-on-exit=./emulator-data
```

Sans export et import, ne pas compter sur la conservation des données après l'arrêt. [Options de démarrage, d'export et d'import Firebase](https://firebase.google.com/docs/emulator-suite/install_and_configure#start_up_emulators).

## 10. Réutiliser la méthode dans un autre projet

1. Repérer le dossier contenant `package.json` et y installer `firebase-admin` et `tsx`.
2. Créer un `scripts/seed.ts` adapté aux collections de l'application et attendre la fin des écritures avant d'annoncer le succès.
3. Privilégier des identifiants fixes si le script doit pouvoir être relancé sans doublons.
4. Configurer les émulateurs à la racine du projet.
5. Adapter l'ID, le port et le chemin de l'application dans les lanceurs.
6. Démarrer les émulateurs, lancer le seed, puis vérifier les documents et leur lecture par l'application.

Le fonctionnement général reste le même : **préparer → démarrer → initialiser les données → vérifier → lancer l'application**.

## 11. Initialiser la collection partagée dans Firestore en ligne

Les lanceurs `scripts/seed-online.bat` et `scripts/seed-online.sh` ciblent le projet **`todo-d580e` en ligne**. Ils désactivent la connexion à l'émulateur et initialisent uniquement `periodes`, en supprimant un éventuel `SEED_UID` hérité du terminal. Ils utilisent le même `app/scripts/seed.ts` que les lanceurs locaux.

Dans la console Firebase du projet, ouvrir **Paramètres du projet → Comptes de service → Générer une nouvelle clé privée**. Conserver le fichier JSON téléchargé hors du dépôt Git et du dossier de l'application ; ne pas le partager dans le code. [Authentification du SDK Admin](https://firebase.google.com/docs/admin/setup#initialize_the_sdk_in_non-google_environments).

Depuis la racine, sous PowerShell :

```powershell
.\scripts\seed-online.bat "C:\Users\HP Pavilion\firebase-keys\todo-d580e.json"
```

Sous Linux ou macOS :

```sh
sh scripts/seed-online.sh "/chemin/cle-firebase.json"
```

Sous Git Bash sur Windows, par exemple :

```sh
sh scripts/seed-online.sh "/c/Users/HP Pavilion/firebase-keys/todo-d580e.json"
```

Adapter le chemin à l'emplacement réel du fichier. Les lanceurs acceptent aussi un chemin relatif au dossier depuis lequel ils sont appelés. Ils n'affichent pas le contenu de la clé.

Aucun émulateur n'est nécessaire. Après le message **« Seed terminé. »**, vérifier **Firestore Database → Données → periodes** dans la console Firebase. Les cinq documents sont créés ou réécrits avec les valeurs définies par le script. Pour cibler un autre projet, modifier `FIREBASE_PROJECT_ID` dans les lanceurs et utiliser une clé disposant des droits correspondants.

## 12. Nettoyer les données de l'émulateur avec clear.ts

Les lanceurs `scripts/clear.bat` et `scripts/clear.sh` configurent toujours l'émulateur `127.0.0.1:8080` et le projet `todo-d580e`, puis transmettent les cibles à `app/scripts/clear.ts`. Aucune clé Admin n'est nécessaire. Les lanceurs locaux ignorent une éventuelle clé définie dans le terminal.

Démarrer les émulateurs comme à l'étape 4, puis utiliser un deuxième terminal depuis la racine du dépôt.

Sous PowerShell, pour supprimer une collection :

```powershell
.\scripts\clear.bat periodes
```

Pour supprimer seulement un document :

```powershell
.\scripts\clear.bat periodes/journaliere
```

Pour supprimer plusieurs cibles :

```powershell
.\scripts\clear.bat periodes categories
```

Sous Git Bash, Linux ou macOS, les commandes équivalentes sont :

```sh
sh scripts/clear.sh periodes
sh scripts/clear.sh periodes/journaliere
sh scripts/clear.sh periodes categories
```

Choisir une de ces commandes selon les données à supprimer. Le script supprime également les sous-collections des cibles données. Il n'effectue pas de confirmation dans l'émulateur ; sans cible, le lanceur affiche l'utilisation et ne lance aucune suppression. Un message `Supprimé : ...` confirme la fin de chaque cible.

Pour recréer ensuite les périodes par défaut :

```powershell
.\scripts\seed.bat
```

Ou sous shell Unix :

```sh
sh scripts/seed.sh
```

## 13. Initialiser les catégories des utilisateurs existants

Les catégories par défaut sont définies dans `app/src/constants/constants_categories.ts`. Ce fichier est partagé par les deux scripts de seed et par `app/src/services/categories.service.ts`. Le service contient les opérations utilisées par l'application ; il ne s'exécute pas automatiquement lorsqu'on lance un seed.

`app/scripts/seed-categories.ts` parcourt les profils de la collection Firestore `users` et crée les catégories manquantes dans la collection racine `categories`, avec un champ `userId`. Il conserve les documents déjà présents, y compris les libellés personnalisés. Le script ne crée pas les comptes Authentication ni les profils Firestore : il faut qu'au moins un profil existe dans `users`, dans la base ciblée.

Depuis la racine, avec les émulateurs démarrés, sous PowerShell :

```powershell
# Tous les profils users locaux
.\scripts\seed-categories.bat

# Un seul profil local : remplacer par son UID
.\scripts\seed-categories.bat "UID_UTILISATEUR"
```

Sous Git Bash, Linux ou macOS :

```sh
sh scripts/seed-categories.sh
sh scripts/seed-categories.sh "UID_UTILISATEUR"
```

Pour Firestore en ligne, fournir la clé Admin du projet comme pour le seed des périodes :

```powershell
# Tous les profils users en ligne
.\scripts\seed-categories-online.bat "C:\chemin\cle-firebase.json"

# Un seul profil en ligne
.\scripts\seed-categories-online.bat "C:\chemin\cle-firebase.json" "UID_UTILISATEUR"
```

Sous shell Unix, choisir le chemin de clé correspondant à son système :

```sh
sh scripts/seed-categories-online.sh "/chemin/cle-firebase.json"
sh scripts/seed-categories-online.sh "/chemin/cle-firebase.json" "UID_UTILISATEUR"
```

Choisir la commande correspondant à la base et aux profils à traiter. Le message final indique le nombre d'utilisateurs traités et de catégories créées. `0 utilisateur(s)` signifie qu'aucun profil `users` correspondant n'a été trouvé dans cette base ; `0 catégorie(s)` peut aussi signifier que les catégories existent déjà.

Pour préserver les catégories personnalisées, privilégier ces nouveaux lanceurs pour les catégories : l'ancien mode `SEED_UID` de `seed.ts` réécrit les catégories par défaut du profil indiqué.
