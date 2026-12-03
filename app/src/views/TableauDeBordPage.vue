<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-title>Tableau de bord</ion-title>
        <AccountMenu />
      </ion-toolbar>

      <ion-toolbar>
        <ion-segment v-model="vue" @ionChange="onChangeVue">
          <ion-segment-button value="manquees"><ion-label>Non accomplies</ion-label></ion-segment-button>
          <ion-segment-button value="calendrier"><ion-label>Calendrier</ion-label></ion-segment-button>
        </ion-segment>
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

      <!-- ===== Vue : tâches non accomplies ===== -->
      <template v-if="vue === 'manquees'">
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
              <ion-item
                v-for="m in g.items"
                :key="m.cle"
                lines="full"
                button
                :detail="true"
                @click="ouvrirManquee(m)"
              >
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
      </template>

      <!-- ===== Vue : calendrier ===== -->
      <template v-if="vue === 'calendrier'">
        <ion-datetime
          v-model="jourChoisi"
          presentation="date"
          locale="fr-FR"
          :max="aujourdhuiIso()"
        />

        <p v-if="chargementJour" role="status">Chargement…</p>
        <p v-else-if="!accompliesFiltrees.length">Aucune tâche accomplie ce jour-là.</p>

        <ion-list v-else>
          <ion-item
            v-for="a in accompliesFiltrees"
            :key="a.id"
            lines="full"
            button
            :detail="true"
            @click="ouvrirAccomplie(a)"
          >
            <ion-label class="ion-text-wrap">
              <h2>{{ a.libelle }}</h2>
              <p>{{ GROUPES.find((g) => g.id === a.periodeId)?.titre }}</p>
            </ion-label>
            <ion-badge slot="end" color="success">
              <template v-if="a.valeurObjectif > 0">{{ a.valeurRealisee }} / {{ a.valeurObjectif }}</template>
              <template v-else>Faite</template>
            </ion-badge>
          </ion-item>
        </ion-list>
      </template>
    </ion-content>
    <MobileNavigation active="dashboard" />
  </ion-page>
</template>

<script setup lang="ts">
import AccountMenu from '@/components/AccountMenu.vue';
import MobileNavigation from '@/components/MobileNavigation.vue';
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  IonBadge,
  IonButton,
  IonContent,
  IonDatetime,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonProgressBar,
  IonRefresher,
  IonRefresherContent,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
  onIonViewWillEnter,
} from '@ionic/vue';
import { useTodo } from '@/composables/useTodo';
import { currentUser, loadUserProfile } from '@/services/auth';
import { FENETRE, type PeriodeManquee } from '@/services/manques.service';
import { getAccompliesLe, type Accomplie } from '@/services/accomplies.service';
import { detailCourant } from '@/services/detail.store';
import { jourDansFuseau } from '@/services/tache';
import { streakAffiche } from '@/services/suivi';
import type { PeriodeId } from '@/types/todo';

const router = useRouter();

// ---------- État (données partagées, chargées une seule fois par session) ----------
const todo = useTodo();
const manquees = todo.manquees;
const taches = todo.taches;
const periodes = todo.periodes;
const loading = todo.chargement;
const charge = todo.charge;
const error = ref('');
const periodeChoisie = ref<string>('toutes');
const vue = ref<string>('manquees');
const accomplies = ref<Accomplie[]>([]);
const chargementJour = ref(false);
// Fuseau du profil (celui du navigateur en attendant qu'il soit chargé).
const timezone = ref(Intl.DateTimeFormat().resolvedOptions().timeZone);

async function fuseauProfil(): Promise<string> {
  const profil = await loadUserProfile().catch(() => null); // en cache après la 1re lecture
  if (profil?.timezone) timezone.value = profil.timezone;
  return timezone.value;
}

function aujourdhuiIso(): string {
  return jourDansFuseau(timezone.value);
}
const jourChoisi = ref<string>(aujourdhuiIso());

const GROUPES: { id: PeriodeId; titre: string }[] = [
  { id: 'journaliere', titre: 'Tâches journalières' },
  { id: 'hebdomadaire', titre: 'Tâches hebdomadaires' },
  { id: 'mensuelle', titre: 'Tâches mensuelles' },
  { id: 'annuelle', titre: 'Tâches annuelles' },
  { id: 'ponctuelle', titre: 'Tâches ponctuelles en retard' },
];

// ---------- Listes filtrées ----------
const groupes = computed(() =>
  GROUPES
    .filter((g) => periodeChoisie.value === 'toutes' || g.id === periodeChoisie.value)
    .map((g) => ({
      ...g,
      items: manquees.value.filter((m) => m.tache.periodeId === g.id),
    }))
    .filter((g) => g.items.length)
);

const accompliesFiltrees = computed(() =>
  accomplies.value.filter(
    (a) => periodeChoisie.value === 'toutes' || a.periodeId === periodeChoisie.value
  )
);

// ---------- Calendrier ----------
let jourEnCours: { jour: string; promesse: Promise<void> } | null = null;

async function chargerJour() {
  const uid = currentUser.value?.uid;
  if (!uid) return;

  const jour = jourChoisi.value.slice(0, 10);
  if (jourEnCours?.jour === jour) return jourEnCours.promesse;

  const promesse = (async () => {
    chargementJour.value = true;
    try {
      accomplies.value = await getAccompliesLe(uid, jour, await fuseauProfil());
    } catch (e) {
      console.error('[accomplies]', e);
      accomplies.value = [];
    } finally {
      chargementJour.value = false;
    }
  })();

  jourEnCours = { jour, promesse };
  try {
    await promesse;
  } finally {
    if (jourEnCours?.promesse === promesse) jourEnCours = null;
  }
}

