import { defineStore } from 'pinia';
import { ref } from 'vue';
import { socket } from '../socket'; // la misma conexión que usan los lobbies

export const useSocketStore = defineStore('socket', () => {
    const users = ref([]);
    const sala = ref(null);
    const mensajes = ref([]);
    const partida = ref(null);
    const maquina = ref(null);

    //Id de la connexio
    const socketId = ref(socket.id);

    socket.on('connect', () =>{
        socketId.value = socket.id;
    })
    // el servidor me envía cómo está la partida
    socket.on('partida', (datos) => {
        partida.value = datos;
    });

    socket.on('users', (list) => {
        console.log('Usuarios conectados:', list);
        users.value = list;

        // buscar mi usuario en la lista para saber en qué sala estoy
        const yo = list.find((u) => u.id === socket.id);
        if (yo) {
            if (yo.sala !== sala.value) {
                mensajes.value = []; // he cambiado de sala: chat nuevo
            }
            sala.value = yo.sala;

            maquina.value = yo.maquina;
            if (!yo.maquina) {
                partida.value = null; // ya no estoy en ninguna máquina
            }
        }
    });

    socket.on('mensaje', (msg) => {
        mensajes.value.push(msg); // msg = { nombre, texto }
    });

    function join(name) {
        socket.emit('join', name);
    }

    function joinSala(nuevaSala) {
        socket.emit('joinSala', nuevaSala);
        // ya no ponemos sala.value aquí: lo actualiza el evento 'users'
    }

    // pedir al servidor la lista de usuarios (así sé en qué sala estoy)
    function pedirUsuarios() {
        socket.emit('getUsers');
    }

    function enviarMensaje(texto) {
        if (texto.trim() === '') return;
        socket.emit('mensaje', texto);
    }

    function entrarMaquina(idMaquina) {
        partida.value = null; // para no ver la partida de otra máquina
        socket.emit('entrarMaquina', idMaquina);
    }

    function salirMaquina() {
        socket.emit('salirMaquina');
    }

    function sentarse() {
        socket.emit('sentarse');
    }

    function jugar(casilla) {
        socket.emit('jugar', casilla);
    }

    function reiniciar() {
        socket.emit('reiniciar');
    }

    return { socketId, users, sala, mensajes, partida, maquina, join, joinSala, pedirUsuarios, enviarMensaje, entrarMaquina, salirMaquina, sentarse, jugar, reiniciar };
});