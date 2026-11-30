<template>
  <ion-page>
    <ion-header>
  <ion-toolbar>
    <ion-buttons slot="start">
      <ion-back-button default-href="/" text="Retour" />
    </ion-buttons>
    <ion-title>Mes tâches</ion-title>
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
      <ion-toolbar>
        <ion-title>Mes tâches</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <ion-refresher slot="fixed" @ionRefresh="rafraichir">
        <ion-refresher-content />
      </ion-refresher>

      <div class="mobile-container">
      <p v-if="loading && !taches.length" role="status">Chargement des tâches…</p>

      <div v-if="error" role="alert">
      <p>{{ error }}</p>
      <ion-button fill="outline" :disabled="loading" @click="charger">Réessayer</ion-button>
    </div>
    <p v-else-if="!loading && !tachesTriees.length">Vous n'avez encore aucune tâche.</p>
    <p v-if="progressError" role="alert">{{ progressError }}</p>
    <p v-if="actionError" role="alert">{{ actionError }}</p>

      <div v-if="!loading && !error && !tachesTriees.length" class="empty-state">
        <h1>Votre première tâche ?</h1>
        <p>Ajoutez un objectif pour commencer à suivre votre progression.</p>
        <ion-button router-link="/taches">Créer une tâche</ion-button>
      </div>

      <p v-if="tachesTriees.length">
        Touchez une tâche pour renseigner ce que vous avez fait.
      </p>

      <ion-list v-if="tachesTriees.length">
        <ion-item
          v-for="t in tachesTriees"
          :key="t.id"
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
            style="pointer-events: none"
          />

          <ion-label class="ion-text-wrap">
            <h2>{{ t.libelle }}</h2>
            <p v-if="t.description">{{ t.description }}</p>
            <p>
              {{ libellePeriode(t.periodeId) }}
              <template v-if="t.categorieLibelle"> · {{ t.categorieLibelle }}</template>
              <template v-if="t.dateEcheance"> · échéance {{ t.dateEcheance }}</template>
              <template v-if="t.periodeId === 'journaliere' && t.streakActuel > 0">
                · série de {{ t.streakActuel }} jour{{ t.streakActuel > 1 ? 's' : '' }}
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
      </ion-list>
      </div>
    </ion-content>
    <MobileNavigation active="list" />
  </ion-page>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import MobileNavigation from '@/components/MobileNavigation.vue';
import {
  IonBadge,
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
import { currentUser, loadUserProfile } from '@/services/auth';
import { getTachesActives } from '@/services/tache';
import { getPeriodes } from '@/services/periodes.service';
import { enregistrerProgression, getProgressions } from '@/services/occurrences.service';
import { Categorie, type Occurrence, type Periode, type PeriodeId, type Tache } from '@/types/todo';

const taches = ref<Tache[]>([]);
const periodes = ref<Periode[]>([]);
const progressions = ref<Record<string, Occurrence>>({}); // clé = id de la tâche
const timezone = ref(Intl.DateTimeFormat().resolvedOptions().timeZone);
const loading = ref(false);
const error = ref('');
const progressError = ref('');
const actionError = ref('');
const enCours = ref<string[]>([]); // ids des tâches en cours d'enregistrement
const periodeChoisie = ref<string>('toutes');

const tachesTriees = computed(() =>
  taches.value
    .filter((t) => periodeChoisie.value === 'toutes' || t.periodeId === periodeChoisie.value)
    .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
);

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
// Rechargé à chaque entrée dans la vue : une tâche créée entre-temps apparaît.
onIonViewWillEnter(() => {
  void charger();
});

async function charger() {
  const uid = currentUser.value?.uid;
  if (!uid) return;

  loading.value = true;
  error.value = '';
  progressError.value = '';
  actionError.value = '';
  try {
    const [t, p, profil] = await Promise.allSettled([
      getTachesActives(uid),
      getPeriodes(),
      loadUserProfile(),
    ]);
    if (currentUser.value?.uid !== uid) return;

    if (p.status === 'fulfilled') periodes.value = p.value;
    if (profil.status === 'fulfilled' && profil.value?.timezone) {
      timezone.value = profil.value.timezone;
    }

    if (t.status !== 'fulfilled') {
      console.error('[taches]', t.reason);
      error.value = 'Impossible de charger vos tâches. Réessayez.';
      return;
    }
    taches.value = t.value;

    try {
      const prog = await getProgressions(timezone.value, t.value);
      if (currentUser.value?.uid !== uid) return;
      progressions.value = prog;
    } catch (e) {
      console.error('[progressions]', e);
      progressError.value = 'Votre progression n’a pas pu être chargée.';
    }
  } finally {
    loading.value = false;
  }
}

async function rafraichir(event: CustomEvent) {
  await charger();
  (event.target as HTMLIonRefresherElement).complete();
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
    progressions.value = { ...progressions.value, [t.id]: occurrence };
    if (streak) Object.assign(t, streak);
  } catch (e) {
    console.error('[enregistrerProgression]', e);
    actionError.value = 'Votre progression n’a pas pu être enregistrée. Réessayez.';
  } finally {
    enCours.value = enCours.value.filter((id) => id !== t.id);
  }
}
</script>
<style scoped src="../theme/liste-taches-page.css"></style>
