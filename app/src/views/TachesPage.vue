<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ editionId ? 'Modifier la tâche' : 'Nouvelle tâche' }}</ion-title>
        <AccountMenu />
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding mobile-content">
      <div class="mobile-container">
      <div class="page-intro">
        <span class="eyebrow">Un pas de plus</span>
        <h1>{{ editionId ? 'Faites évoluer votre objectif.' : 'Place à votre prochain objectif.' }}</h1>
        <p>Une petite action aujourd’hui, une habitude demain.</p>
      </div>
      <p v-if="loadingProfile" role="status">Chargement du profil…</p>
      <div v-if="profileError" role="alert">
        <p>{{ profileError }}</p>
        <ion-button fill="outline" :disabled="loadingProfile" @click="fetchProfile">Réessayer</ion-button>
      </div>


      <!-- ===== Création ===== -->


      <div v-if="listeError" role="alert">
        <p>{{ listeError }}</p>
        <ion-button fill="outline" @click="chargerDonnees">Réessayer</ion-button>
      </div>

      <p v-if="editionId">La modification crée une nouvelle version. Les occurrences et la progression antérieures restent inchangées.</p>
      <p v-if="loadingEdition" role="status">Chargement de la tâche…</p>
      <form v-if="!loadingEdition" @submit.prevent="soumettre">
        <ion-list>
          <ion-item>
            <ion-input
              label="Nom de la tâche"
              placeholder="Ex. Marcher 30 minutes"
              enterkeyhint="next"
              label-placement="stacked"
              v-model="formulaire.libelle"
              required
            />
          </ion-item>

          <ion-item>
            <ion-textarea
              label="Description (facultatif)"
              :auto-grow="true"
              label-placement="stacked"
              v-model="description"
            />
          </ion-item>

          <ion-item>
            <ion-input
              label="Objectif à atteindre"
              helper-text="Nombre à réaliser. Mettez 0 pour une simple case à cocher."
              label-placement="stacked"
              type="number"
              inputmode="decimal"
              min="0"
              v-model.number="formulaire.valeur"
              required
            />
          </ion-item>

          <ion-item>
            <ion-select
              label="Période"
              label-placement="stacked"
              interface="action-sheet"
              v-model="formulaire.periodeId"
            >
              <ion-select-option v-for="p in periodes" :key="p.id" :value="p.id">
                {{ p.libelle }}
              </ion-select-option>
            </ion-select>
          </ion-item>

          <ion-item>
            <ion-select
              label="Catégorie"
              label-placement="stacked"
              interface="action-sheet"
              placeholder="Aucune"
              v-model="formulaire.categorieId"
            >
              <ion-select-option :value="null">Aucune</ion-select-option>
              <ion-select-option v-for="c in categories" :key="c.id" :value="c.id">
                {{ c.libelle }}
              </ion-select-option>
            </ion-select>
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

        <p v-if="formError" role="alert">{{ formError }}</p>
        <p v-if="successMessage" role="status">{{ successMessage }}</p>

        <ion-button expand="block" type="submit" :disabled="creating">
          {{ creating ? 'Enregistrement…' : editionId ? 'Enregistrer la nouvelle version' : 'Créer la tâche' }}
        </ion-button>
      </form>
      </div>
    </ion-content>
    <MobileNavigation active="create" />
  </ion-page>
</template>

<script setup lang="ts">
import AccountMenu from '@/components/AccountMenu.vue';
import MobileNavigation from '@/components/MobileNavigation.vue';
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonList,
  IonPage,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonTitle,
  IonToolbar,
  onIonViewWillEnter,
} from '@ionic/vue';
import { useTodo } from '@/composables/useTodo';
import { currentUser, loadUserProfile } from '@/services/auth';
import { creerTache, getTache, type TacheForm } from '@/services/tache';
import type { UserProfile } from '@/types/todo';


// ---------- Profil / déconnexion ----------
const route = useRoute();
const router = useRouter();
const editionId = ref<string | null>(null);
const loadingEdition = ref(false);
const editionChargee = ref(false);

const profile = ref<UserProfile | null>(null);
const loadingProfile = ref(false);
const profileError = ref('');
let profileRequest = 0;

