<script setup>
import { useRouter } from 'vue-router'
import { useUserStore } from '../stores/userStore'
import PhaserCanvas from '../components/PhaserCanvas.vue'
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import '../styles/room.css'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'
import InputText from 'primevue/inputtext'
import TresEnRaya from '../components/TresEnRaya.vue'
import Pinturillo from '../components/Pinturillo.vue'
import MenuJuegos from '../components/MenuJuegos.vue'
import { useSocketStore } from '../stores/socketStore'
import { useLlamadaStore } from '../stores/llamadaStore'
import Notificacion from '../components/Notificacion.vue'
import { useLlamadaStore } from '../stores/llamadaStore'

const visible = ref(false);

const zonaActiva = ref(null);
const router = useRouter();
const userStore = useUserStore();
const socketStore = useSocketStore();
const llamada = useLlamadaStore();

// chat de voz: entrar en la zona Bar del mapa activa la llamada, salir la cuelga
watch(() => zonaActiva.value?.nom === 'Bar', (enBar) => {
    if (enBar) llamada.entrarBar();
    else llamada.salirBar();
});
const llamadaStore = useLlamadaStore();

const pestanyaActiva = ref('chat');

const usuariosVoz = computed(() => socketStore.usuariosVoz);
const vozActiva = computed(() => llamadaStore.vozActiva);
const vozMuteada = computed(() => llamadaStore.vozMuteada);
const vozSinMicro = computed(() => llamadaStore.vozSinMicro);

const estaEnPartida = computed(() => {
    const partida = socketStore.partida;
    if(!socketStore.maquina || !partida) return false;

    if(partida.tipo === 'tresraya'){
        return partida.X?.id === socketStore.socketId ||
        partida.O?.id === socketStore.socketId;
    }

    if(partida.tipo === 'pinturillo') {
        return partida.jugadores?.some(
            jugador => jugador.id === socketStore.socketId
        ) ?? false
    }
    return false;
});

const esPrivada = computed(() => {
    return socketStore.datosSala?.isPrivate;
});

const maquinaCerca = ref(null); // la máquina que tengo cerca (o null)
const menuMaquina = ref(null); // número de la máquina con el menú abierto (o null)
const capacidadSala = 20;
const message = ref('');
// noms dels minijocs per al registre
const nombresJuegos = { tresraya: '3 en raya', pinturillo: 'Pinturillo impostor' };

const usersConnected = computed(() => {
    const usuarios = socketStore.users.filter(user => user.sala === socketStore.sala);

    return usuarios.sort((a, b) => { //Ordena a los usuarios de forma que el tuyo siempre esta el primero
        if (a.id === socketStore.socketId) return -1;
        if (b.id === socketStore.socketId) return 1;
        return 0;
    });
});


// al pulsar E cerca de una máquina, se abre su juego o el menú de minijuegos
function tecla(e) {
    if (e.key.toLowerCase() !== 'e' || e.repeat) return
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return // estoy escribiendo
    if (!maquinaCerca.value || socketStore.maquina || menuMaquina.value) return

    const numero = maquinaCerca.value.id.split('-')[1] // 'maquina-21' -> '21'

    if (maquinaCerca.value.joc === 'tresEnRaya' || maquinaCerca.value.joc === 'pinturillo') {
        socketStore.entrarMaquina(maquinaCerca.value.joc + '-' + numero)
    } else {
        menuMaquina.value = numero
    }
}

// cada máquina tiene su partida de cada juego: 'pinturillo-21', 'tresEnRaya-21'...
function elegirJuego(juego) {
    socketStore.entrarMaquina(juego + '-' + menuMaquina.value)
    menuMaquina.value = null
}

// el botón Unirse solo sale si la partida sigue esperando
function puedeUnirse(msg) {
    if (!msg.maquina || msg.cerrado) return false // llena o ya ha empezado
    if (msg.jugador === userStore.username) return false // el aviso es mío
    return socketStore.maquina !== socketStore.sala + '/' + msg.maquina // ya estoy dentro
}

function unirseDesdeChat(msg) {
    menuMaquina.value = null
    socketStore.unirsePartida(msg.maquina, msg.juego)
}

// text d'una partida del registre
function textoPartida(p) {
    const juego = nombresJuegos[p.minijuego] || p.minijuego;
    const todos = [...p.ganadores, ...p.perdedores].join(', ');
    if (p.empate) return juego + ': empate (' + todos + ')';
    if (p.ganadores.length === 0) return juego + ': nadie gana (' + todos + ')';
    return juego + ': gana ' + p.ganadores.join(' y ') + ' (' + todos + ')';
}

