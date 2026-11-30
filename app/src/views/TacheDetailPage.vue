<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/tableau-de-bord" text="Retour" />
        </ion-buttons>
        <ion-title>Détails de la tâche</ion-title>
        <AccountMenu />
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding mobile-content">
      <p v-if="!d">Aucune tâche sélectionnée. Revenez au tableau de bord.</p>
      <ion-button v-if="!d" router-link="/tableau-de-bord">Ouvrir le bilan</ion-button>

      <template v-else>
        <h1>{{ d.libelle }}</h1>
        <p v-if="d.description">{{ d.description }}</p>

        <ion-list lines="full">
          <ion-item>
            <ion-label>
              <p>Statut</p>
              <h3>
                <ion-badge :color="d.accomplie ? 'success' : 'danger'">
                  {{ d.accomplie ? 'Accomplie' : 'Non accomplie' }}
                </ion-badge>
              </h3>
            </ion-label>
          </ion-item>
          <ion-item>
            <ion-label><p>Période</p><h3>{{ d.periode }}</h3></ion-label>
          </ion-item>
          <ion-item>
            <ion-label class="ion-text-wrap"><p>Concerne</p><h3>{{ d.quand }}</h3></ion-label>
          </ion-item>
          <ion-item>
            <ion-label><p>Progression</p><h3>{{ d.progression }}</h3></ion-label>
          </ion-item>
          <ion-item v-if="d.categorie">
            <ion-label><p>Catégorie</p><h3>{{ d.categorie }}</h3></ion-label>
          </ion-item>
          <ion-item v-if="d.completeLe">
            <ion-label class="ion-text-wrap"><p>Terminée le</p><h3>{{ d.completeLe }}</h3></ion-label>
          </ion-item>
          <ion-item v-if="d.duree">
            <ion-label><p>Durée</p><h3>{{ d.duree }}</h3></ion-label>
          </ion-item>
          <ion-item v-if="d.echeance">
            <ion-label><p>Échéance</p><h3>{{ d.echeance }}</h3></ion-label>
          </ion-item>
          <ion-item v-if="d.streak !== null">
            <ion-label>
              <p>Série en cours</p>
              <h3>{{ d.streak }} jour{{ d.streak > 1 ? 's' : '' }}</h3>
            </ion-label>
          </ion-item>
          <ion-item v-if="d.meilleurStreak !== null">
            <ion-label>
              <p>Meilleure série</p>
              <h3>{{ d.meilleurStreak }} jour{{ d.meilleurStreak > 1 ? 's' : '' }}</h3>
            </ion-label>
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
  IonTitle,
  IonToolbar,
} from '@ionic/vue';
import { detailCourant as d } from '@/services/detail.store';
</script>