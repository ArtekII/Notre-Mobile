<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-title>Nouvelle tâche</ion-title>
        <ion-buttons slot="end">
          <ion-button :disabled="signingOut" @click="disconnect">
            {{ signingOut ? 'Déconnexion…' : 'Se déconnecter' }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <div class="mobile-container">
      <h1>Créer une tâche</h1>
      <p class="intro">Un objectif simple, à votre rythme.</p>
      <p v-if="loadingProfile" role="status">Chargement du profil…</p>
      <div v-if="profileError" role="alert">
        <p>{{ profileError }}</p>
        <ion-button fill="outline" :disabled="loadingProfile" @click="fetchProfile">Réessayer</ion-button>
      </div>
      <p v-if="logoutError" role="alert">{{ logoutError }}</p>

      <ion-button expand="block" fill="outline" router-link="/mes-taches">
        Voir mes tâches
      </ion-button>
      <ion-button expand="block" fill="outline" router-link="/tableau-de-bord">
        Tableau de bord
      </ion-button>

      <!-- ===== Création ===== -->
      <h2>Créer une tâche</h2>

      <div v-if="listeError" role="alert">
        <p>{{ listeError }}</p>
        <ion-button fill="outline" @click="chargerDonnees">Réessayer</ion-button>
      </div>

      <form @submit.prevent="soumettre">
        <ion-list>
          <ion-item>
            <ion-input
              label="Nom de la tâche"
              placeholder="Ex. Marcher 30 minutes"
              enterkeyhint="next"
              label-placement="stacked"
              v-model="formulaire.libelle"
              required
            />
          </ion-item>

          <ion-item>
            <ion-textarea
              label="Description (facultatif)"
              :auto-grow="true"
              label-placement="stacked"
              v-model="description"
            />
          </ion-item>

          <ion-item>
            <ion-input
              label="Valeur"
              label-placement="stacked"
              type="number"
              inputmode="decimal"
              min="0"
              v-model.number="formulaire.valeur"
              required
            />
          </ion-item>

          <ion-item>
            <ion-select
              label="Période"
              label-placement="stacked"
              interface="action-sheet"
              v-model="formulaire.periodeId"
            >
              <ion-select-option v-for="p in periodes" :key="p.id" :value="p.id">
                {{ p.libelle }}
              </ion-select-option>
            </ion-select>
          </ion-item>

          <ion-item>
            <ion-select
              label="Catégorie"
              label-placement="stacked"
              interface="action-sheet"
              placeholder="Aucune"
              v-model="formulaire.categorieId"
            >
              <ion-select-option :value="null">Aucune</ion-select-option>
              <ion-select-option v-for="c in categories" :key="c.id" :value="c.id">
                {{ c.libelle }}
              </ion-select-option>
            </ion-select>
          </ion-item>

          <ion-item v-if="formulaire.periodeId === 'ponctuelle'">
            <ion-input
              label="Date d'échéance"
              label-placement="stacked"
              type="date"
              v-model="formulaire.dateEcheance"
              required
            />
          </ion-item>
        </ion-list>

        <p v-if="formError" role="alert">{{ formError }}</p>
        <p v-if="successMessage" role="status">{{ successMessage }}</p>

        <ion-button expand="block" type="submit" :disabled="creating">
          {{ creating ? 'Création…' : 'Créer la tâche' }}
        </ion-button>
      </form>
      </div>
    </ion-content>
    <MobileNavigation active="create" />
  </ion-page>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import MobileNavigation from '@/components/MobileNavigation.vue';
import { useRouter } from 'vue-router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonList,
  IonPage,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonTitle,
  IonToolbar,
  onIonViewWillEnter,
} from '@ionic/vue';
import { authErrorMessage, currentUser, loadUserProfile, logout } from '@/services/auth';
import { creerTache, type TacheForm } from '@/services/tache';
import { getPeriodes } from '@/services/periodes.service';
import { getCategories } from '@/services/categories.service';
import type { Categorie, Periode, UserProfile } from '@/types/todo';

const router = useRouter();

// ---------- Profil / déconnexion ----------
const profile = ref<UserProfile | null>(null);
const loadingProfile = ref(false);
const profileError = ref('');
const signingOut = ref(false);
const logoutError = ref('');
let profileRequest = 0;

