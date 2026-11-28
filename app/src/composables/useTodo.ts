import type { UserProfile, Periode, Categorie, Occurrence, Tache, StatsJour } from "@/types/todo";
import { ref } from "vue";

const taches = ref<Tache[]>([]);
export function useTodo() {

    function ajouterTache(userId : number, tache : Tache) {
      
    }
}