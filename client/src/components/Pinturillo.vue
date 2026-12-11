<script setup>
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { useSocketStore } from '../stores/socketStore'
import { socket } from '../socket'

// Pinturillo con impostor: todos dibujan la misma palabra por turnos,
// pero uno no la sabe. Al final se vota quién es el impostor.
// Con 2 jugadores es el pinturillo de siempre: uno dibuja y el otro adivina.

const socketStore = useSocketStore()
const emit = defineEmits(['cerrar'])

const canvasRef = ref(null)
let ctx = null
let dibujando = false

// Herramientas de dibujo
const colorActual = ref('#000000')
const grosorActual = ref(4)
const colores = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#ffa500', '#8b4513']

// Chat del juego
const intento = ref('')
const aviso = ref('') // p. ej. "No puedes decir la palabra"

const partida = computed(() => socketStore.partida)

// Saber si soy el que dibuja en este turno
const meTocaDibujar = computed(() => {
    return partida.value?.estado === 'dibujando' && partida.value?.dibujante?.id === socketStore.socketId
})

// estoy apuntado a la partida
const estoyApuntado = computed(() => {
    return partida.value?.jugadores.some((j) => j.id === socketStore.socketId)
})

function inicializarCanvas() {
    const canvas = canvasRef.value
    if (!canvas || ctx) return

    ctx = canvas.getContext('2d')
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    limpiarCanvasLocal()
    socketStore.pedirLienzo() // por si ya habían dibujado antes de abrir la máquina
}

// Por si el canvas aparece después de que llegue `socketStore.partida`
watch(canvasRef, (nuevoCanvas) => {
    if (nuevoCanvas) {
        inicializarCanvas()
    }
})

onMounted(() => {
    inicializarCanvas()

    socket.on('pinturillo:trazo', dibujarTrazoRemoto)
    socket.on('pinturillo:lienzo', pintarLienzo)
    socket.on('pinturillo:aviso', mostrarAviso)
})

onUnmounted(() => {
    socket.off('pinturillo:trazo', dibujarTrazoRemoto)
    socket.off('pinturillo:lienzo', pintarLienzo)
    socket.off('pinturillo:aviso', mostrarAviso)
})

// --- LÓGICA DE DIBUJO ---
function obtenerCoords(e) {
    const rect = canvasRef.value.getBoundingClientRect()
    return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
    }
}

function empezarDibujo(e) {
    if (!meTocaDibujar.value || !ctx) return
    dibujando = true
    const { x, y } = obtenerCoords(e)
    ctx.beginPath()
    ctx.moveTo(x, y)

    socketStore.emitirTrazo({ tipo: 'inicio', x, y, color: colorActual.value, grosor: grosorActual.value })
}

function dibujar(e) {
    if (!dibujando || !meTocaDibujar.value || !ctx) return
    const { x, y } = obtenerCoords(e)

    pintarEnCanvas(x, y, colorActual.value, grosorActual.value)
    socketStore.emitirTrazo({ tipo: 'linea', x, y, color: colorActual.value, grosor: grosorActual.value })
}

function terminarDibujo() {
    if (!dibujando || !ctx) return
    dibujando = false
    ctx.closePath()
}

function pintarEnCanvas(x, y, color, grosor) {
    if (!ctx) return
    ctx.strokeStyle = color
    ctx.lineWidth = grosor
    ctx.lineTo(x, y)
    ctx.stroke()
}

function dibujarTrazoRemoto(data) {
    if (!ctx) return
    if (data.tipo === 'inicio') {
        ctx.beginPath()
        ctx.moveTo(data.x, data.y)
    } else if (data.tipo === 'linea') {
        pintarEnCanvas(data.x, data.y, data.color, data.grosor)
    }
}

function limpiarCanvasLocal() {
    if (!ctx || !canvasRef.value) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvasRef.value.width, canvasRef.value.height)
}

// borrar y volver a pintar todo lo que se ha dibujado
function pintarLienzo(trazos) {
    dibujando = false
    limpiarCanvasLocal()
    trazos.forEach(dibujarTrazoRemoto)
}

function mostrarAviso(texto) {
    aviso.value = texto
    setTimeout(() => { aviso.value = '' }, 2000)
}

// --- CHAT ---
function enviarIntento() {
    if (!intento.value.trim()) return
    socketStore.enviarIntentoPinturillo(intento.value)
    intento.value = ''
}
</script>

