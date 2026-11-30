<template>
  <ion-footer>
    <nav aria-label="Navigation principale">
      <router-link v-for="item in items" :key="item.path" :to="item.path"
        :class="{ active: active === item.id }" :aria-current="active === item.id ? 'page' : undefined">
        <ion-icon :icon="item.icon" aria-hidden="true" />
        <span>{{ item.label }}</span>
      </router-link>
    </nav>
  </ion-footer>
</template>
<script setup lang="ts">
import { IonFooter, IonIcon } from '@ionic/vue';
import { RouterLink } from 'vue-router';
import { listOutline, addCircleOutline, statsChartOutline } from 'ionicons/icons';
defineProps<{ active: 'list' | 'create' | 'dashboard' }>();
const items = [
  { id: 'list', path: '/mes-taches', label: 'Mes tâches', icon: listOutline },
  { id: 'create', path: '/taches', label: 'Créer', icon: addCircleOutline },
  { id: 'dashboard', path: '/tableau-de-bord', label: 'Bilan', icon: statsChartOutline },
];
</script>
<style scoped src="../theme/mobile-navigation.css"></style>