function horaPartida(p) {
    return new Date(p.hora).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function abandonarSala() {
    socketStore.socket.emit('abandonarSala');
    visible.value = false;
    router.push('/lobbies');
}

function logout() {
    visible.value = false;
    userStore.username = '';
    router.push('/');
}

function sendMsg(){
   if(message.value.trim() !== ''){
    socketStore.enviarMensaje(message.value);
    message.value = '';
   }
}

// Quitar el foco del input del chat
function salirChat() {
    const elementoActivo = document.activeElement;

    if (
        elementoActivo.tagName === 'INPUT' ||
        elementoActivo.tagName === 'TEXTAREA'
    ) {
        elementoActivo.blur();
    }
}

onMounted(() => {
    console.log('Mi socket ID:', socketStore.socketId);
    console.log('Mi sala:', socketStore.sala);
    console.log('Usuarios:', socketStore.users);

    window.addEventListener('keydown', tecla);
    socketStore.pedirUsuarios(); //para saber en que sala estoy
    socketStore.pedirEstadisticas(); // victòries i derrotes (BD)
    socketStore.pedirRegistro(); // partides jugades en aquesta sala
});

onUnmounted(() => window.removeEventListener('keydown', tecla));

watch(estaEnPartida, (jugando) => {
    if (jugando) {
        llamadaStore.entrarVoz();
    } else {
        llamadaStore.salirVoz();
        pestanyaActiva.value = 'chat';
    }
}, { immediate: true }); //mira el estado al cargar el componente 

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
                    <h2>{{ socketStore.datosSala?.name || 'Cargado sala...' }}</h2>
                </div>

                <!-- Derecha -->
                <div class="room-nav-right">
                    <div class="room-user">
                        <i class="pi pi-user"></i>
                        <span>{{ userStore.username }}</span>
                        <span class="room-stats" title="Victorias / derrotas">
                            🏆 {{ socketStore.estadisticas.victorias }} · ✖ {{ socketStore.estadisticas.derrotas }}
                        </span>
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
                                <span v-if="user.enBar" title="Al xat de veu del Bar">🎙️</span>
                                <span v-if="user.id === socketStore.socketId" class="you-label">Tú</span>
                            </div>
                        </div>
                    </div>

                    <!-- REGISTRO DE PARTIDAS DE LA SALA -->
                    <div class="registro-partidas">
                        <h3>Partidas de la sala</h3>
                        <p v-if="socketStore.registro.length === 0" class="registro-vacio">
                            Todavía no se ha jugado ninguna partida.
                        </p>
                        <ul v-else>
                            <li v-for="(p, i) in socketStore.registro" :key="i">
                                <span class="registro-hora">{{ horaPartida(p) }}</span>
                                {{ textoPartida(p) }}
                            </li>
                        </ul>
                    </div>

                    <!-- FOOTER -->
                    <div class="drawer-footer">
                        <div v-if="esPrivada" class="room-code">
                            <span>Código de la sala</span>
                            <strong>{{ socketStore.datosSala?.codigo }}</strong>
                        </div>
                        <Button icon="pi pi-reply" label="Abandonar sala" class="exit-button" @click="abandonarSala" />
                    </div>
                </div>
            </Drawer>

            <!-- Contenido de la sala -->
            <section class="room-main">

                <!-- Mapa a la izquierda -->
                <section class="game-container" @pointerdown="salirChat"> <!-- si hacemos click en el mapa quita automaticamente el foco en el input -->
                    <!-- Indicador de zona -->
                    <div class="zona-indicador">
                        <span class="zona-nombre">
                            {{ zonaActiva?.nom }}
                        </span>
                    </div>

                    <!-- Panel del chat de voz del Bar -->
                    <div v-if="llamada.enLlamada" class="panel-voz">
                        <span>🎙️ Bar · {{ llamada.participantes.length }} conectados</span>
                        <span v-if="llamada.sinMicro">(sin micro, solo escuchas)</span>
                        <Button v-else size="small" :label="llamada.muteado ? 'Activar micro' : 'Silenciar'"
                            :severity="llamada.muteado ? 'danger' : 'secondary'" @click="llamada.silenciar()" />
                        <Button size="small" label="Salir" severity="danger" @click="llamada.salirBar()" />
                    </div>

                    <PhaserCanvas
                        :username="userStore.username"
                        :bloqueado="!!socketStore.maquina || !!menuMaquina"
                        @canvi-zona="zonaActiva = $event"
                        @canvi-maquina="maquinaCerca = $event"
                    />
                </section>
                <!-- menú de minijuegos -->
                <MenuJuegos v-if="menuMaquina !== null && !socketStore.maquina" @elegir="elegirJuego" @cerrar="menuMaquina = null" />

                <!-- el juego elegido -->
                <TresEnRaya v-if="socketStore.maquina && socketStore.partida?.tipo === 'tresraya'" @cerrar="socketStore.salirMaquina()" />
                <Pinturillo v-else-if="socketStore.maquina && socketStore.partida?.tipo === 'pinturillo'" @cerrar="socketStore.salirMaquina()" />

                <section class="chat-container">
                    <div class="chat-tabs">
                        <button
                            :class="{ activa: pestanyaActiva === 'chat' }"
                            @click="pestanyaActiva = 'chat'"
                        >
                            Chat
                        </button>

                        <button
                            v-if="estaEnPartida"
                            :class="{ activa: pestanyaActiva === 'voz' }"
                            @click="pestanyaActiva = 'voz'"
                        >
                            Voz
                        </button>
                    </div>

                    <div v-if="pestanyaActiva === 'chat'" class="chat-content">
                        <h3>Chat general</h3>
                        <!-- MENSAJES -->
                        <div class="chatMsg">
                            <template v-for="(msg, index) in socketStore.mensajes" :key="index">
                                <!-- Notificaciones -->
                                <div v-if="msg.tipo" class="aviso-chat">
                                    <Notificacion :texto="msg.texto" :tipo="msg.tipo" />
                                    <Button v-if="puedeUnirse(msg)" label="Unirse" size="small" class="btn-unirse" @click="unirseDesdeChat(msg)" />
                                </div>

                                <!-- Mensajes normales -->
                                <div v-else class="message" :class="msg.nombre === userStore.username ? 'myMsg' : 'otherMsg'" >
                                    <span v-if="msg.nombre !== userStore.username" class="userMsg">
                                        {{ msg.nombre }}
                                    </span>
                                    <p>{{ msg.texto }}</p>
                                </div>
                            </template>
                        </div>

                        <!-- INPUT Y BOTÓN -->
                        <div class="chatInput">
                            <InputText v-model="message" placeholder="Escribe un mensaje..." @keyup.enter="sendMsg" @keydown.esc.prevent="salirChat" /> <!-- con el esc salimos del focus del input -->
                            <Button icon="pi pi-send" @click="sendMsg" />
                        </div>
                    </div>
                    <div v-else-if="pestanyaActiva === 'voz'" class="voice-content">
                        <h3>Chat de voz</h3>
                        <p v-if="vozSinMicro" class="voice-warning"> No se ha podido acceder al micrófono. Puedes escuchar, pero no hablar.</p>
                        <p v-else-if="vozMuteada"> Tienes el micrófono silenciado.</p>

                        <p>Jugadores en la partida</p>

                        <div class="voice-users">
                            <div class="voice-users">
                                <div v-for="usuario in usuariosVoz" :key="usuario.id" class="voice-user">
                                    <div class="user-avatar">
                                        <i class="pi pi-user"></i>
                                    </div>

                                    <span>{{ usuario.nombre }}</span>

                                   <button
                                        v-if="usuario.id === socketStore.socketId"
                                        class="voice-mute"
                                        :title="vozMuteada ? 'Activar micrófono' : 'Silenciar micrófono'"
                                        @click="llamadaStore.silenciarVoz()"
                                    >
                                        <i :class="vozMuteada ? 'pi pi-microphone-slash' : 'pi pi-microphone'"></i>
                                    </button>
                                </div>

                                <p v-if="usuariosVoz.length === 0">
                                    No hay participantes conectados.
                                </p>
                            </div>
                        </div>
                    </div>

                </section>
            </section>
        </section>
    </main>
</template>

<style scoped>
.panel-voz {
    display: flex;
    margin-bottom: 12px;
    align-items: center;
    gap: 8px;
    padding: 6px 10px;
    border-radius: 8px;
    background: #1e293b;
    border: 1px solid #334155;
    color: white;
    font-size: 0.85em;
}

.aviso-chat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
}

.btn-unirse {
    padding: 2px 12px;
    font-size: 12px;
}

.room-stats {
    margin-left: 10px;
    font-size: 0.8em;
    opacity: 0.85;
}

.registro-partidas {
    margin-top: 20px;
}

.registro-partidas ul {
    list-style: none;
    padding: 0;
    margin: 8px 0 0;
    max-height: 200px;
    overflow-y: auto;
    font-size: 0.85em;
}

.registro-partidas li {
    padding: 4px 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.15);
}

.registro-hora {
    opacity: 0.6;
    margin-right: 6px;
}

.registro-vacio {
    font-size: 0.85em;
    opacity: 0.7;
}
</style>