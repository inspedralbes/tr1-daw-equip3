const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { buscarUsuario, sumarVictoria, sumarDerrota, verEstadisticas } = require('./db');
const { guardarPartida, verRegistro, borrarRegistro } = require('./registro');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: { origin: '*' }
});

const users = {};
const rooms = {};
let nextRoomId = 1;

function getPublicRooms() {
    return Object.values(rooms).map((r) => ({
        id: r.id,
        name: r.name,
        isPrivate: r.isPrivate,
        players: r.players.length,
        maxPlayers: r.maxPlayers
    }));
}

function sendSalas() {
    io.emit('salasActualizadas', getPublicRooms());
}

function sendUsers() {
    const lista = Object.entries(users).map(([id, u]) => ({ id, name: u.name, sala: u.sala, maquina: u.maquina }));
    io.emit('users', lista);
}

const partidas = {}; // una partida por cada máquina

// devuelve la partida de una máquina (si no existe, la crea)
function getPartida(maquina) {
    if (!partidas[maquina]) {
        partidas[maquina] = {
            X: null,
            O: null,
            tablero: ['', '', '', '', '', '', '', '', ''],
            turno: 'X', // empieza X
            ganador: null, // después será 'X', 'O' o 'empate'
            linea: null    // las 3 casillas ganadoras
        };
    }
    return partidas[maquina];
}

// todas las formas de hacer 3 en raya
const lineasGanadoras = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], // horizontales
    [0, 3, 6], [1, 4, 7], [2, 5, 8], // verticales
    [0, 4, 8], [2, 4, 6]             // diagonales
];

// devuelve la línea ganadora, o null si no hay
function buscarLinea(tablero) {
    for (const linea of lineasGanadoras) {
        const a = tablero[linea[0]];
        const b = tablero[linea[1]];
        const c = tablero[linea[2]];

        if (a !== '' && a === b && b === c) {
            return linea;
        }
    }
    return null;
}

// enviar la partida a todos los que están en la máquina
// (la room empieza por 'maquina:' para no mezclarla con las salas)
function sendPartida(maquina) {
    io.to('maquina:' + maquina).emit('partida', getPartida(maquina));
}

// dejar la partida lista para empezar de nuevo
function reiniciarPartida(partida) {
    partida.tablero = ['', '', '', '', '', '', '', '', ''];
    partida.turno = 'X';
    partida.ganador = null;
    partida.linea = null;
}

// dejar libre el sitio de un jugador
function dejarPartida(id, maquina) {
    const partida = getPartida(maquina);

    if (partida.X && partida.X.id === id) {
        partida.X = null;
        reiniciarPartida(partida);
    }
    if (partida.O && partida.O.id === id) {
        partida.O = null;
        reiniciarPartida(partida);
    }

    sendPartida(maquina);
}

// sacar a un usuario de la máquina en la que está (si está en alguna)
function salirDeMaquina(socket, user) {
    if (!user.maquina) return;

    socket.leave('maquina:' + user.maquina);
    dejarPartida(socket.id, user.maquina);
    user.maquina = null;
}

function treureUsuariDeSalaActual(socket) {
    const user = users[socket.id];
    if (!user || !user.sala) return;

    salirDeMaquina(socket, user); // al salir de la sala también sale de la máquina

    const salaActual = rooms[user.sala];
    socket.leave(user.sala);

    if (salaActual) {
        salaActual.players = salaActual.players.filter((id) => id !== socket.id);
        if (salaActual.players.length === 0) {
            delete rooms[salaActual.id];
            borrarRegistro(salaActual.id);
        }
    }

    user.sala = null;
}

// guardar el resultado de una partida y enviarlo a la sala
function terminarPartida(sala, minijuego, ganador, perdedor, empate) {
    guardarPartida(sala, minijuego, ganador, perdedor, empate);

    if (!empate) {
        sumarVictoria(ganador);
        sumarDerrota(perdedor);
    }

    io.to(sala).emit('registro', verRegistro(sala));
}