<template>
    <div class="fondo">
        <div class="popup">
            <div class="header">
                <h2>Pinturillo impostor</h2>
                <button class="btn-cerrar" @click="emit('cerrar')">Cerrar</button>
            </div>

            <template v-if="partida">
                <!-- Estado de la partida -->
                <div class="info-bar">
                    <!-- esperando jugadores -->
                    <template v-if="partida.estado === 'esperando'">
                        <span>Apuntados: {{ partida.jugadores.length }} (de 2 a 7, con 3 o más hay impostor)</span>
                        <button v-if="!estoyApuntado" @click="socketStore.unirsePinturillo()">Unirse</button>
                        <button v-else-if="partida.jugadores.length >= 2" @click="socketStore.empezarPinturillo()">Empezar</button>
                    </template>

                    <!-- partida acabada -->
                    <template v-else-if="partida.estado === 'final'">
                        <span>{{ partida.resultado }}</span>
                        <button v-if="!estoyApuntado" @click="socketStore.unirsePinturillo()">Unirse</button>
                        <button v-else @click="socketStore.empezarPinturillo()">Otra partida</button>
                    </template>

                    <!-- durante la partida -->
                    <template v-else>
                        <span>{{ partida.tiempo }}s</span>

                        <span class="palabra" v-if="!partida.juego">Estás mirando. Juegas en la próxima.</span>
                        <span class="palabra" v-else-if="partida.dos && partida.soyImpostor">
                            Adivina el dibujo por el chat. Tema: <strong>{{ partida.tema }}</strong>
                        </span>
                        <span class="palabra impostor" v-else-if="partida.soyImpostor">
                            ERES EL IMPOSTOR. Disimula. Tema: <strong>{{ partida.tema }}</strong>
                        </span>
                        <span class="palabra" v-else>
                            Palabra: <strong>{{ partida.palabra }}</strong> (tema: {{ partida.tema }})
                        </span>

                        <span v-if="partida.estado === 'dibujando'">
                            {{ meTocaDibujar ? '¡Te toca dibujar!' : 'Dibuja ' + partida.dibujante?.nombre }}
                        </span>
                        <button v-if="meTocaDibujar && !partida.dos" @click="socketStore.terminarTurnoPinturillo()">Ya he acabado</button>

                        <span v-if="partida.estado === 'adivinando'">
                            {{ partida.soyImpostor ? '¡Te han pillado! Escribe la palabra (1 intento)' : 'El impostor intenta acertar la palabra' }}
                        </span>
                    </template>
                </div>

                <!-- votación -->
                <div class="votacion" v-if="partida.estado === 'votando' && partida.juego">
                    <span v-if="partida.miVoto">Ya has votado. Los votos se ven al final.</span>
                    <template v-else>
                        <span>¿Quién es el impostor?</span>
                        <template v-for="j in partida.jugadores" :key="j.id">
                            <button v-if="j.id !== socketStore.socketId" @click="socketStore.votarPinturillo(j.id)">
                                {{ j.nombre }}
                            </button>
                        </template>
                        <button @click="socketStore.votarPinturillo('nadie')">Saltar voto</button>
                    </template>
                </div>

                <div class="zona-juego">
                    <!-- Columna Izquierda: Jugadores y Puntos -->
                    <div class="lista-jugadores">
                        <h4>Jugadores</h4>
                        <div v-for="j in partida.jugadores" :key="j.id" class="jugador-item">
                            <span>
                                {{ j.nombre }}
                                <span v-if="j.id === partida.dibujante?.id">✏️</span>
                                <span v-if="partida.estado === 'votando' && j.haVotado">✔</span>
                            </span>
                            <strong>{{ j.puntos }} pts</strong>
                        </div>
                    </div>

                    <!-- Centro: Canvas y Herramientas -->
                    <div class="zona-canvas">
                        <canvas
                            ref="canvasRef"
                            width="500"
                            height="380"
                            @mousedown="empezarDibujo"
                            @mousemove="dibujar"
                            @mouseup="terminarDibujo"
                            @mouseleave="terminarDibujo"
                        ></canvas>

                        <div class="herramientas" v-if="meTocaDibujar">
                            <div class="paleta">
                                <button
                                    v-for="c in colores"
                                    :key="c"
                                    class="btn-color"
                                    :style="{ backgroundColor: c, border: colorActual === c ? '3px solid yellow' : '1px solid #333' }"
                                    @click="colorActual = c"
                                ></button>
                            </div>
                            <input type="range" min="2" max="20" v-model="grosorActual" title="Grosor" />
                        </div>
                    </div>

                    <!-- Derecha: Chat del juego -->
                    <div class="chat-pinturillo">
                        <div class="mensajes">
                            <div v-for="(m, idx) in partida.mensajes" :key="idx" :class="{ acierto: m.esAcierto }">
                                <strong>{{ m.autor }}:</strong> {{ m.texto }}
                            </div>
                        </div>
                        <p class="aviso" v-if="aviso">{{ aviso }}</p>
                        <div class="input-chat">
                            <input
                                v-model="intento"
                                placeholder="Escribe en el chat..."
                                maxlength="100"
                                @keyup.enter="enviarIntento"
                            />
                            <button @click="enviarIntento">Enviar</button>
                        </div>
                    </div>
                </div>
            </template>

            <p v-else>Cargando partida...</p>
        </div>
    </div>
</template>

<style scoped>
/* fondo oscuro que tapa toda la pantalla y centra el pop-up (igual que el 3 en raya) */
.fondo {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(0, 0, 0, 0.7);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 20;
}

.popup {
    background-color: #36086b;
    border: 3px solid white;
    padding: 20px;
    max-width: 95vw;
}

.header,
.info-bar,
.votacion {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
}

.votacion {
    justify-content: flex-start;
    flex-wrap: wrap;
}

.impostor {
    color: #ff6b6b;
}

/* jugadores | pizarra | chat */
.zona-juego {
    display: flex;
    gap: 10px;
}

.lista-jugadores {
    width: 150px;
}

.jugador-item {
    display: flex;
    justify-content: space-between;
}

canvas {
    background-color: white;
    display: block;
}

.paleta {
    display: flex;
    gap: 4px;
    margin-top: 5px;
}

.btn-color {
    width: 24px;
    height: 24px;
    cursor: pointer;
}

.chat-pinturillo {
    width: 220px;
    display: flex;
    flex-direction: column;
}

.mensajes {
    flex: 1;
    height: 300px;
    overflow-wrap: anywhere;    
    overflow-y: auto;
    font-size: 0.85em;
}

.acierto {
    color: #7dff7d;
}

.aviso {
    color: #ff6b6b;
    font-size: 0.8em;
    margin: 4px 0;
}

.input-chat {
    display: flex;
    gap: 4px;
}

.input-chat input {
    flex: 1;
    min-width: 0;
}
</style>
