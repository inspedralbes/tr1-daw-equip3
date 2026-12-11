<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '../stores/userStore'
import { socket } from '../socket'
import BrandHeader from '../components/BrandHeader.vue'
import BackButton from '@/components/BackButton.vue'

const router = useRouter()
const userStore = useUserStore()

const lobbies = ref([])
const selectedLobbyId = ref(null)
const lobbyError = ref('')
const isJoining = ref(false)

const showCreateModal = ref(false)
const newRoomName = ref('')
const isPrivateRoom = ref(false)
const roomPassword = ref('')
const createError = ref('')
const isCreating = ref(false)

const showPasswordModal = ref(false)
const joinPassword = ref('')
const showJoinPassword = ref(false)
const joinError = ref('')


const selectedLobby = computed(() =>
  lobbies.value.find((l) => l.id === selectedLobbyId.value) || null
)


const showRoomPassword = ref(false)

watch(isPrivateRoom, (esPrivada) => {
  if (!esPrivada) {
    roomPassword.value = ''
    showRoomPassword.value = false
  }
  createError.value = ''
})

function onSalasActualizadas(novesSales) {
  lobbies.value = Array.isArray(novesSales) ? novesSales : []

  if (
    selectedLobbyId.value &&
    !lobbies.value.some((l) => l.id === selectedLobbyId.value)
  ) {
    selectedLobbyId.value = null
  }
}

onMounted(() => {
  if (!userStore.username) {
    router.push('/')
    return
  }

  if (!socket.connected) {
    socket.connect()
  }
  socket.emit('join', userStore.username)

  socket.on('salasActualizadas', onSalasActualizadas)
  socket.emit('getSalas', (sales) => {
    onSalasActualizadas(sales)
  })
})

onUnmounted(() => {
  socket.off('salasActualizadas', onSalasActualizadas)
})

function seleccionarLobby(lobbyId) {
  selectedLobbyId.value = lobbyId
  lobbyError.value = ''
}

function crearSala() {
  createError.value = ''
  newRoomName.value = ''
  isPrivateRoom.value = false
  roomPassword.value = ''
  showRoomPassword.value = false
  showCreateModal.value = true
}

function tancarCreateModal() {
  if (isCreating.value) return
  showCreateModal.value = false
  createError.value = ''
}

function confirmarCreacioSala() {
  const nomNet = newRoomName.value.trim()
  const contrasenyaNeta = roomPassword.value.trim()

  if (!nomNet) {
    createError.value = "Has d'escriure un nom per a la sala."
    return
  }

  if (isPrivateRoom.value && !contrasenyaNeta) {
    createError.value = "Has d'indicar una contrasenya per a una sala privada."
    return
  }

  isCreating.value = true
  createError.value = ''
  lobbyError.value = ''

  socket.emit(
    'crearSala',
    {
      name: nomNet,
      isPrivate: isPrivateRoom.value,
      password: isPrivateRoom.value ? contrasenyaNeta : ''
    },
    (res) => {
      isCreating.value = false

      if (!res || !res.ok) {
        createError.value = res?.error || 'No s\'ha pogut crear la sala.'
        return
      }

      showCreateModal.value = false
      if (res.sala?.id) {
        selectedLobbyId.value = res.sala.id
      }
      router.push('/room')
    }
  )
}

function enviarJoinSala(salaId, password = '') {
  isJoining.value = true
  joinError.value = ''
  lobbyError.value = ''

  socket.emit('joinSala', { salaId, password }, (res) => {
    isJoining.value = false

    if (!res || !res.ok) {
      const missatge = res?.error || "No t'has pogut unir a la sala."
      if (showPasswordModal.value) {
        joinError.value = missatge
      } else {
        lobbyError.value = missatge
      }
      return
    }

    showPasswordModal.value = false
    joinPassword.value = ''
    joinError.value = ''

    router.push('/room')

    console.log('Unit correctament a la sala:', res.salaId)
  })
}

function unirSe() {
  const sala = selectedLobby.value
  if (!sala || isJoining.value) return

  if (sala.players >= sala.maxPlayers) {
    lobbyError.value = 'La sala està plena.'
    return
  }

  if (sala.isPrivate) {
    joinPassword.value = ''
    showJoinPassword.value = false
    joinError.value = ''
    showPasswordModal.value = true
    return
  }

  enviarJoinSala(sala.id, '')
}

function confirmarContrasenyaSala() {
  const sala = selectedLobby.value
  if (!sala) {
    showPasswordModal.value = false
    return
  }

  if (!joinPassword.value.trim()) {
    joinError.value = 'Introdueix la contrasenya de la sala.'
    return
  }

  enviarJoinSala(sala.id, joinPassword.value.trim())
}

function tancarPasswordModal() {
  if (isJoining.value) return
  showPasswordModal.value = false
  joinPassword.value = ''
  showJoinPassword.value = false
  joinError.value = ''
}
</script>

