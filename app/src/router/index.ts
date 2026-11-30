import { createRouter, createWebHistory } from '@ionic/vue-router';
import { watch } from 'vue';
import { useTodo } from '@/composables/useTodo';
import { auth } from '@/services/firebase';
import { currentUser } from '@/services/auth';

const routes = [
  { path: '/', redirect: '/taches' },
  {
    path: '/connexion',
    component: () => import('@/views/AuthPage.vue'),
    props: { registration: false },
    meta: { guestOnly: true },
  },
  {
    path: '/inscription',
    component: () => import('@/views/AuthPage.vue'),
    props: { registration: true },
    meta: { guestOnly: true },
  },
  {
    path: '/taches',
    component: () => import('@/views/TachesPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path:'/mes-taches',
    component:() => import ('@/views/ListeTachesPage.vue'),
    meta: { requiresAuth:true},
  },
  {
    path: '/tache-detail',
    component: () => import('@/views/TacheDetailPage.vue'),
  },
  {
  path: '/tableau-de-bord',
  component: () => import('@/views/TableauDeBordPage.vue'),
  // meta: { requiresAuth: true },
},
  { path: '/:pathMatch(.*)*', redirect: '/taches' },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

router.beforeEach(async (to) => {
  // Wait for the persisted session before deciding where to send the user.
  await auth.authStateReady();
  if (to.meta.requiresAuth && !auth.currentUser) return '/connexion';
  if (to.meta.guestOnly && auth.currentUser) return '/taches';
});

watch(currentUser, async (user) => {
  if (!user) {
    useTodo().reinitialiser();
    if (router.currentRoute.value.meta.requiresAuth) {
      await router.replace('/connexion');
    }
  }
});

export default router;
