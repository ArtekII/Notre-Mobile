# Modèle Firestore : Application TODO

## 1. Structure des collections

```
users/{uid}                          ← profil (uid = Firebase Auth UID)
 ├── categories/{categorieId}        ← catégories personnalisables
 ├── taches/{tacheId}                ← définition d'une tâche (+ streak)
 ├── occurrences/{tacheId_datePeriode}  ← une instance par période
 └── stats_jour/{YYYY-MM-DD}         ← agrégat pour le dashboard
```

Principes :
- **Tout est sous `users/{uid}`** : isolation naturelle des données et règles de sécurité simples.
- **Pas de mot de passe ni d'email à gérer** : Firebase Authentication s'en charge.
- **Périodes en énumération** dans le code (pas de collection) : `ponctuelle | journaliere | hebdomadaire | mensuelle | annuelle`.
- **`occurrences` à plat** (et non imbriquée dans `taches`) pour pouvoir requêter toutes les tâches d'un jour ou d'un mois en une seule requête.
- **Dénormalisation** (libellé copié dans l'occurrence, etc.) : Firestore n'a pas de JOIN.

---

## 2. Documents

### `users/{uid}`
```json
{
  "email": "jean@mail.com",
  "nom": "Rakoto",
  "prenom": "Jean",
  "dateCreation": "<Timestamp>"
}
```

### `users/{uid}/categories/{categorieId}`
```json
{
  "libelle": "Urgent",
  "ordre": 1
}
```
À créer à l'inscription : Urgent, Important, Pas important.

### `users/{uid}/taches/{tacheId}`
```json
{
  "libelle": "Faire du sport",
  "description": "30 min minimum",
  "valeur": 2,
  "periode": "journaliere",
  "categorieId": "abc123",
  "categorieLibelle": "Important",
  "dateCreation": "<Timestamp>",
  "dateEcheance": null,
  "actif": true,

  "streakActuel": 5,
  "meilleurStreak": 12,
  "derniereCompletion": "2026-11-27"
}
```
`dateEcheance` ne sert que pour les tâches `ponctuelle` (format `YYYY-MM-DD`).

### `users/{uid}/occurrences/{tacheId}_{datePeriode}`
ID déterministe, par exemple `abc123_2026-11-28` : empêche les doublons.

```json
{
  "tacheId": "abc123",
  "libelle": "Faire du sport",
  "periode": "journaliere",
  "categorieId": "abc123",
  "valeur": 2,

  "datePeriode": "2026-11-28",
  "dateDebut": "<Timestamp | null>",
  "dateCompletion": "<Timestamp | null>",
  "dureeMinutes": 45,
  "complete": false
}
```

`datePeriode` (chaîne `YYYY-MM-DD`) = premier jour de la période, selon votre règle :

| Période | datePeriode |
|---|---|
| journalière | le jour lui-même |
| hebdomadaire | le lundi |
| mensuelle | le 1er du mois |
| annuelle | le 1er janvier |
| ponctuelle | la date prévue |

Les chaînes ISO se trient et se comparent correctement, donc les requêtes par plage fonctionnent. Les dates sont à calculer dans le fuseau de l'utilisateur.

### `users/{uid}/stats_jour/{YYYY-MM-DD}`
```json
{
  "total": 6,
  "terminees": 6,
  "taux": 100,
  "valeurTotale": 11,
  "valeurTerminee": 11
}
```
Un jour est « complété à 100 % » quand `taux == 100`.

---

## 3. Logique métier

**Création des occurrences**
- Option simple : le client crée les occurrences du jour à l'ouverture de l'app (`set` avec l'ID déterministe, sans écraser l'existant).
- Option robuste : une Cloud Function planifiée (minuit) crée les occurrences de la période qui commence.

**Complétion d'une tâche** : une seule transaction ou un batch qui :
1. met à jour l'occurrence (`complete = true`, `dateCompletion`, `dureeMinutes`) ;
2. incrémente `stats_jour/{jour}` (`terminees`, recalcul de `taux`) ;
3. met à jour le streak sur la tâche (tâches journalières uniquement) :

```js
if (tache.derniereCompletion === hier)        streak = tache.streakActuel + 1;
else if (tache.derniereCompletion === jour)   streak = tache.streakActuel; // déjà compté
else                                          streak = 1;                  // série cassée

meilleurStreak = Math.max(tache.meilleurStreak, streak);
```

**Streak cassé** : à l'affichage, si `derniereCompletion` est antérieure à hier, afficher 0 (ou le remettre à 0 via la Cloud Function de minuit).

**Dashboard**
- Complétion du mois : `stats_jour` avec `documentId` entre `2026-11-01` et `2026-11-30`.
- Review des tâches et durées : `occurrences` où `complete == true`, filtrées par plage de `datePeriode`.

---

## 4. Index composites

Firestore crée les index simples automatiquement. À déclarer pour les requêtes combinées :

| Collection | Champs |
|---|---|
| `occurrences` | `periode` ASC, `datePeriode` ASC |
| `occurrences` | `complete` ASC, `datePeriode` DESC |
| `occurrences` | `tacheId` ASC, `datePeriode` DESC |

---

## 5. Règles de sécurité (`firestore.rules`)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;

      match /{sousCollection}/{docId} {
        allow read, write: if request.auth != null && request.auth.uid == uid;
      }
    }
  }
}
```
