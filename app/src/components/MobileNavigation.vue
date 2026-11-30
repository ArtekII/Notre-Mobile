<template>
  <ion-footer>
    <nav aria-label="Navigation principale">
      <router-link to="/mes-taches" :aria-current="active === 'list' ? 'page' : undefined" :class="{ active: active === 'list' }">
        <ion-icon :icon="listOutline" aria-hidden="true" />
        <span>Mes tâches</span>
      </router-link>
      <router-link to="/taches" :aria-current="active === 'create' ? 'page' : undefined" :class="{ active: active === 'create' }">
        <ion-icon :icon="addCircleOutline" aria-hidden="true" />
        <span>Créer</span>
      </router-link>
    </nav>
  </ion-footer>
</template>

<script setup lang="ts">
import { IonFooter, IonIcon } from '@ionic/vue';
import { RouterLink } from 'vue-router';
import { addCircleOutline, listOutline } from 'ionicons/icons';
defineProps<{ active: 'list' | 'create' }>();
</script>

<style scoped src="../theme/mobile-navigation.css"></style>
