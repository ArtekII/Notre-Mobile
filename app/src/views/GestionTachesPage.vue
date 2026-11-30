<template>
  <ion-page>
    <ion-header><ion-toolbar>
      <ion-buttons slot="start"><ion-back-button default-href="/mes-taches" text="Retour" /></ion-buttons>
      <ion-title>Gérer les tâches</ion-title><AccountMenu />
    </ion-toolbar></ion-header>
    <ion-content class="ion-padding mobile-content">
      <div class="page-intro"><span class="eyebrow">Vos objectifs évoluent</span>
        <h1>À chaque étape,<br />son objectif.</h1>
        <p>Réactivez une tâche ou créez une nouvelle version sans modifier son historique.</p>
      </div>
      <p v-if="loading" role="status">Chargement…</p>
      <div v-if="error" role="alert"><p>{{ error }}</p><ion-button fill="clear" @click="charger">Réessayer</ion-button></div>
      <section v-for="group in groupes" :key="group.titre">
        <h2>{{ group.titre }} · {{ group.items.length }}</h2>
        <p v-if="!loading && !group.items.length">Aucune tâche dans cette section.</p>
        <ion-list v-if="group.items.length">
          <div v-for="t in group.items" :key="t.id" class="managed-task">
            <ion-item lines="none"><ion-label class="ion-text-wrap"><h2>{{ t.libelle }}</h2>
              <p>{{ t.periodeId }} · Objectif : {{ t.valeur }}</p>
              <p v-if="t.remplaceePar">Version remplacée — conservée pour l’historique.</p>
            </ion-label></ion-item>
            <div v-if="!t.remplaceePar" class="task-actions">
              <ion-button fill="clear" :disabled="!!busy" :router-link="{ path: '/taches', query: { modifier: t.id } }">Modifier</ion-button>
              <ion-button v-if="!t.actif" fill="outline" :disabled="!!busy" @click="reactiver(t)">{{ busy === t.id ? 'Réactivation…' : 'Réactiver' }}</ion-button>
            </div>
          </div>
        </ion-list>
      </section>
    </ion-content>
    <MobileNavigation active="list" />
  </ion-page>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';
import { IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonList, IonItem, IonLabel, IonButton, onIonViewWillEnter } from '@ionic/vue';
import AccountMenu from '@/components/AccountMenu.vue';
import MobileNavigation from '@/components/MobileNavigation.vue';
import { getToutesTaches, reactiverTache } from '@/services/tache';
import { currentUser } from '@/services/auth';
import { useTodo } from '@/composables/useTodo';
import type { Tache } from '@/types/todo';
const taches = ref<Tache[]>([]);
const loading = ref(false);
const error = ref('');
const busy = ref('');
const groupes = computed(() => [
  { titre: 'Actives', items: taches.value.filter(t => t.actif && !t.remplaceePar) },
  { titre: 'Désactivées', items: taches.value.filter(t => !t.actif && !t.remplaceePar) },
  { titre: 'Anciennes versions', items: taches.value.filter(t => t.remplaceePar) },
]);
onIonViewWillEnter(charger);
async function charger() {
  const uid = currentUser.value?.uid;
  if (!uid) return;
  loading.value = true; error.value = '';
  try {
    const result = await getToutesTaches(uid);
    if (currentUser.value?.uid === uid) taches.value = result;
  } catch { error.value = 'Impossible de charger les tâches.'; }
  finally { loading.value = false; }
}
async function reactiver(t: Tache) {
  const uid = currentUser.value?.uid;
  if (!uid || busy.value) return;
  busy.value = t.id; error.value = '';
  try {
    await reactiverTache(uid, t.id);
    if (currentUser.value?.uid !== uid) return;
    t.actif = true;
    await useTodo().charger(uid, true);
  } catch { error.value = 'Impossible de réactiver cette tâche.'; }
  finally { busy.value = ''; }
}
</script>
<style scoped src="../theme/gestion-taches-page.css"></style>
