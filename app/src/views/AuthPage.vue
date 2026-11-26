<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ registration ? 'Inscription' : 'Connexion' }}</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <form class="auth-form" @submit.prevent="submit">
        <h1>{{ registration ? 'Créer un compte' : 'Bienvenue dans TODO' }}</h1>

        <template v-if="registration">
          <label>
            Prénom
            <input v-model="prenom" autocomplete="given-name" required maxlength="100" :disabled="busy" />
          </label>
          <label>
            Nom
            <input v-model="nom" autocomplete="family-name" required maxlength="100" :disabled="busy" />
          </label>
        </template>

        <label>
          Adresse e-mail
          <input v-model="email" type="email" autocomplete="email" autocapitalize="none" required :disabled="busy" />
        </label>
        <label>
          Mot de passe
          <input
            v-model="password"
            type="password"
            :autocomplete="registration ? 'new-password' : 'current-password'"
            :minlength="registration ? 6 : undefined"
            required
            :disabled="busy"
          />
        </label>
        <label v-if="registration">
          Confirmer le mot de passe
          <input v-model="confirmation" type="password" autocomplete="new-password" required :disabled="busy" />
        </label>

        <p v-if="error" class="error-message" role="alert">{{ error }}</p>

        <ion-button type="submit" expand="block" :disabled="busy">
          {{ busy ? 'Veuillez patienter…' : registration ? "S'inscrire" : 'Se connecter' }}
        </ion-button>
        <ion-button
          fill="clear"
          expand="block"
          :router-link="registration ? '/connexion' : '/inscription'"
          router-direction="root"
          :disabled="busy"
        >
          {{ registration ? "J'ai déjà un compte" : 'Créer un compte' }}
        </ion-button>
      </form>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { IonButton, IonContent, IonHeader, IonPage, IonTitle, IonToolbar, onIonViewDidLeave, onIonViewWillEnter } from '@ionic/vue';
import { authErrorMessage, login, register } from '@/services/auth';

const props = defineProps<{ registration: boolean }>();
const router = useRouter();
const prenom = ref('');
const nom = ref('');
const email = ref('');
const password = ref('');
const confirmation = ref('');
const busy = ref(false);
const error = ref('');

onIonViewWillEnter(() => {
  error.value = '';
});

onIonViewDidLeave(() => {
  password.value = '';
  confirmation.value = '';
});

async function submit() {
  if (busy.value) return;
  error.value = '';

  if (props.registration && (!prenom.value.trim() || !nom.value.trim())) {
    error.value = 'Veuillez renseigner votre prénom et votre nom.';
    return;
  }
  if (props.registration && password.value !== confirmation.value) {
    error.value = 'Les mots de passe ne correspondent pas.';
    return;
  }

  busy.value = true;
  try {
    if (props.registration) {
      await register({
        prenom: prenom.value.trim(),
        nom: nom.value.trim(),
        email: email.value.trim(),
        password: password.value,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
    } else {
      await login(email.value.trim(), password.value);
    }
    await router.replace('/taches');
  } catch (cause) {
    error.value = authErrorMessage(cause);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.auth-form {
  max-width: 28rem;
  margin: 1rem auto;
}

label {
  display: grid;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

input {
  width: 100%;
  box-sizing: border-box;
  padding: 0.8rem;
  border: 1px solid var(--ion-color-medium, #777);
  border-radius: 0.5rem;
  color: var(--ion-text-color, #000);
  background: var(--ion-background-color, #fff);
  font: inherit;
}

.error-message {
  color: var(--ion-color-danger, #b71c1c);
}
</style>
