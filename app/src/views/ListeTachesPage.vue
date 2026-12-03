<template>
  <ion-page>
    <ion-header>
  <ion-toolbar>
    <ion-title>Mes tâches</ion-title>
        <ion-buttons slot="end"><ion-button router-link="/gestion-taches">Gérer</ion-button></ion-buttons>
        <AccountMenu />
  </ion-toolbar>
  <ion-toolbar>
    <ion-segment v-model="periodeChoisie" scrollable>
      <ion-segment-button value="toutes"><ion-label>Tout</ion-label></ion-segment-button>
      <ion-segment-button v-for="p in periodes" :key="p.id" :value="String(p.id)">
        <ion-label>{{ p.libelle }}</ion-label>
      </ion-segment-button>
    </ion-segment>
  </ion-toolbar>
</ion-header>

    <ion-content class="ion-padding mobile-content">
      <ion-refresher slot="fixed" @ionRefresh="rafraichir">
        <ion-refresher-content />
      </ion-refresher>

      <div class="mobile-container">
      <p v-if="!charge && !error" role="status">Chargement des tâches…</p>

      <div v-if="error" role="alert">
      <p>{{ error }}</p>
      <ion-button fill="outline" :disabled="loading" @click="charger(true)">Réessayer</ion-button>
    </div>

    <p v-if="actionError" role="alert">{{ actionError }}</p>

      <div v-if="charge && !loading && !error && !tachesTriees.length" class="empty-state">
        <h1>{{ !taches.length ? 'Votre première tâche ?' : periodeChoisie === 'toutes' ? 'Aucune tâche en cours' : 'Aucune tâche pour cette période' }}</h1>
        <p>Créez un objectif pour suivre votre progression.</p>
        <ion-button router-link="/taches">Créer une tâche</ion-button>
      </div>

      <section v-if="tachesTriees.length" class="overview" aria-label="Progression des tâches affichées">
        <span class="eyebrow">À votre rythme</span>
        <h1>Chaque petit pas compte.</h1>
        <p>{{ nombreTerminees }} sur {{ tachesTriees.length }} tâches terminées pour les périodes en cours.</p>
        <ion-progress-bar :value="nombreTerminees / tachesTriees.length" aria-label="Part des tâches terminées" />
      </section>
      <div v-if="tachesTriees.length" class="section-heading">
        <h2>Vos objectifs</h2><span>{{ tachesTriees.length }} au total</span>
      </div>
      <p v-if="tachesTriees.length">Touchez un objectif pour mettre à jour votre progression.</p>

      <ion-list v-if="tachesTriees.length">
        <div v-for="t in tachesTriees" :key="t.id" class="task-entry">
        <ion-item
          :class="{ 'task-complete': estComplete(t) }"
          button
          :detail="false"
          :disabled="enCours.includes(t.id)"
          @click="actionTache(t)"
        >
          <!-- valeur = 0 : case à cocher (affichage seul, le clic est géré par l'item) -->
          <ion-checkbox
            v-if="t.valeur === 0"
            slot="start"
            :checked="estComplete(t)"
            :aria-label="t.libelle"
            class="task-checkbox"
          />

          <ion-label class="ion-text-wrap">
            <h2>{{ t.libelle }}</h2>
            <p v-if="t.description">{{ t.description }}</p>
            <p>
              {{ libellePeriode(t.periodeId) }}
              <template v-if="t.categorieLibelle"> · {{ t.categorieLibelle }}</template>
              <template v-if="t.dateEcheance"> · échéance {{ t.dateEcheance }}</template>
              <template v-if="t.periodeId === 'journaliere' && streakAffiche(t, jour) > 0">
                · série de {{ streakAffiche(t, jour) }} jour{{ streakAffiche(t, jour) > 1 ? 's' : '' }}
              </template>
            </p>
            <ion-progress-bar
              v-if="t.valeur > 0"
              :value="ratio(t)"
              :color="estComplete(t) ? 'success' : 'primary'"
            />
          </ion-label>

          <ion-badge v-if="t.valeur > 0" slot="end" :color="estComplete(t) ? 'success' : 'medium'">
            {{ realisee(t) }} / {{ t.valeur }}
          </ion-badge>
        </ion-item>
        <ion-button class="deactivate-button" fill="clear" size="small"
          :disabled="enCours.includes(t.id)" :aria-label="`Désactiver ${t.libelle}`" @click="confirmerDesactivation(t)">
          Désactiver
        </ion-button>
        </div>
      </ion-list>
      </div>
    </ion-content>
    <MobileNavigation active="list" />
  </ion-page>
</template>

<script setup lang="ts">
import AccountMenu from '@/components/AccountMenu.vue';
import MobileNavigation from '@/components/MobileNavigation.vue';
import { computed, ref } from 'vue';
import {
  IonBadge,
  IonButtons,
  IonButton,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonProgressBar,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  IonSegment,
  IonSegmentButton,
  alertController,
  onIonViewWillEnter,
} from '@ionic/vue';
import { useTodo } from '@/composables/useTodo';
import { currentUser, loadUserProfile } from '@/services/auth';
import { desactiverTache, jourDansFuseau } from '@/services/tache';
import { jourDeInstant, streakAffiche } from '@/services/suivi';
import { enregistrerProgression } from '@/services/occurrences.service';
import type { PeriodeId, Tache } from '@/types/todo';

const todo = useTodo();
const taches = todo.taches;
const periodes = todo.periodes;
const progressions = todo.progressions; // clé = id de la tâche
const loading = todo.chargement;
const charge = todo.charge; // true une fois les tâches chargées avec succès
const error = todo.erreur;
const timezone = ref(Intl.DateTimeFormat().resolvedOptions().timeZone);
const jour = ref(jourDansFuseau(timezone.value)); // aujourd'hui, mis à jour à chaque entrée dans la vue
const actionError = ref('');
const enCours = ref<string[]>([]); // ids des tâches en cours d'enregistrement
const periodeChoisie = ref<string>('toutes');

/**
 * Tâches ponctuelles :
 *  - terminée : visible jusqu'à la fin du jour de sa réalisation (on peut encore la décocher) ;
 *  - échéance dépassée sans être terminée : n'apparaît plus que dans le Bilan.
 */
function visible(t: Tache): boolean {
  if (t.periodeId !== 'ponctuelle') return true;
  const occ = progressions.value[t.id];
  if (occ?.complete) {
    const fin = occ.dateCompletion?.toDate?.();
    const jourFin = fin ? jourDeInstant(fin, timezone.value) : t.dateEcheance;
    return !!jourFin && jourFin >= jour.value;
  }
  return !t.dateEcheance || t.dateEcheance >= jour.value;
}

const tachesTriees = computed(() =>
  taches.value
    .filter(visible)
    .filter((t) => periodeChoisie.value === 'toutes' || t.periodeId === periodeChoisie.value)
    .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
);

const nombreTerminees = computed(() => tachesTriees.value.filter(estComplete).length);

function libellePeriode(id: PeriodeId): string {
  return periodes.value.find((p) => p.id === id)?.libelle ?? id;
}

// ---------- Progression ----------
function realisee(t: Tache): number {
  return progressions.value[t.id]?.valeurRealisee ?? 0;
}
function estComplete(t: Tache): boolean {
  return progressions.value[t.id]?.complete ?? false;
}
function ratio(t: Tache): number {
  return t.valeur > 0 ? Math.min(1, realisee(t) / t.valeur) : 0;
}

// ---------- Chargement ----------
// Les données sont mises en cache dans useTodo : l'entrée dans la vue ne relance
// pas de requête réseau, seul le pull-to-refresh le fait.
onIonViewWillEnter(() => {
  void charger();
});

async function charger(force = false) {
  const uid = currentUser.value?.uid;
  if (!uid) return;

  actionError.value = '';
  // Profil et tâches en parallèle : le profil est en cache et partagé avec useTodo.
  const [profil] = await Promise.all([
    loadUserProfile().catch(() => null), // fuseau du navigateur par défaut
    todo.charger(uid, force),
  ]);
  if (profil?.timezone) timezone.value = profil.timezone;
  jour.value = jourDansFuseau(timezone.value);
}

async function rafraichir(event: CustomEvent) {
  await charger(true);
  (event.target as HTMLIonRefresherElement).complete();
}

async function confirmerDesactivation(t: Tache) {
  const alert = await alertController.create({
    header: 'Désactiver cette tâche ?',
    message: 'Elle quittera vos objectifs actifs. Son historique sera conservé.',
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      { text: 'Désactiver', handler: () => { void desactiver(t); } },
    ],
  });
  await alert.present();
}

