<script setup>
// Vista SOLO para probar las salas de Socket.IO (se puede borrar más adelante)
import { ref, computed } from 'vue'
import { useSocketStore } from '../stores/socketStore'
import TresEnRaya from '../components/TresEnRaya.vue'

const socketStore = useSocketStore()
const nombre = ref('')

// solo los usuarios que están en mi sala
const usuariosSala = computed(() => {
    if (!socketStore.sala) return [] // todavía no he entrado
    return socketStore.users.filter((user) => user.sala === socketStore.sala)
})

function entrar() {
    if (nombre.value.trim() === '') return
    socketStore.join(nombre.value.trim())
}

const texto = ref('')

function enviar() {
    socketStore.enviarMensaje(texto.value)
    texto.value = '' // vaciar el campo después de enviar
}
</script>

<template>
    <main>
        <h1>Prueba de salas</h1>

        <input v-model="nombre" placeholder="Tu nombre" @keyup.enter="entrar" />
        <button @click="entrar">Entrar</button>

        <p>Estás en: {{ socketStore.sala || 'ninguna sala' }}</p>

        <button @click="socketStore.joinSala('lobby')">Lobby</button>
        <button @click="socketStore.joinSala('sala1')">Sala 1</button>
        <button @click="socketStore.joinSala('sala2')">Sala 2</button>

        <h2>Gente en tu sala</h2>
        <ul>
            <li v-for="user in usuariosSala" :key="user.id">
                {{ user.name }}
            </li>
        </ul>

        <div v-if="socketStore.sala">
            <!-- estos botones hacen de máquinas hasta que esté el mapa -->
            <button @click="socketStore.entrarMaquina('tresraya-1')">Máquina 1</button>
            <button @click="socketStore.entrarMaquina('tresraya-2')">Máquina 2</button>
            <TresEnRaya v-if="socketStore.maquina" @cerrar="socketStore.salirMaquina()" />
            <h2>Chat de {{ socketStore.sala }}</h2>
            <ul>
                <li v-for="(msg, i) in socketStore.mensajes" :key="i">
                    <b>{{ msg.nombre }}:</b> {{ msg.texto }}
                </li>
            </ul>
            <input v-model="texto" placeholder="Escribe un mensaje" maxlength="200" @keyup.enter="enviar" />
            <button @click="enviar">Enviar</button>
        </div>
    </main>
</template>
