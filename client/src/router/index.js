import { createRouter, createWebHistory } from 'vue-router'
import LoginView from '../views/LoginView.vue'
import LobbiesView from '../views/LobbiesView.vue'
import RoomView from '../views/RoomView.vue'
import PruebaView from '../views/PruebaView.vue'
import { useSocketStore } from '../stores/socketStore'

const routes = [
  {
    path: '/',
    name: 'login',
    component: LoginView
  },

  {
    path: '/lobbies',
    name: 'lobbies',
    component: LobbiesView
  },
  {
    path: '/room',
    name: 'room',
    component: RoomView
  },
  {
    path: '/prueba',
    name: 'prueba',
    component: PruebaView
  }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

// para entrar en /room hay que estar dentro de una sala
router.beforeEach((to) => {
  const socketStore = useSocketStore()

  if (to.path === '/room' && !socketStore.sala) {
    return '/lobbies'
  }
})

export default router