async function desactiver(t: Tache) {
  const uid = currentUser.value?.uid;
  if (!uid || enCours.value.includes(t.id)) return;
  enCours.value.push(t.id);
  actionError.value = '';
  try {
    await desactiverTache(uid, t.id);
    if (currentUser.value?.uid === uid) todo.retirerTache(t.id);
  } catch {
    actionError.value = 'Impossible de désactiver cette tâche. Réessayez.';
  } finally {
    enCours.value = enCours.value.filter(id => id !== t.id);
  }
}

// ---------- Compléter une tâche ----------
function actionTache(t: Tache) {
  if (t.valeur === 0) {
    // case à cocher : on bascule
    void enregistrer(t, estComplete(t) ? 0 : 1);
  } else {
    void ouvrirSaisie(t);
  }
}

async function ouvrirSaisie(t: Tache) {
  const alert = await alertController.create({
    header: t.libelle,
    message: `Objectif : ${t.valeur}. Combien en avez-vous fait ?`,
    inputs: [
      { name: 'valeur', type: 'number', min: 0, value: realisee(t), placeholder: '0' },
    ],
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      {
        text: 'Enregistrer',
        handler: (data: { valeur: string }) => {
          const n = Number(data.valeur);
          if (data.valeur === '' || !Number.isFinite(n) || n < 0) return false; // garde l'alerte ouverte
          void enregistrer(t, n);
          return true;
        },
      },
    ],
  });
  await alert.present();
}

async function enregistrer(t: Tache, valeur: number) {
  const uid = currentUser.value?.uid;
  if (!uid || enCours.value.includes(t.id)) return;

  actionError.value = '';
  enCours.value.push(t.id);
  try {
    const { occurrence, streak } = await enregistrerProgression(uid, timezone.value, t, valeur);
    todo.majProgression(t.id, occurrence, streak);
  } catch (e) {
    console.error('[enregistrerProgression]', e);
    actionError.value = 'Votre progression n’a pas pu être enregistrée. Réessayez.';
  } finally {
    enCours.value = enCours.value.filter((id) => id !== t.id);
  }
}
</script>
<style scoped src="../theme/liste-taches-page.css"></style>
