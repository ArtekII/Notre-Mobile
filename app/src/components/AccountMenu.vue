<template>
  <ion-buttons slot="end">
    <ion-button class="account-avatar-button" :disabled="busy" aria-label="Mon profil" aria-haspopup="dialog" @click="ouvrir">
      <span class="account-avatar" aria-hidden="true">
        <template v-if="initiales">{{ initiales }}</template>
        <ion-icon v-else :icon="personOutline" />
      </span>
    </ion-button>
  </ion-buttons>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { IonButtons, IonButton, IonIcon, popoverController, toastController } from '@ionic/vue';
import { personOutline } from 'ionicons/icons';
import ProfilePopover from '@/components/ProfilePopover.vue';
import { currentUser, loadUserProfile, logout, authErrorMessage } from '@/services/auth';
import { detailCourant } from '@/services/detail.store';
import { useTodo } from '@/composables/useTodo';
import { initialesProfil } from '@/utils/format';
import type { UserProfile } from '@/types/todo';

const busy = ref(false);
const router = useRouter();

// ---------- Profil (mis en cache dans auth.ts : pas de lecture réseau répétée) ----------
const profile = ref<UserProfile | null>(null);
const erreur = ref('');
const initiales = computed(() => (profile.value ? initialesProfil(profile.value) : ''));

async function chargerProfil(): Promise<void> {
  const uid = currentUser.value?.uid;
  if (!uid) return;
  erreur.value = '';
  try {
    const p = await loadUserProfile();
    if (currentUser.value?.uid === uid) profile.value = p;
  } catch {
    if (currentUser.value?.uid === uid) erreur.value = 'Impossible de charger votre profil.';
  }
}

// Recharge à la connexion ou au changement de compte, vide à la déconnexion.
watch(
  () => currentUser.value?.uid,
  (uid) => {
    profile.value = null;
    erreur.value = '';
    if (uid) void chargerProfil();
  },
  { immediate: true }
);

// ---------- Popover ----------
let ouverture = false;

async function ouvrir(event: Event) {
  if (ouverture || busy.value) return;
  ouverture = true;
  try {
    if (!profile.value) await chargerProfil();
    const popover = await popoverController.create({
      component: ProfilePopover,
      componentProps: { profile: profile.value, erreur: erreur.value },
      event,
      alignment: 'end',
      cssClass: 'profile-popover',
    });
    await popover.present();
    ouverture = false;
    const { role } = await popover.onDidDismiss();
    if (role === 'logout') await disconnect();
  } finally {
    ouverture = false;
  }
}

// ---------- Déconnexion ----------
async function disconnect() {
  if (busy.value) return;
  busy.value = true;
  try {
    await logout();
    useTodo().reinitialiser();
    detailCourant.value = null;
    await router.replace('/connexion');
  } catch (error) {
    const toast = await toastController.create({ message: authErrorMessage(error), duration: 4000, color: 'danger' });
    await toast.present();
  } finally { busy.value = false; }
}
</script>

<style src="../theme/account-menu.css"></style>
