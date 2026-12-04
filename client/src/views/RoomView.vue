<script setup>
import { useRouter } from 'vue-router'
import { useUserStore } from '../stores/userStore'
import PhaserCanvas from '../components/PhaserCanvas.vue'
import { ref, onMounted, onUnmounted, computed } from 'vue'
import '../styles/room.css'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'
import InputText from 'primevue/inputtext'
import TresEnRaya from '../components/TresEnRaya.vue'
import { useSocketStore } from '../stores/socketStore'

const visible = ref(false)

const zonaActiva = ref(null);
const router = useRouter()
const userStore = useUserStore()
const socketStore = useSocketStore()
const maquinaCerca = ref(null) // la máquina que tengo cerca (o null)

// al pulsar E cerca de una máquina, se abre el juego
function tecla(e) {
    if (e.key.toLowerCase() !== 'e' || e.repeat) return
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return // estoy escribiendo
    if (!maquinaCerca.value || socketStore.maquina) return

    socketStore.entrarMaquina(maquinaCerca.value.id)
}

onMounted(() => {
    console.log('Mi socket ID:', socketStore.socketId);
    console.log('Mi sala:', socketStore.sala);
    console.log('Usuarios:', socketStore.users);

    window.addEventListener('keydown', tecla);
    socketStore.pedirUsuarios(); //para saber en que sala estoy
});

onUnmounted(() => window.removeEventListener('keydown', tecla))

function abandonarSala() {
    visible.value = false;
    router.push('/lobbies');
}

function logout() {
    visible.value = false;
    userStore.username = '';
    router.push('/');
}

//DADES TEMPORALES HASTA CONEXION CON BACK

const capacidadSala = 20;
const esPrivada = ref(true);
const codigoSala = 'RETRO24';

const usersConnected = computed(() => {
    return socketStore.users.filter(user => user.sala === socketStore.sala);
});

const message = ref('');
const messages = ref([
    { user: 'Pepe', msg: '¡Hola a todos!' },
    { user: 'Patri', msg: '¡Buenas! ¿Qué tal?' },
    { user: 'Eric', msg: '¿Jugamos una partida?' },
    { user: 'Patri', msg: '¡Claro!' }
]);

function sendMsg(){
    if(message.value.trim() !== ''){
        messages.value.push({
            user: userStore.username,
            msg: message.value
        });
        message.value ='';
    }
}

</script>

<template>
    <main class="room-page">
        <section class="room-card">

            <!-- NAV -->
            <nav class="room-nav">
                <div class="room-nav-left">
                    <h3>ARCADE</h3>
                </div>
                <div class="room-nav-center">
                    <h2>Retro Gamers</h2>
                    <!-- ES DE PRUEBA <h2>{{ nombreSala }}</h2>-->
                </div>

                <!-- Derecha -->
                <div class="room-nav-right">
                    <div class="room-user">
                        <i class="pi pi-user"></i>
                        <span>{{ userStore.username }}</span>
                     </div>

                    <Button icon="pi pi-bars" class="menu-button" @click="visible = true" />
                </div>
            </nav>
            
            <!-- Menu -->
            <Drawer v-model:visible="visible" position="right">
                <template #header>
                    <Button
                        icon="pi pi-sign-out"
                        label="Cerrar sesión"
                        class="logout-button"
                        @click="logout"
                    />
                </template>

                <div class="drawer-content">

                    <!-- USERS CONECTADOS -->
                    <div class="users-connected">

                        <div class="users-title">
                            <h3>Usuaris connectats</h3>
                            <span class="users-count">
                                {{ usersConnected.length }}/{{ capacidadSala }}
                            </span>
                        </div>

                        <div class="users-list">
                            <div v-for="user in usersConnected" :key="user.id" class="user-item">
                                <div class="user-avatar">
                                    <i class="pi pi-user"></i>
                                </div>
                                <span>{{ user.name }}</span>
                                <span v-if="user.id === socketStore.socketId" class="you-label">Tú</span>
                            </div>
                        </div>
                    </div>

                    <!-- FOOTER -->
                    <div class="drawer-footer">
                        <div v-if="esPrivada" class="room-code">
                            <span>Código de la sala</span>
                            <strong>{{ codigoSala }}</strong>
                        </div>
                        <Button icon="pi pi-reply" label="Abandonar sala" class="exit-button" @click="abandonarSala" />
                    </div>
                </div>
            </Drawer>

            <!-- Contenido de la sala -->
            <section class="room-main">

                <!-- Mapa a la izquierda -->
                <section class="game-container">
                    <!-- Indicador de zona -->
                    <div class="zona-indicador">
                        <span class="zona-nombre">
                            {{ zonaActiva?.nom }}
                        </span>
                    </div>
                    <div class="zona-indicador aviso-maquina" v-if="maquinaCerca && !socketStore.maquina">
                        <span class="zona-nombre">Pulsa E para jugar</span>
                    </div>                    
                    <PhaserCanvas
                        :username="userStore.username"
                        :bloqueado="!!socketStore.maquina"
                        @canvi-zona="zonaActiva = $event"
                        @canvi-maquina="maquinaCerca = $event"
                    />
                </section>
                <TresEnRaya v-if="socketStore.maquina" @cerrar="socketStore.salirMaquina()" />

                <section class="chat-container">
                    <h2>Chat</h2>

                    <!-- MENSAJES -->
                    <div class="chatMsg">
                        <div
                            v-for="(msg, index) in messages" :key="index" class="message" :class="msg.user === userStore.username ? 'myMsg' : 'otherMsg'">

                            <span v-if="msg.user !== userStore.username" class="userMsg">
                                {{ msg.user }}
                            </span>
                            <p>{{ msg.msg }}</p>

                        </div>
                    </div>

                    <!-- INPUT Y BOTÓN -->
                    <div class="chatInput">
                        <InputText v-model="message" placeholder="Escribe un mensaje..." @keyup.enter="sendMsg" />
                        <Button icon="pi pi-send" @click="sendMsg" />
                    </div>
                </section>
            </section>
        </section>
    </main>
</template>

<style scoped>
/* el aviso de la máquina flota en la pantalla y no mueve el mapa */
.aviso-maquina {
    position: fixed;
    top: 30%;
    left: 40%;
    transform: translateX(-50%);
    margin: 0;
    z-index: 10;
}
</style>