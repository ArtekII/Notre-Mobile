<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/" text="Retour" />
        </ion-buttons>
        <ion-title>Tableau de bord</ion-title>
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

    <ion-content class="ion-padding">
      <ion-refresher slot="fixed" @ionRefresh="rafraichir">
        <ion-refresher-content />
      </ion-refresher>

      <p v-if="loading && !charge" role="status">Analyse de vos tâches…</p>

      <div v-if="error" role="alert">
        <p>{{ error }}</p>
        <ion-button fill="outline" :disabled="loading" @click="charger">Réessayer</ion-button>
      </div>

      <template v-if="charge && !error">
        <h2 v-if="manquees.length">
          {{ manquees.length }} tâche{{ manquees.length > 1 ? 's' : '' }} non accomplie{{ manquees.length > 1 ? 's' : '' }}
        </h2>
        <p v-else>Aucune tâche non accomplie. Bravo !</p>

        <section v-for="g in groupes" :key="g.id">
          <h3>{{ g.titre }} ({{ g.items.length }})</h3>
          <ion-list>
            <ion-item v-for="m in g.items" :key="m.cle" lines="full">
              <ion-label class="ion-text-wrap">
                <h2>{{ m.tache.libelle }}</h2>
                <p>{{ quand(m) }}</p>
                <p v-if="m.tache.categorieLibelle">{{ m.tache.categorieLibelle }}</p>
                <ion-progress-bar
                  v-if="m.valeurObjectif > 0"
                  :value="Math.min(1, m.valeurRealisee / m.valeurObjectif)"
                  color="warning"
                />
              </ion-label>
              <ion-badge slot="end" color="danger">
                <template v-if="m.valeurObjectif > 0">
                  {{ m.valeurRealisee }} / {{ m.valeurObjectif }}
                </template>
                <template v-else>Non cochée</template>
              </ion-badge>
            </ion-item>
          </ion-list>
        </section>

        <p class="ion-padding-top">
          <small>
            Analyse : {{ FENETRE.journaliere }} derniers jours, {{ FENETRE.hebdomadaire }} dernières semaines,
            {{ FENETRE.mensuelle }} derniers mois, {{ FENETRE.annuelle }} dernières années.
            Une période n'est signalée qu'une fois terminée.
          </small>
        </p>
      </template>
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
  IonProgressBar,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  IonSegment,
  IonSegmentButton,
  onIonViewWillEnter,
} from '@ionic/vue';
import { currentUser, loadUserProfile } from '@/services/auth';
import { getTachesActives } from '@/services/tache';
import { FENETRE, getPeriodesManquees, type PeriodeManquee } from '@/services/manques.service';
import type { Periode, PeriodeId } from '@/types/todo';
import { getPeriodes } from '@/services/periodes.service';

const manquees = ref<PeriodeManquee[]>([]);
const loading = ref(false);
const charge = ref(false); // true une fois le premier calcul terminé
const error = ref('');
const periodes = ref<Periode[]>([]);
const periodeChoisie = ref<string>('toutes');

const GROUPES: { id: PeriodeId; titre: string }[] = [
  { id: 'journaliere', titre: 'Tâches journalières' },
  { id: 'hebdomadaire', titre: 'Tâches hebdomadaires' },
  { id: 'mensuelle', titre: 'Tâches mensuelles' },
  { id: 'annuelle', titre: 'Tâches annuelles' },
  { id: 'ponctuelle', titre: 'Tâches ponctuelles en retard' },
];

const groupes = computed(() =>
  GROUPES
    .filter((g) => periodeChoisie.value === 'toutes' || g.id === periodeChoisie.value)
    .map((g) => ({
      ...g,
      items: manquees.value.filter((m) => m.tache.periodeId === g.id),
    }))
    .filter((g) => g.items.length)
);

// ---------- Affichage des dates ----------
function fmt(iso: string, opts: Intl.DateTimeFormatOptions): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { ...opts, timeZone: 'UTC' });
}

function quand(m: PeriodeManquee): string {
  switch (m.tache.periodeId) {
    case 'journaliere':
      return `Non terminée le ${fmt(m.datePeriode, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
    case 'hebdomadaire':
      return `Non terminée la semaine du ${fmt(m.datePeriode, { weekday: 'long', day: 'numeric', month: 'long' })} au ${fmt(m.dateFin, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
    case 'mensuelle':
      return `Non terminée en ${fmt(m.datePeriode, { month: 'long', year: 'numeric' })}`;
    case 'annuelle':
      return `Non terminée en ${fmt(m.datePeriode, { year: 'numeric' })}`;
    default:
      return `Non terminée : échéance dépassée le ${fmt(m.datePeriode, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
  }
}

// ---------- Chargement ----------
onIonViewWillEnter(() => {
  void charger();
});

async function charger() {
  const uid = currentUser.value?.uid;
  periodes.value = await getPeriodes();
  if (!uid) return;
  loading.value = true;
  error.value = '';
  try {
    let timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    try {
      const profil = await loadUserProfile();
      if (profil?.timezone) timezone = profil.timezone;
    } catch {
      /* fuseau du navigateur par défaut */
    }

    const taches = await getTachesActives(uid);
    const resultat = await getPeriodesManquees(uid, timezone, taches);
    if (currentUser.value?.uid !== uid) return;
    manquees.value = resultat;
    charge.value = true;
  } catch (e) {
    console.error('[tableau de bord]', e);
    error.value = 'Impossible de calculer les tâches non accomplies. Détail dans la console.';
  } finally {
    loading.value = false;
  }
}

async function rafraichir(event: CustomEvent) {
  await charger();
  (event.target as HTMLIonRefresherElement).complete();
}
</script>