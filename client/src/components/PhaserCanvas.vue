<script setup>
    import { ref, onMounted, onUnmounted, watch } from 'vue';
    import Phaser from 'phaser';
    import { ArcadeScene } from '../phaser/ArcadeScene';
    import { useUserStore } from '../stores/userStore';
    import { useSocketStore } from '../stores/socketStore';    
    
    
    const userStore = useUserStore();
    const socketStore = useSocketStore();

    const emit = defineEmits(['canviZona', 'canviMaquina']);    
    const props = defineProps({
        username: String,
        bloqueado: Boolean
    });

    const contenidor = ref(null);
    let game = null;

    onMounted(async() => {
        await document.fonts.load('8px "Press Start 2P"');
        // Creem la escena
        const arcadeScene = new ArcadeScene();

        // Passem el nom de l'usuari
        arcadeScene.username = props.username;
        arcadeScene.character = userStore.character;
        arcadeScene.socketStore = socketStore;

        game = new Phaser.Game({
            type: Phaser.AUTO,
            width: 840, height: 600,
            backgroundColor: '#0f172a',
            pixelArt: true,             
            physics: {
                default: 'arcade',
                arcade: { gravity: { y: 0 } }
            },
            parent: contenidor.value,
            scene: [arcadeScene]
        });
        game.events.on('canvi-zona', (zona) => emit('canviZona', zona));
        game.events.on('canvi-maquina', (maquina) => emit('canviMaquina', maquina));
    });
    // cuando Vue dice que hay un popup abierto, se lo pasamos a Phaser
    watch(() => props.bloqueado, (valor) => {
        game?.registry.set('bloqueado', valor);
    });

    onUnmounted(() => game?.destroy(true));

</script>

<template>
    <div ref="contenidor"></div>
</template>

<style scoped>

</style>