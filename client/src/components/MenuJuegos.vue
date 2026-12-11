<script setup>
import { onMounted, onUnmounted } from 'vue'
import Button from 'primevue/button'

const emit = defineEmits(['elegir', 'cerrar'])

// el id tiene que ser el mismo que en JUEGOS del servidor
const juegos = [
    { id: 'tresEnRaya', nombre: '3 en raya', descripcion: 'Haz tres en línea antes que tu rival.', jugadores: '2 jugadores', disponible: true },
    { id: 'pinturillo', nombre: 'Pinturillo', descripcion: 'Dibuja y adivina. Con 3 o más hay impostor.', jugadores: '2 a 7 jugadores', disponible: true },
    { id: 'timeAttack', nombre: 'Time Attack', descripcion: 'Contra el reloj.', jugadores: 'Próximamente', disponible: false }
]

// con Esc se cierra el menú
function tecla(e) {
    if (e.key === 'Escape') emit('cerrar')
}

onMounted(() => window.addEventListener('keydown', tecla))
onUnmounted(() => window.removeEventListener('keydown', tecla))
</script>

<template>
    <div class="menu-fondo" @click.self="emit('cerrar')">
        <div class="menu-juegos">

            <div class="users-title">
                <h3>MINIJUEGOS</h3>
                <Button icon="pi pi-times" class="menu-cerrar" @click="emit('cerrar')" />
            </div>

            <div v-for="juego in juegos" :key="juego.id" class="user-item" :class="{ 'menu-desactivado': !juego.disponible }">
                <div class="menu-info">
                    <span class="menu-nombre">{{ juego.nombre.toUpperCase() }}</span>
                    <span class="menu-descripcion">{{ juego.descripcion }}</span>
                    <div class="menu-etiquetas">
                        <span class="users-count">{{ juego.jugadores }}</span>
                        <span class="users-count">{{ juego.disponible ? 'Disponible' : 'Próximamente' }}</span>
                    </div>
                </div>
                <Button
                    icon="pi pi-play"
                    class="menu-button"
                    :disabled="!juego.disponible"
                    @click="emit('elegir', juego.id)"
                />
            </div>

        </div>
    </div>
</template>

<style scoped>
/* fondo oscuro que tapa la pantalla, como en los juegos */
.menu-fondo {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(0, 0, 0, 0.7);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 100;
}

/* mismos colores que el menú lateral */
.menu-juegos {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 420px;
    padding: 20px;
    background-color: #15112e;
    border: 1px solid #392078;
    border-radius: 8px;
    color: white;
    font-family: 'Press Start 2P', monospace;
}

.menu-juegos h3 {
    font-size: 14px;
    color: white;
    margin: 0;
}

.menu-info {
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex: 1;
}

.menu-nombre {
    font-size: 11px;
}

.menu-descripcion {
    font-size: 8px;
    line-height: 1.6;
    color: #c4b5fd;
}

.menu-etiquetas {
    display: flex;
    gap: 6px;
}

.menu-etiquetas .users-count {
    font-size: 8px;
}

.menu-desactivado {
    opacity: 0.5;
}

/* la X como la del drawer */
.menu-cerrar {
    background-color: transparent !important;
    border-color: transparent !important;
    color: white !important;
}

.menu-cerrar:hover {
    background-color: #392078 !important;
}
</style>