io.on('connection', (socket) => {
    console.log('Usuario conectado');

    socket.on('join', (name) => {
        if (typeof name !== 'string' || name.trim() === '') return;
        if (name.trim().length > 20) return; // igual que el límite del login
        socket.emit('salasActualizadas', getPublicRooms());
        if (users[socket.id]) return; // ya había entrado (no borrar su sala)

        users[socket.id] = { name: name.trim(), sala: null, maquina: null };
        buscarUsuario(name.trim()); // guardar el usuario en la base de datos
        sendUsers();
    });

    // el cliente pide la lista de usuarios (por si se perdió el último aviso)
    socket.on('getUsers', () => {
        sendUsers();
    });

    socket.on('getSalas', (callback) => {
        if (typeof callback === 'function') {
            callback(getPublicRooms());
        } else {
            socket.emit('salasActualizadas', getPublicRooms());
        }
    });

    socket.on('crearSala', (data, callback) => {
        const user = users[socket.id];
        if (!user) {
            return callback?.({ ok: false, error: 'Usuari no registrat.' });
        }

        const name = typeof data?.name === 'string' ? data.name.trim() : '';
        const isPrivate = Boolean(data?.isPrivate);
        const password = typeof data?.password === 'string' ? data.password.trim() : '';

        if (!name || name.length > 20) {
            return callback?.({ ok: false, error: 'Nom de sala no vàlid.' });
        }
        if (isPrivate && !password) {
            return callback?.({ ok: false, error: 'Cal una contrasenya per a una sala privada.' });
        }

        treureUsuariDeSalaActual(socket);

        const roomId = String(nextRoomId++);
        rooms[roomId] = {
            id: roomId,
            name,
            isPrivate,
            password: isPrivate ? password : '',
            maxPlayers: 12,
            players: [socket.id]
        };

        socket.join(roomId);
        user.sala = roomId;

        sendSalas();
        sendUsers();

        callback?.({
            ok: true,
            sala: {
                id: roomId,
                name,
                isPrivate,
                players: 1,
                maxPlayers: 12
            }
        });
    });

    socket.on('joinSala', (payload, callback) => {
        const user = users[socket.id];
        if (!user) {
            return callback?.({ ok: false, error: 'Usuari no registrat.' });
        }

        const salaId = typeof payload === 'string' ? payload : payload?.salaId;
        const password = typeof payload === 'object' && payload !== null ? (payload.password || '') : '';

        const sala = rooms[salaId];
        if (!sala) {
            return callback?.({ ok: false, error: 'La sala no existeix.' });
        }
        if (user.sala === salaId) {
            return callback?.({ ok: true, salaId });
        }
        if (sala.players.length >= sala.maxPlayers) {
            return callback?.({ ok: false, error: 'La sala està plena.' });
        }
        if (sala.isPrivate && sala.password !== password) {
            return callback?.({ ok: false, error: 'Contrasenya incorrecta.' });
        }

        treureUsuariDeSalaActual(socket);

        sala.players.push(socket.id);
        socket.join(salaId);
        user.sala = salaId;

        console.log(user.name + ' ha entrado en ' + salaId);
        sendSalas();
        sendUsers();

        callback?.({ ok: true, salaId });
    });

    socket.on('entrarMaquina', (maquina) => {
        const user = users[socket.id];
        if (!user || !user.sala) return; // tiene que estar en una sala
        if (typeof maquina !== 'string' || maquina === '') return;

        // la partida es de esa máquina EN ESA SALA (otra sala tiene otra partida)
        maquina = user.sala + '/' + maquina;
        if (user.maquina === maquina) return; // ya está en esa máquina

        salirDeMaquina(socket, user); // por si estaba en otra

        socket.join('maquina:' + maquina);
        user.maquina = maquina;
        sendUsers();
        sendPartida(maquina);
    });

    socket.on('salirMaquina', () => {
        const user = users[socket.id];
        if (!user) return;

        salirDeMaquina(socket, user);
        sendUsers();
    });

    socket.on('mensaje', (texto) => {
        const user = users[socket.id];
        if (!user || !user.sala) return;
        if (typeof texto !== 'string' || texto.trim() === '') return;
        if (texto.length > 200) return;

        io.to(user.sala).emit('mensaje', {
            nombre: user.name,
            texto: texto.trim()
        });
    });

    socket.on('sentarse', () => {
        const user = users[socket.id];
        if (!user || !user.maquina) return; // tiene que estar en una máquina

        const partida = getPartida(user.maquina);
        if (partida.X && partida.X.id === socket.id) return; // ya soy X
        if (partida.O && partida.O.id === socket.id) return; // ya soy O

        const jugador = { id: socket.id, nombre: user.name };
        if (!partida.X) {
            partida.X = jugador;
        } else if (!partida.O) {
            partida.O = jugador;
        }
        sendPartida(user.maquina);
    });

    socket.on('jugar', (casilla) => {
        const user = users[socket.id];
        if (!user || !user.maquina) return;

        const partida = getPartida(user.maquina);
        if (!partida.X || !partida.O) return; // faltan jugadores
        if (partida.ganador) return; // la partida ya ha terminado

        // comprobar que es mi turno
        const jugador = partida[partida.turno];
        if (jugador.id !== socket.id) return;

        // comprobar que la casilla existe y está vacía
        if (![0, 1, 2, 3, 4, 5, 6, 7, 8].includes(casilla)) return;
        if (partida.tablero[casilla] !== '') return;

        // poner mi ficha
        partida.tablero[casilla] = partida.turno;

        const linea = buscarLinea(partida.tablero);

        if (linea) {
            // he ganado
            partida.ganador = partida.turno;
            partida.linea = linea;

            // guardar el resultado: gana el que tiene el turno, pierde el otro
            const perdedor = partida.turno === 'X' ? partida.O : partida.X;
            terminarPartida(user.sala, 'tresraya', jugador.nombre, perdedor.nombre, false);
        } else if (!partida.tablero.includes('')) {
            // no quedan huecos
            partida.ganador = 'empate';
            terminarPartida(user.sala, 'tresraya', partida.X.nombre, partida.O.nombre, true);
        } else {
            // la partida sigue: cambiar el turno
            if (partida.turno === 'X') {
                partida.turno = 'O';
            } else {
                partida.turno = 'X';
            }
        }

        sendPartida(user.maquina);
    });

    socket.on('reiniciar', () => {
        const user = users[socket.id];
        if (!user || !user.maquina) return;

        const partida = getPartida(user.maquina);
        if (!partida.ganador) return; // solo si la partida ha terminado

        // solo pueden reiniciar los jugadores
        const soyX = partida.X && partida.X.id === socket.id;
        const soyO = partida.O && partida.O.id === socket.id;
        if (!soyX && !soyO) return;

        reiniciarPartida(partida);
        sendPartida(user.maquina);
    });

    // enviar al jugador sus victorias y derrotas
    socket.on('misEstadisticas', () => {
        const user = users[socket.id];
        if (!user) return;

        socket.emit('misEstadisticas', verEstadisticas(user.name));
    });

    // enviar al jugador las partidas de su sala
    socket.on('registro', () => {
        const user = users[socket.id];
        if (!user || !user.sala) return; // tiene que estar en una sala

        socket.emit('registro', verRegistro(user.sala));
    });

    socket.on('disconnect', () => {
        treureUsuariDeSalaActual(socket); // también saca de la máquina
        delete users[socket.id];
        sendSalas();
        sendUsers();
    });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor escoltant al port ${PORT}`);
});