// Le changement d'onglet est géré par onChangeVue : ici on ne surveille que la date,
// pour éviter deux chargements quand on entre dans la vue « Calendrier ».
watch(jourChoisi, () => {
  if (vue.value === 'calendrier') void chargerJour();
});

function onChangeVue(event: CustomEvent) {
  if (event.detail.value === 'calendrier') void chargerJour();
}

// ---------- Affichage des dates ----------
function fmt(iso: string, opts: Intl.DateTimeFormatOptions): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { ...opts, timeZone: 'UTC' });
}

function quandPeriode(
  periodeId: PeriodeId,
  datePeriode: string,
  dateFin: string | null,
  prefixe: string
): string {
  const long = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } as const;
  switch (periodeId) {
    case 'journaliere':
      return `${prefixe} le ${fmt(datePeriode, long)}`;
    case 'hebdomadaire':
      return dateFin
        ? `${prefixe} la semaine du ${fmt(datePeriode, { weekday: 'long', day: 'numeric', month: 'long' })} au ${fmt(dateFin, long)}`
        : `${prefixe} la semaine du ${fmt(datePeriode, long)}`;
    case 'mensuelle':
      return `${prefixe} en ${fmt(datePeriode, { month: 'long', year: 'numeric' })}`;
    case 'annuelle':
      return `${prefixe} en ${fmt(datePeriode, { year: 'numeric' })}`;
    default:
      return `${prefixe} : échéance le ${fmt(datePeriode, long)}`;
  }
}

function quand(m: PeriodeManquee): string {
  return quandPeriode(m.tache.periodeId, m.datePeriode, m.dateFin, 'Non terminée');
}

function formatDuree(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

// ---------- Ouverture de la page de détails ----------
function libellePeriode(id: PeriodeId): string {
  return periodes.value.find((p) => p.id === id)?.libelle ?? id;
}

function progression(realisee: number, objectif: number, accomplie: boolean): string {
  return objectif > 0 ? `${realisee} / ${objectif}` : accomplie ? 'Faite' : 'Non cochée';
}

function ouvrirManquee(m: PeriodeManquee) {
  const t = m.tache;
  detailCourant.value = {
    libelle: t.libelle,
    description: t.description,
    periode: libellePeriode(t.periodeId),
    categorie: t.categorieLibelle,
    accomplie: false,
    quand: quand(m),
    progression: progression(m.valeurRealisee, m.valeurObjectif, false),
    completeLe: null,
    duree: null,
    echeance: t.dateEcheance ? fmt(t.dateEcheance, { day: 'numeric', month: 'long', year: 'numeric' }) : null,
    streak: t.periodeId === 'journaliere' ? streakAffiche(t, aujourdhuiIso()) : null,
    meilleurStreak: t.periodeId === 'journaliere' ? t.meilleurStreak : null,
  };
  void router.push('/tache-detail');
}

function ouvrirAccomplie(a: Accomplie) {
  const t = taches.value.find((x) => x.id === a.tacheId);
  detailCourant.value = {
    libelle: a.libelle,
    description: t?.description ?? null,
    periode: libellePeriode(a.periodeId),
    categorie: a.categorieLibelle ?? t?.categorieLibelle ?? null,
    accomplie: true,
    quand: quandPeriode(a.periodeId, a.datePeriode, null, 'Accomplie'),
    progression: progression(a.valeurRealisee, a.valeurObjectif, true),
    completeLe: a.dateCompletion
      ? a.dateCompletion.toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: timezone.value })
      : null,
    duree: a.dureeMinutes != null ? formatDuree(a.dureeMinutes) : null,
    echeance: t?.dateEcheance ? fmt(t.dateEcheance, { day: 'numeric', month: 'long', year: 'numeric' }) : null,
    streak: t && a.periodeId === 'journaliere' ? streakAffiche(t, aujourdhuiIso()) : null,
    meilleurStreak: t && a.periodeId === 'journaliere' ? t.meilleurStreak : null,
  };
  void router.push('/tache-detail');
}

// ---------- Chargement ----------
onIonViewWillEnter(() => {
  void charger();
  if (vue.value === 'calendrier') void chargerJour();
});

async function charger(force = false) {
  const uid = currentUser.value?.uid;
  if (!uid) return;

  error.value = '';
  try {
    // Profil et tâches en parallèle. Le store évite de relire Firestore si les
    // données sont déjà en cache.
    const [profil] = await Promise.all([
      loadUserProfile().catch(() => null), // fuseau du navigateur par défaut
      todo.charger(uid, force),
    ]);
    if (profil?.timezone) timezone.value = profil.timezone;
    if (currentUser.value?.uid !== uid) return;
    if (todo.erreur.value) {
      error.value = todo.erreur.value;
      return;
    }
    await todo.chargerManquees(uid, timezone.value, force);
  } catch (e) {
    console.error('[tableau de bord]', e);
    error.value = 'Impossible de calculer les tâches non accomplies. Détail dans la console.';
  }
}

async function rafraichir(event: CustomEvent) {
  await charger(true);
  if (vue.value === 'calendrier') await chargerJour();
  (event.target as HTMLIonRefresherElement).complete();
}
</script>