// ---------- Listes déroulantes (état partagé, chargé une seule fois) ----------
const todo = useTodo();
const periodes = todo.periodes;
const categories = todo.categories;
const listeError = ref('');

// ---------- Formulaire ----------
const creating = ref(false);
const formError = ref('');
const successMessage = ref('');
const description = ref('');

function formulaireVide(): TacheForm {
  return {
    libelle: '',
    description: null,
    valeur: 1,
    periodeId: 'ponctuelle',
    categorieId: null,
    categorieLibelle: null,
    dateEcheance: null,
  };
}
const formulaire = ref<TacheForm>(formulaireVide());

onIonViewWillEnter(() => {
  profile.value = null;
  successMessage.value = '';
  void chargerEdition();
  void fetchProfile();
  void chargerDonnees();
});

async function chargerEdition() {
  const uid = currentUser.value?.uid;
  editionId.value = typeof route.query.modifier === 'string' ? route.query.modifier : null;
  formulaire.value = formulaireVide();
  description.value = '';
  formError.value = '';
  editionChargee.value = false;
  if (!editionId.value || !uid) return;
  loadingEdition.value = true;
  try {
    const t = await getTache(uid, editionId.value);
    if (t.remplaceePar) throw new Error('Version remplacée.');
    formulaire.value = { libelle: t.libelle, description: t.description, valeur: t.valeur,
      periodeId: t.periodeId, categorieId: t.categorieId, categorieLibelle: t.categorieLibelle,
      dateEcheance: t.dateEcheance };
    description.value = t.description ?? '';
    editionChargee.value = true;
  } catch {
    formError.value = 'Impossible de charger cette tâche. Revenez à la gestion des tâches.';
    // Ne jamais présenter un formulaire vide comme une modification valide.
    return;
  } finally { loadingEdition.value = false; }
}

async function chargerDonnees() {
  const uid = currentUser.value?.uid;
  if (!uid) return;
  await todo.charger(uid);
  listeError.value = todo.erreur.value;
}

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

async function soumettre() {
  if (creating.value || loadingEdition.value || (editionId.value && !editionChargee.value)) return;
  formError.value = '';
  successMessage.value = '';

  const uid = currentUser.value?.uid;
  if (!uid) {
    formError.value = 'Vous devez être connecté.';
    return;
  }

  const f = formulaire.value;
  const valeur = Number(f.valeur);
  if (!f.libelle.trim()) {
    formError.value = 'Le libellé est obligatoire.';
    return;
  }
  if (!Number.isFinite(valeur) || valeur < 0) {
    formError.value = 'La valeur doit être un nombre positif ou nul.';
    return;
  }
  if (f.periodeId === 'ponctuelle' && !f.dateEcheance) {
    formError.value = "La date d'échéance est obligatoire pour une tâche ponctuelle.";
    return;
  }

  const categorie = categories.value.find((c) => c.id === f.categorieId) ?? null;
  const payload: TacheForm = {
    libelle: f.libelle.trim(),
    description: description.value.trim() || null,
    valeur,
    periodeId: f.periodeId,
    categorieId: categorie?.id ?? null,
    categorieLibelle: categorie?.libelle ?? null,
    dateEcheance: f.periodeId === 'ponctuelle' ? f.dateEcheance : null,
  };

  const timezone =
    profile.value?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  creating.value = true;
  try {
    const { tache: nouvelle, occurrence } = await creerTache(uid, timezone, payload, editionId.value ?? undefined);
    if (editionId.value) todo.retirerTache(editionId.value);
    todo.ajouterTache(nouvelle);
    todo.majProgression(nouvelle.id, occurrence); // progression reprise visible sans rechargement
    if (editionId.value) {
      await router.replace('/gestion-taches');
      return;
    }
    formulaire.value = formulaireVide();
    description.value = '';
    successMessage.value = 'Tâche créée. Retrouvez-la dans « Mes tâches ».';
  } catch (e) {
    console.error('[creerTache]', e);
    formError.value = 'La tâche n’a pas pu être créée. Réessayez.';
  } finally {
    creating.value = false;
  }
}
</script>

<style scoped src="../theme/taches-page.css"></style>
