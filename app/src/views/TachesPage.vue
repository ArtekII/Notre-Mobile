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
} from '@ionic/vue';
import { authErrorMessage, currentUser, loadUserProfile, logout } from '@/services/auth';
import type { UserProfile } from '@/services/auth';

const router = useRouter();
const profile = ref<UserProfile | null>(null);
const loadingProfile = ref(false);
const profileError = ref('');
const signingOut = ref(false);
const logoutError = ref('');
let profileRequest = 0;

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
</script>
