<template>
  <ion-buttons slot="end">
    <ion-button :disabled="busy" @click="disconnect" aria-label="Se déconnecter">
      <ion-icon slot="icon-only" :icon="logOutOutline" aria-hidden="true" />
    </ion-button>
  </ion-buttons>
</template>
<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { IonButtons, IonButton, IonIcon, toastController } from '@ionic/vue';
import { logOutOutline } from 'ionicons/icons';
import { logout, authErrorMessage } from '@/services/auth';
import { detailCourant } from '@/services/detail.store';
import { useTodo } from '@/composables/useTodo';
const busy = ref(false);
const router = useRouter();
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
