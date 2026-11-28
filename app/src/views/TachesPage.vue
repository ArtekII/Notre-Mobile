<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-title>Mes tâches</ion-title>
        <ion-buttons slot="end">
          <ion-button :disabled="signingOut" @click="disconnect">
            {{ signingOut ? 'Déconnexion…' : 'Se déconnecter' }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <h1>Bienvenue dans TODO</h1>
      <p v-if="profile">{{ profile.prenom }} {{ profile.nom }}</p>
      <p>{{ currentUser?.email }}</p>
      <p v-if="loadingProfile" role="status">Chargement du profil…</p>
      <div v-if="profileError" role="alert">
        <p>{{ profileError }}</p>
        <ion-button fill="outline" :disabled="loadingProfile" @click="fetchProfile">Réessayer</ion-button>
      </div>
      <p v-if="logoutError" role="alert">{{ logoutError }}</p>
      <p>Vos tâches apparaîtront ici.</p>

      <h2>Créer une tâche</h2>

<form @submit.prevent="creerTache">
  <ion-list>

    <ion-item>
      <ion-input
        label="Libellé"
        label-placement="stacked"
        v-model="formulaire.libelle"
        required
      />
    </ion-item>

    <ion-item>
      <ion-textarea
        label="Description"
        label-placement="stacked"
        v-model="formulaire.description"
      />
    </ion-item>

    <ion-item>
      <ion-input
        label="Valeur"
        label-placement="stacked"
        type="number"
        v-model.number="formulaire.valeur"
        required
      />
    </ion-item>

    <ion-item>
      <ion-select
        label="Période"
        v-model="formulaire.periodeId"
      >
        <ion-select-option value="ponctuelle">
          Ponctuelle
        </ion-select-option>

        <ion-select-option value="quotidienne">
          Quotidienne
        </ion-select-option>

        <ion-select-option value="hebdomadaire">
          Hebdomadaire
        </ion-select-option>

        <ion-select-option value="mensuelle">
          Mensuelle
        </ion-select-option>
      </ion-select>
    </ion-item>

    <ion-item>
      <ion-input
        label="Catégorie"
        label-placement="stacked"
        v-model="formulaire.categorieLibelle"
      />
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

  <ion-button expand="block" type="submit">
    Créer la tâche
  </ion-button>
</form>

    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
  onIonViewWillEnter,
  IonInput,
  IonTextarea,
  IonSelect,
  IonSelectOption,
  IonItem,
  IonList,
} from '@ionic/vue';
import { authErrorMessage, currentUser, loadUserProfile, logout } from '@/services/auth';
import type { UserProfile } from '@/types/todo';
import type { TacheForm } from '@/services/tache';

const router = useRouter();
const profile = ref<UserProfile | null>(null);
const loadingProfile = ref(false);
const profileError = ref('');
const signingOut = ref(false);
const logoutError = ref('');
let profileRequest = 0;
const formulaire = ref<TacheForm>({
  libelle: '',
  description: null,
  valeur: 0,
  periodeId: 'ponctuelle',
  categorieId: null,
  categorieLibelle: null,
  dateEcheance: null,
});

onIonViewWillEnter(() => {
  profile.value = null;
  logoutError.value = '';
  void fetchProfile();
});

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

function creerTache() {
  if (!formulaire.value.libelle.trim()) {
    return;
  }

  if (
    formulaire.value.periodeId === 'ponctuelle' &&
    !formulaire.value.dateEcheance
  ) {
    return;
  }

  if (formulaire.value.periodeId !== 'ponctuelle') {
    formulaire.value.dateEcheance = null;
  }

  formulaire.value.valeur = Number(formulaire.value.valeur);

  console.log(formulaire.value);
}
</script>
