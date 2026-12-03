<template>
  <div class="profile-card">
    <template v-if="profile">
      <div class="profile-head">
        <span class="account-avatar account-avatar-large" aria-hidden="true">{{ initiales }}</span>
        <div class="profile-identity">
          <strong>{{ nomComplet }}</strong>
          <span>{{ profile.email }}</span>
        </div>
      </div>

      <dl class="profile-details">
        <div>
          <dt>Fuseau horaire</dt>
          <dd>{{ profile.timezone }}</dd>
        </div>
        <div v-if="membreDepuis">
          <dt>Membre depuis</dt>
          <dd>{{ membreDepuis }}</dd>
        </div>
      </dl>
    </template>

    <p v-else role="alert" class="profile-status">
      {{ erreur || 'Profil indisponible pour le moment.' }}
    </p>

    <ion-button class="profile-logout" expand="block" fill="outline" color="danger" @click="seDeconnecter">
      <ion-icon slot="start" :icon="logOutOutline" aria-hidden="true" />
      Se déconnecter
    </ion-button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { IonButton, IonIcon, popoverController } from '@ionic/vue';
import { logOutOutline } from 'ionicons/icons';
import { initialesProfil } from '@/utils/format';
import type { UserProfile } from '@/types/todo';

const props = defineProps<{ profile: UserProfile | null; erreur?: string }>();

const initiales = computed(() => (props.profile ? initialesProfil(props.profile) : ''));

const nomComplet = computed(() =>
  [props.profile?.prenom, props.profile?.nom].filter(Boolean).join(' ') || props.profile?.email || ''
);

const membreDepuis = computed(() => {
  const date = props.profile?.createdAt?.toDate?.();
  if (!date) return '';
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(date);
});

// La déconnexion elle-même est gérée par AccountMenu une fois le popover fermé.
function seDeconnecter() {
  void popoverController.dismiss(undefined, 'logout');
}
</script>
