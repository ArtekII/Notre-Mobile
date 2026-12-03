import { ref } from 'vue';
import { currentUser, lireProfilEnCache, loadUserProfile } from '@/services/auth';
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

// Modifications locales faites pendant un chargement réseau : le résultat du
// serveur (demandé avant elles) ne doit pas les écraser.
let suiviModifs: { ajoutees: Map<string, Tache>; retirees: Set<string>; progressions: Set<string> } | null = null;

function fuseauParDefaut(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function useTodo() {
  /**
   * Affiche d'abord les données du cache local (lancement quasi instantané),
   * puis les remplace par celles du serveur.
   */
  async function afficherDepuisCache(uid: string, reseauTermine: () => boolean): Promise<void> {
    try {
      const [t, p, c, profil] = await Promise.all([
        getTachesActives(uid, true),
        getPeriodes(true),
        getCategories(uid, true),
        lireProfilEnCache(),
      ]);
      // Cache vide (premier lancement) : on attend le serveur plutôt que
      // d'afficher « Votre première tâche ? » à tort.
      if (!t.length || reseauTermine() || currentUser.value?.uid !== uid) return;
      const prog = await getProgressions(uid, profil?.timezone || fuseauParDefaut(), t, true);
      if (reseauTermine() || currentUser.value?.uid !== uid) return;

      periodes.value = p;
      if (c.length) categories.value = c;
      taches.value = t;
      progressions.value = prog;
      chargeUid = uid;
      charge.value = true;
    } catch (cause) {
      // Le cache est une optimisation : en cas d'échec, on attend le serveur.
      console.warn('[cache]', cause);
    }
  }

  /** Charge tâches, périodes, catégories et progression courante. */
  async function charger(uid: string, force = false): Promise<void> {
    if (currentUser.value?.uid !== uid) return;
    if (chargementEnCours) return chargementEnCours;
    if (!force && chargeUid === uid && charge.value) return;

    const promesse = (async () => {
      chargement.value = true;
      erreur.value = '';
      const modifs = { ajoutees: new Map<string, Tache>(), retirees: new Set<string>(), progressions: new Set<string>() };
      suiviModifs = modifs;
      let reseauTermine = false;

      // Premier chargement de la session : le cache s'affiche pendant que le
      // serveur répond (le pull-to-refresh, lui, va directement au serveur).
      const premierAffichage = !(chargeUid === uid && charge.value)
        ? afficherDepuisCache(uid, () => reseauTermine)
        : Promise.resolve();

      try {
        // Le profil (pour le fuseau) est lu en même temps que le reste,
        // et non après : un aller-retour réseau de moins.
        const [t, p, c, profil] = await Promise.allSettled([
          getTachesActives(uid),
          getPeriodes(),
          getCategories(uid),
          loadUserProfile(),
        ]);
        if (currentUser.value?.uid !== uid) return;

        if (p.status === 'fulfilled') periodes.value = p.value;
        if (c.status === 'fulfilled') categories.value = c.value;

        if (t.status !== 'fulfilled') {
          console.error('[taches]', t.reason);
          erreur.value = 'Impossible de charger vos tâches. Réessayez.';
          // Données du cache éventuellement affichées : on retentera à la prochaine entrée.
          chargeUid = null;
          return;
        }

        // Fuseau du navigateur par défaut si le profil n'a pas pu être lu.
        const timezone =
          (profil.status === 'fulfilled' && profil.value?.timezone) || fuseauParDefaut();

        const actives = t.value;
        const prog = await getProgressions(uid, timezone, actives).catch((cause) => {
          console.error('[progressions]', cause);
          return null;
        });
        if (currentUser.value?.uid !== uid) return;

        // Fusion avec ce que l'utilisateur a modifié pendant le chargement.
        const fusion = actives.filter((x) => !modifs.retirees.has(x.id) && !modifs.ajoutees.has(x.id));
        taches.value = [...modifs.ajoutees.values(), ...fusion];
        const nouvelles: Record<string, Occurrence> = { ...(prog ?? {}) };
        for (const id of modifs.progressions) {
          if (progressions.value[id]) nouvelles[id] = progressions.value[id];
        }
        for (const id of modifs.retirees) delete nouvelles[id];
        progressions.value = nouvelles;

        manqueesCles = ''; // les tâches ont changé : recalculer le tableau de bord
        chargeUid = uid;
        charge.value = true;
      } finally {
        reseauTermine = true;
        if (suiviModifs === modifs) suiviModifs = null;
        chargement.value = false;
        await premierAffichage;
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
    suiviModifs?.ajoutees.set(tache.id, tache);
  }

  function retirerTache(tacheId: string) {
    suiviModifs?.retirees.add(tacheId);
    suiviModifs?.ajoutees.delete(tacheId);
    taches.value = taches.value.filter(t => t.id !== tacheId);
    const { [tacheId]: retiree, ...restantes } = progressions.value;
    progressions.value = restantes;
    manquees.value = manquees.value.filter(m => m.tache.id !== tacheId);
    manqueesCles = '';
  }

  function majProgression(tacheId: string, occurrence: Occurrence, streak?: StreakMaj | null) {
    progressions.value = { ...progressions.value, [tacheId]: occurrence };
    suiviModifs?.progressions.add(tacheId);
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
