<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/" text="Retour" />
        </ion-buttons>
        <ion-title>Mes tâches</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <ion-refresher slot="fixed" @ionRefresh="rafraichir">
        <ion-refresher-content />
      </ion-refresher>

      <p v-if="loading && !taches.length" role="status">Chargement des tâches…</p>

      <div v-if="error" role="alert">
        <p>{{ error }}</p>
        <ion-button fill="outline" :disabled="loading" @click="charger">Réessayer</ion-button>
      </div>

      <p v-else-if="!loading && !tachesTriees.length">
        Vous n'avez encore aucune tâche.
      </p>

      <ion-list v-if="tachesTriees.length">
        <ion-item v-for="t in tachesTriees" :key="t.id">
          <ion-label class="ion-text-wrap">
            <h2>{{ t.libelle }}</h2>
            <p v-if="t.description">{{ t.description }}</p>
            <p>
              {{ libellePeriode(t.periodeId) }}
              <template v-if="t.categorieLibelle"> · {{ t.categorieLibelle }}</template>
              <template v-if="t.dateEcheance"> · échéance {{ t.dateEcheance }}</template>
            </p>
          </ion-label>
          <ion-badge slot="end">{{ t.valeur }}</ion-badge>
        </ion-item>
      </ion-list>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  onIonViewWillEnter,
} from '@ionic/vue';
import { currentUser } from '@/services/auth';
import { getTachesActives } from '@/services/tache';
import { getPeriodes } from '@/services/periodes.service';
import type { Periode, PeriodeId, Tache } from '@/types/todo';

const taches = ref<Tache[]>([]);
const periodes = ref<Periode[]>([]);
const loading = ref(false);
const error = ref('');

const tachesTriees = computed(() =>
  [...taches.value].sort(
    (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
  )
);

function libellePeriode(id: PeriodeId): string {
  return periodes.value.find((p) => p.id === id)?.libelle ?? id;
}

// Rechargé à chaque entrée dans la vue : une tâche créée entre-temps apparaît.
onIonViewWillEnter(() => {
  void charger();
});

async function charger() {
  const uid = currentUser.value?.uid;
  if (!uid) return;
  loading.value = true;
  error.value = '';
  try {
    const [t, p] = await Promise.allSettled([getTachesActives(uid), getPeriodes()]);
    if (currentUser.value?.uid !== uid) return;

    if (p.status === 'fulfilled') periodes.value = p.value;

    if (t.status === 'fulfilled') {
      taches.value = t.value;
    } else {
      console.error('[taches]', t.reason);
      error.value = 'Impossible de charger vos tâches. Réessayez.';
    }
  } finally {
    loading.value = false;
  }
}

async function rafraichir(event: CustomEvent) {
  await charger();
  (event.target as HTMLIonRefresherElement).complete();
}
</script>