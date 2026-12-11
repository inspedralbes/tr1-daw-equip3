<script setup>
defineProps ({
    texto:{
        type: String,
        required: true
    },
    tipo: {
        type: String,
        default: 'sistema'
    }
});
</script>

<template>
    <div class = "notificacion" :class="tipo">
        {{ texto }}
    </div>
</template>

<style scoped>
.notificacion {
    text-align: center;
    font-size: 12px;
    padding: 5px;
    font-style: italic;
}

/* Alguien entra */
.entrada {
    color: #72b38a;
}

/* Alguien sale */
.salida {
    color: #a7a0bd;
}

/* Esperando jugadores */
.espera {
    color: #93c5fd;
}

/* Otros avisos del sistema */
.sistema {
    color: #c4b5fd;
}
</style>