# Fonctionnalités : application TODO

L'utilisateur se connecte à son profil et organise ses tâches ponctuelles ou récurrentes.

## Fonctionnalités

- Créer, modifier et archiver des tâches avec un libellé, une description, une échéance et une catégorie.
- Choisir une fréquence : ponctuelle, journalière, hebdomadaire, mensuelle ou annuelle. Les tâches mensuelles sont prévues le premier jour du mois.
- Suivre une tâche selon sa `valeur`, qui représente l'objectif :
  - `valeur = 0` : une case à cocher suffit pour terminer la tâche.
  - `valeur > 0` : un champ numérique permet de saisir la quantité réalisée. Exemple : « Boire 10 verres d'eau », avec `valeur = 10` et `unite = "verres"`.
- Consulter un tableau de bord : tâches prévues, tâches terminées et progression.
- Consulter l'historique et le délai entre le début de chaque occurrence et sa réalisation.
- Suivre une série (streak) par tâche journalière : nombre de jours consécutifs où son objectif est atteint à 100 %.

## Règles de suivi

- `valeur` est un nombre positif ou nul. La quantité réalisée est enregistrée séparément et ne peut pas être négative.
- Pour une tâche quantitative, l'objectif est atteint lorsque la quantité réalisée est supérieure ou égale à `valeur`. La progression affichée est plafonnée à 100 %.
- Chaque répétition possède son propre suivi : terminer la tâche aujourd'hui ne termine pas celle de demain.
- Les dates et les streaks suivent le fuseau horaire du profil. Une journée prévue non terminée interrompt la série.
- Le délai de réalisation mesure le temps écoulé, pas le temps de travail actif.

## Conception des données

Firebase Authentication gère la connexion et les mots de passe. Cloud Firestore stocke les données, accessibles uniquement à leur propriétaire :

- `users/{uid}` : nom, prénom, fuseau horaire.
- `users/{uid}/tasks/{taskId}` : libellé, description, valeur, unité, fréquence, date de début, échéance, catégorie, date de création, date d'archivage.
- `users/{uid}/occurrences/{occurrenceId}` : tâche associée, date prévue, début, échéance, objectif et unité de cette occurrence, quantité réalisée, état de la case à cocher, date de réalisation.

Les catégories peuvent être, par exemple, études, santé ou personnel. L'urgence et l'importance sont deux propriétés distinctes de la tâche.
