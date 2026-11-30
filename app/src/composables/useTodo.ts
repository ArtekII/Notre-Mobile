import { ref } from 'vue';
import { currentUser, loadUserProfile } from '@/services/auth';
import { getCategories } from '@/services/categories.service';
import { getPeriodesManquees, type PeriodeManquee } from '@/services/manques.service';
import { getProgressions, type StreakMaj } from '@/services/occurrences.service';
import { getPeriodes } from '@/services/periodes.service';
import { getTachesActives } from '@/services/tache';
import type { Categorie, Occurrence, Periode, Tache } from '@/types/todo';

// État partagé par toutes les vues : une seule lecture Firestore par session,
// sauf rafraîchissement explicite (pull-to-refresh).
const taches = ref<Tache[]>([]);
const periodes = ref<Periode[]>([]);
const categories = ref<Categorie[]>([]);
const progressions = ref<Record<string, Occurrence>>({});
const manquees = ref<PeriodeManquee[]>([]);
const chargement = ref(false);
const charge = ref(false);
const erreur = ref('');

let chargeUid: string | null = null;
let chargementEnCours: Promise<void> | null = null;
let manqueesCles = '';
let manqueesEnCours: Promise<void> | null = null;

export function useTodo() {
  /** Charge tâches, périodes, catégories et progression courante. */
  async function charger(uid: string, force = false): Promise<void> {
    if (currentUser.value?.uid !== uid) return;
    if (chargementEnCours) return chargementEnCours;
    if (!force && chargeUid === uid && charge.value) return;

    const promesse = (async () => {
      chargement.value = true;
      erreur.value = '';
      try {
        const [t, p, c] = await Promise.allSettled([
          getTachesActives(uid),
          getPeriodes(),
          getCategories(uid),
        ]);
        if (currentUser.value?.uid !== uid) return;

        if (p.status === 'fulfilled') periodes.value = p.value;
        if (c.status === 'fulfilled') categories.value = c.value;

        if (t.status !== 'fulfilled') {
          console.error('[taches]', t.reason);
          erreur.value = 'Impossible de charger vos tâches. Réessayez.';
          return;
        }

        // Le profil est mis en cache dans auth.ts : pas de lecture réseau ici.
        let timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        try {
          const profil = await loadUserProfile();
          if (profil?.timezone) timezone = profil.timezone;
        } catch {
          /* fuseau du navigateur par défaut */
        }
        if (currentUser.value?.uid !== uid) return;

        const actives = t.value;
        const prog = await getProgressions(uid, timezone, actives).catch((cause) => {
          console.error('[progressions]', cause);
          return null;
        });
        if (currentUser.value?.uid !== uid) return;

        taches.value = actives;
        progressions.value = prog ?? {};
        manqueesCles = ''; // les tâches ont changé : recalculer le tableau de bord
        chargeUid = uid;
        charge.value = true;
      } finally {
        chargement.value = false;
      }
    })();

    chargementEnCours = promesse;
    try {
      await promesse;
    } finally {
      chargementEnCours = null;
    }
  }

  /** Analyse des périodes manquées, recalculée seulement quand les tâches changent. */
  async function chargerManquees(uid: string, timezone: string, force = false): Promise<void> {
    const cle = `${uid}_${timezone}`;
    if (!force && manqueesCles === cle) return;
    if (manqueesEnCours) return manqueesEnCours;

    const promesse = (async () => {
      const resultat = await getPeriodesManquees(uid, timezone, taches.value);
      if (currentUser.value?.uid !== uid) return;
      manquees.value = resultat;
      manqueesCles = cle;
    })();

    manqueesEnCours = promesse;
    try {
      await promesse;
    } finally {
      manqueesEnCours = null;
    }
  }

  function reinitialiser() {
    taches.value = [];
    periodes.value = [];
    categories.value = [];
    progressions.value = {};
    manquees.value = [];
    erreur.value = '';
    charge.value = false;
    chargeUid = null;
    manqueesCles = '';
  }

  function ajouterTache(tache: Tache) {
    taches.value = [tache, ...taches.value];
  }

  function retirerTache(tacheId: string) {
    taches.value = taches.value.filter(t => t.id !== tacheId);
    const { [tacheId]: retiree, ...restantes } = progressions.value;
    progressions.value = restantes;
    manquees.value = manquees.value.filter(m => m.tache.id !== tacheId);
    manqueesCles = '';
  }

  function majProgression(tacheId: string, occurrence: Occurrence, streak?: StreakMaj | null) {
    progressions.value = { ...progressions.value, [tacheId]: occurrence };
    if (streak) {
      const tache = taches.value.find((t) => t.id === tacheId);
      if (tache) Object.assign(tache, streak);
    }
    manqueesCles = '';
  }

  return {
    taches,
    periodes,
    categories,
    progressions,
    manquees,
    chargement,
    charge,
    erreur,
    charger,
    chargerManquees,
    reinitialiser,
    ajouterTache,
    retirerTache,
    majProgression,
  };
}