// ---------- Listes déroulantes ----------
const periodes = ref<Periode[]>([]);
const categories = ref<Categorie[]>([]);
const listeError = ref('');

// ---------- Formulaire ----------
const creating = ref(false);
const formError = ref('');
const successMessage = ref('');
const description = ref('');

function formulaireVide(): TacheForm {
  return {
    libelle: '',
    description: null,
    valeur: 1,
    periodeId: 'ponctuelle',
    categorieId: null,
    categorieLibelle: null,
    dateEcheance: null,
  };
}
const formulaire = ref<TacheForm>(formulaireVide());

onIonViewWillEnter(() => {
  profile.value = null;
  logoutError.value = '';
  successMessage.value = '';
  void fetchProfile();
  void chargerDonnees();
});

async function chargerDonnees() {
  const uid = currentUser.value?.uid;
  if (!uid) return;
  listeError.value = '';
  // Chaque chargement est indépendant : l'échec de l'un n'empêche pas l'autre.
  const [p, c] = await Promise.allSettled([getPeriodes(), getCategories(currentUser.value!.uid)]);
  if (currentUser.value?.uid !== uid) return;

  const erreurs: string[] = [];
  if (p.status === 'fulfilled') periodes.value = p.value;
  else { console.error('[periodes]', p.reason); erreurs.push('périodes'); }

  if (c.status === 'fulfilled') categories.value = c.value;
  else { console.error('[categories]', c.reason); erreurs.push('catégories'); }

  if (erreurs.length) {
    listeError.value = `Impossible de charger : ${erreurs.join(', ')}. Détail dans la console.`;
  }
}

async function fetchProfile() {
  const request = ++profileRequest;
  const uid = currentUser.value?.uid;
  if (!uid) return;
  loadingProfile.value = true;
  profileError.value = '';
  try {
    const loadedProfile = await loadUserProfile();
    if (currentUser.value?.uid !== uid || request !== profileRequest) return;
    profile.value = loadedProfile;
  } catch {
    if (currentUser.value?.uid === uid && request === profileRequest) {
      profileError.value = 'Votre compte est connecté, mais votre profil ne peut pas être chargé ou enregistré. Réessayez.';
    }
  } finally {
    if (request === profileRequest) loadingProfile.value = false;
  }
}

async function disconnect() {
  if (signingOut.value) return;
  signingOut.value = true;
  logoutError.value = '';
  try {
    await logout();
    profileRequest++;
    loadingProfile.value = false;
    profile.value = null;
    profileError.value = '';
    await router.replace('/connexion');
  } catch (cause) {
    logoutError.value = authErrorMessage(cause);
  } finally {
    signingOut.value = false;
  }
}

async function soumettre() {
  if (creating.value) return;
  formError.value = '';
  successMessage.value = '';

  const uid = currentUser.value?.uid;
  if (!uid) {
    formError.value = 'Vous devez être connecté.';
    return;
  }

  const f = formulaire.value;
  const valeur = Number(f.valeur);
  if (!f.libelle.trim()) {
    formError.value = 'Le libellé est obligatoire.';
    return;
  }
  if (!Number.isFinite(valeur) || valeur < 0) {
    formError.value = 'La valeur doit être un nombre positif ou nul.';
    return;
  }
  if (f.periodeId === 'ponctuelle' && !f.dateEcheance) {
    formError.value = "La date d'échéance est obligatoire pour une tâche ponctuelle.";
    return;
  }

  const categorie = categories.value.find((c) => c.id === f.categorieId) ?? null;
  const payload: TacheForm = {
    libelle: f.libelle.trim(),
    description: description.value.trim() || null,
    valeur,
    periodeId: f.periodeId,
    categorieId: categorie?.id ?? null,
    categorieLibelle: categorie?.libelle ?? null,
    dateEcheance: f.periodeId === 'ponctuelle' ? f.dateEcheance : null,
  };

  const timezone =
    profile.value?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  creating.value = true;
  try {
    await creerTache(uid, timezone, payload);
    formulaire.value = formulaireVide();
    description.value = '';
    successMessage.value = 'Tâche créée. Retrouvez-la dans « Mes tâches ».';
  } catch (e) {
    console.error('[creerTache]', e);
    formError.value = 'La tâche n’a pas pu être créée. Réessayez.';
  } finally {
    creating.value = false;
  }
}
</script>
<style scoped src="../theme/taches-page.css"></style>
