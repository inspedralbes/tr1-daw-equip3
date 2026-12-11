import { defineStore } from 'pinia';
import { ref } from 'vue';
import { socket } from '../socket'; // la misma conexión que usan los lobbies

export const useSocketStore = defineStore('socket', () => {
    const users = ref([]);
    const sala = ref(null);
    const datosSala=ref(null);
    const mensajes = ref([]);
    const jugadoresIniciales = ref([]);
    const usuariosVoz = ref([]);

    const partida = ref(null);
    const maquina = ref(null);

    const estadisticas = ref({ victorias: 0, derrotas: 0 }); // les meves, guardades a la BD
    const registro = ref([]); // partides de la sala (moren amb la sala)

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
                datosSala.value = null;
                registro.value = []; // i registre nou
            }

            sala.value = yo.sala;

            maquina.value = yo.maquina;
            if (!yo.maquina) {
                partida.value = null; // ya no estoy en ninguna máquina
            }
        }
    });

    socket.on('misEstadisticas', (datos) => {
        if (datos) estadisticas.value = datos;
    });

    socket.on('registro', (lista) => {
        registro.value = lista;
    });

    socket.on('mensaje', (msg) => {
        mensajes.value.push(msg); // msg = { nombre, texto }
    });

    // la partida se ha llenado o ha empezado: fuera el botón Unirse de sus avisos
    socket.on('avisoCerrado', (idMaquina) => {
        mensajes.value.forEach((msg) => {
            if (msg.maquina === idMaquina) msg.cerrado = true;
        });
    });

    //guarda jugadores iniciales con los que estaban ya en la sala
    socket.on('jugadoresIniciales', (jugadores) => {
        jugadoresIniciales.value = jugadores;
    });

    socket.on('voz:usuarios', (usuarios) => {
        usuariosVoz.value = usuarios;
    });

    socket.on('datosSala', (datos) =>{
        datosSala.value = datos
    });

    function join(name, character, alAcabar) {
        socket.emit('join', { name, character }, alAcabar);
    }

    function joinSala(nuevaSala) {
        socket.emit('joinSala', nuevaSala);
        // ya no ponemos sala.value aquí: lo actualiza el evento 'users'
    }

    // pedir al servidor la lista de usuarios (así sé en qué sala estoy)
    function pedirUsuarios() {
        socket.emit('getUsers');
    }

    // demanar les meves victòries/derrotes i el registre de la sala
    function pedirEstadisticas() {
        socket.emit('misEstadisticas');
    }

    function pedirRegistro() {
        socket.emit('registro');
    }

    function enviarMensaje(texto) {
        if (texto.trim() === '') return;
        socket.emit('mensaje', texto);
    }

    function entrarMaquina(idMaquina) {
        partida.value = null; // para no ver la partida de otra máquina
        socket.emit('entrarMaquina', idMaquina);
    }

    // botón Unirse del chat: entra en la máquina y se apunta
    function unirsePartida(idMaquina, juego) {
        entrarMaquina(idMaquina);
        if (juego === 'tresEnRaya') sentarse();
        if (juego === 'pinturillo') unirsePinturillo();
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

    function enviarMovimiento(datos){
        socket.emit('jugadorMoviment', datos);
    }

    function unirsePinturillo() {
        socket.emit('pinturillo:unirse');
    }

    function emitirTrazo(trazo) {
        socket.emit('pinturillo:trazo', trazo);
    }

    function empezarPinturillo() {
        socket.emit('pinturillo:empezar');
    }

    function terminarTurnoPinturillo() {
        socket.emit('pinturillo:listo');
    }

    function votarPinturillo(id) {
        socket.emit('pinturillo:votar', id); // id del jugador o 'nadie'
    }

    function pedirLienzo() {
        socket.emit('pinturillo:pedirLienzo');
    }

    function enviarIntentoPinturillo(texto) {
        if (texto.trim() === '') return;
        socket.emit('pinturillo:intento', texto);
    }

    return { estadisticas, registro, pedirEstadisticas, pedirRegistro, socket, socketId, users, sala, datosSala, mensajes, partida, maquina, join, joinSala, pedirUsuarios, enviarMensaje, entrarMaquina, salirMaquina, sentarse, jugar, reiniciar, jugadoresIniciales, usuariosVoz, enviarMovimiento, unirsePinturillo, emitirTrazo, enviarIntentoPinturillo, empezarPinturillo, terminarTurnoPinturillo, votarPinturillo, pedirLienzo, unirsePartida };
});