<template>
  <main class="lobbies-page">
    <BrandHeader />
    <!-- Vista normal de lobbies -->
    <template v-if="!showCreateModal && !showPasswordModal">
      <section class="lobbies-card">
        
        <div class="lobbies-content">
          <h3 class="lobbies-title">Lobbies</h3>

          <div class="lobbies-panel">
            <button class="lobby-btn create-btn" @click="crearSala">Crear sala</button>

            <div class="lobbies-list-box" role="listbox" aria-label="Lista de lobbies disponibles">
              <ul v-if="lobbies.length > 0" class="lobbies-list">
                <li
                  v-for="lobby in lobbies"
                  :key="lobby.id"
                  class="lobby-item"
                  :class="{ 'is-selected': selectedLobbyId === lobby.id }"
                  @click="seleccionarLobby(lobby.id)"
                >
                  <span class="lobby-name">
                    {{ lobby.name }}
                    <span v-if="lobby.isPrivate" class="lobby-badge">[Privada]</span>
                  </span>
                  <span class="lobby-players">{{ lobby.players }}/{{ lobby.maxPlayers }}</span>
                </li>
              </ul>

              <p v-else class="lobbies-empty">No hi ha lobbies disponibles</p>
            </div>
            

            <p v-if="lobbyError" class="modal-error">{{ lobbyError }}</p>

            <button
              class="lobby-btn join-btn"
              :disabled="!selectedLobbyId || isJoining"
              @click="unirSe"
            >
              {{ isJoining ? 'Unint-se...' : 'Unir-se a sala' }}
            </button>
          </div>
        </div>
      </section>

      <BackButton />
    </template>

    <!-- Popup centrado para crear sala -->
    <section
      v-else-if="showCreateModal"
      class="create-room-screen"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
    >
      <div class="modal-card create-room-popup">
        <h4 id="create-room-title" class="modal-title">Crear nova sala</h4>

        <form class="modal-form" @submit.prevent="confirmarCreacioSala">
          <div class="modal-field">
            <label for="room-name">Nom de la sala</label>
            <input
              id="room-name"
              v-model="newRoomName"
              type="text"
              maxlength="32"
              placeholder="Ex: Partida de tarda"
              autofocus
            />
          </div>

          <div class="modal-field">
            <span class="modal-label">Tipus de sala</span>
            <div class="visibility-options">
              <button
                type="button"
                class="visibility-btn"
                :class="{ 'is-active': !isPrivateRoom }"
                @click="isPrivateRoom = false"
              >
                Pública
              </button>
              <button
                type="button"
                class="visibility-btn"
                :class="{ 'is-active': isPrivateRoom }"
                @click="isPrivateRoom = true"
              >
                Privada
              </button>
            </div>
          </div>

          <div class="modal-field">
            <label for="room-password">Contrasenya</label>
            <div class="password-input-wrapper" :class="{ 'is-disabled': !isPrivateRoom }">
              <input
                id="room-password"
                v-model="roomPassword"
                :type="showRoomPassword && isPrivateRoom ? 'text' : 'password'"
                maxlength="24"
                :disabled="!isPrivateRoom"
                :placeholder="isPrivateRoom ? 'Introdueix la contrasenya' : 'Només per a sales privades'"
              />
              <button
                type="button"
                class="toggle-password-btn"
                :disabled="!isPrivateRoom"
                :aria-label="showRoomPassword ? 'Ocultar contrasenya' : 'Mostrar contrasenya'"
                :aria-pressed="showRoomPassword"
                @click="showRoomPassword = !showRoomPassword"
              >
                <svg
                  v-if="!showRoomPassword"
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="square"
                  stroke-linejoin="miter"
                  aria-hidden="true"
                >
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <svg
                  v-else
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="square"
                  stroke-linejoin="miter"
                  aria-hidden="true"
                >
                  <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.85 21.85 0 0 1-2.16 3.19" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              </button>
            </div>
          </div>

          <p v-if="createError" class="modal-error">{{ createError }}</p>

          <div class="modal-actions">
            <button type="submit" class="lobby-btn create-btn" :disabled="isCreating">
              {{ isCreating ? 'Creant...' : 'Crear' }}
            </button>
            <button
              type="button"
              class="lobby-btn cancel-btn"
              :disabled="isCreating"
              @click="tancarCreateModal"
            >
              Cancel·lar
            </button>
          </div>
        </form>
      </div>
    </section>

    <!-- Popup centrado para contraseña al unirse a una sala privada -->
    <section
      v-else-if="showPasswordModal && selectedLobby"
      class="create-room-screen"
      role="dialog"
      aria-modal="true"
      aria-labelledby="password-room-title"
    >
      <div class="modal-card create-room-popup">
        <h4 id="password-room-title" class="modal-title">Sala privada</h4>
        <p class="modal-subtitle">
          Introdueix la contrasenya per entrar a <strong>{{ selectedLobby.name }}</strong>
        </p>

        <form class="modal-form" @submit.prevent="confirmarContrasenyaSala">
          <div class="modal-field">
            <label for="join-room-password">Contrasenya</label>
            <div class="password-input-wrapper">
              <input
                id="join-room-password"
                v-model="joinPassword"
                :type="showJoinPassword ? 'text' : 'password'"
                maxlength="24"
                placeholder="Introdueix la contrasenya"
                autofocus
              />
              <button
                type="button"
                class="toggle-password-btn"
                :aria-label="showJoinPassword ? 'Ocultar contrasenya' : 'Mostrar contrasenya'"
                :aria-pressed="showJoinPassword"
                @click="showJoinPassword = !showJoinPassword"
              >
                <svg
                  v-if="!showJoinPassword"
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="square"
                  stroke-linejoin="miter"
                  aria-hidden="true"
                >
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <svg
                  v-else
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="square"
                  stroke-linejoin="miter"
                  aria-hidden="true"
                >
                  <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.85 21.85 0 0 1-2.16 3.19" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              </button>
            </div>
          </div>

          <p v-if="joinError" class="modal-error">{{ joinError }}</p>

          <div class="modal-actions">
            <button type="submit" class="lobby-btn create-btn" :disabled="isJoining">
              {{ isJoining ? 'Entrant...' : 'Entrar' }}
            </button>
            <button
              type="button"
              class="lobby-btn cancel-btn"
              :disabled="isJoining"
              @click="tancarPasswordModal"
            >
              Cancel·lar
            </button>
          </div>
        </form>
      </div>
    </section>
  </main>
</template>