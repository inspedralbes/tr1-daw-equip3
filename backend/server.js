const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { buscarUsuario, sumarVictoria, sumarDerrota, verEstadisticas } = require('./db');
const { guardarPartida, verRegistro, borrarRegistro } = require('./registro');
const { palabras } = require('./palabras'); // palabras del pinturillo con impostor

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
    const lista = Object.entries(users).map(([id, u]) => ({ 
        id, 
        name: u.name, 
        sala: u.sala, 
        maquina: u.maquina,
        character: u.character,
        enBar: !!u.enBar // para mostrar quién está en el chat de voz
    }));
    io.emit('users', lista);
}

//obtindre els jugdors dins de la sala
function obtenerJugadoresSala(salaId, excluirId){
    const sala = rooms[salaId];

    if(!sala) return [];

    return sala.players.filter((id) => id !== excluirId && users[id]?.listo).map((id) => ({
        id,
        nombre: users[id].name,
        character: users[id].character,
        x: users[id].x,
        y: users[id].y,
        direccio: users[id].direccio,
        moviendose: users[id].moviendose
    }));
}

const partidas = {}; // una partida por cada máquina

// jocs que ja es poden jugar (propietat 'joc' de les pantalles a Tiled)
const JUEGOS = ['tresEnRaya', 'pinturillo'];

// 'idSala/pinturillo-21' -> 'pinturillo'
function juegoDeMaquina(maquinaKey) {
    const maquina = maquinaKey.split('/')[1] || '';
    return maquina.split('-')[0];
}

// aviso de que alguien espera para jugar, con la máquina para el botón Unirse
// 'idSala/pinturillo-21' -> el cliente recibe 'pinturillo-21'
function avisoEspera(sala, maquinaKey, jugador, texto) {
    io.to(sala).emit('mensaje', {
        tipo: 'espera',
        texto: texto,
        maquina: maquinaKey.split('/')[1],
        juego: juegoDeMaquina(maquinaKey),
        jugador: jugador
    });
}

// la partida ya no espera a nadie (llena, empezada o vacía): se quita el botón Unirse
function cerrarAviso(maquinaKey) {
    io.to(maquinaKey.split('/')[0]).emit('avisoCerrado', maquinaKey.split('/')[1]);
}

// esborrar les partides (i els rellotges) de totes les màquines d'una sala
function borrarPartidasDeSala(salaId) {
    for (const key in partidas) {
        if (key.startsWith(salaId + '/')) {
            limpiarTimerPinturillo(key);
            delete partidas[key];
        }
    }
}

// devuelve la partida de una máquina (si no existe, la crea)
function getPartida(maquina) {
    if (!partidas[maquina]) {
        partidas[maquina] = esMaquinaPinturillo(maquina)
            ? crearPartidaPinturillo()
            : {
                tipo: 'tresraya',
                X: null,
                O: null,
                tablero: ['', '', '', '', '', '', '', '', ''],
                turno: 'X',
                ganador: null,
                linea: null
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
    const partida = getPartida(maquina);

    // el pinturillo se envía a cada uno por separado (el impostor no ve la palabra)
    if (partida.tipo === 'pinturillo') {
        sendPinturillo(maquina);
        return;
    }

    io.to('maquina:' + maquina).emit('partida', partida);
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

    if (partida.tipo === 'pinturillo') {
        dejarPinturillo(id, maquina, partida);
        return;
    }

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

    const maquinaActual = user.maquina;
    const partida = getPartida(maquinaActual);
    const jugadoresAntes = [partida.X, partida.O].filter(j => j !== null).length;
    const salaVoz = 'voz:' + maquinaActual;

    // Salir de la máquina y de su sala de voz
    socket.leave('maquina:' + maquinaActual);
    socket.leave(salaVoz);
    dejarPartida(socket.id, maquinaActual);

    // Actualizar la lista de jugadores que siguen en la partida
    let usuariosVoz = [];

    if (partida.tipo === 'pinturillo') {
        usuariosVoz = partida.jugadores.map(j => ({
            id: j.id,
            nombre: j.nombre
        }));
    } else {
        usuariosVoz = [partida.X, partida.O]
            .filter(j => j !== null)
            .map(j => ({
                id: j.id,
                nombre: j.nombre
            }));
    }

    // Avisar a los jugadores que siguen conectados
    io.to(salaVoz).emit('voz:usuarios', usuariosVoz);

    // Contamos los jugadores que quedan (tresEnRaya)
    const jugadoresAhora = [partida.X, partida.O].filter(j => j !== null).length;

    // Si queda uno avisamos de que esta esperando
    if (partida.tipo === 'tresraya' && jugadoresAntes === 2 && jugadoresAhora === 1) {
        const jugadorEsperando = partida.X || partida.O;

        avisoEspera(user.sala, maquinaActual, jugadorEsperando.nombre,
            jugadorEsperando.nombre + ' está esperando a otro jugador para empezar el 3 en raya.');
    }

    // ya no queda nadie esperando
    if (partida.tipo === 'tresraya' && jugadoresAhora === 0) {
        cerrarAviso(maquinaActual);
    }

    user.maquina = null;
}

// Servidores para WebRTC: STUN para saber la IP pública y, si está configurado en el .env, nuestro TURN (coturn)
const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
if (process.env.TURN_URL) {
    iceServers.push({
        urls: process.env.TURN_URL,
        username: process.env.TURN_USER,
        credential: process.env.TURN_PASS
    });
}

// Saca al usuario del Bar y avisa a su sala para que cuelguen la llamada con él
function salirDelBar(socket, user) {
    if (!user.enBar) return;
    user.enBar = false;
    socket.to(user.sala).emit('salirBar', socket.id);
    sendUsers(); // la lista de usuarios ya no lo marca en el Bar
}

function treureUsuariDeSalaActual(socket) {
    const user = users[socket.id];
    if (!user || !user.sala) return;

    salirDeMaquina(socket, user); // al salir de la sala también sale de la máquina
    salirDelBar(socket, user); // y del Bar, para que los demás cuelguen

    const salaActual = rooms[user.sala];

    //notificar
    io.to(user.sala).emit('mensaje', {
        tipo: 'salida',
        texto: user.name + ' se ha ido'
    });

    socket.to(user.sala).emit('jugadorSortit', socket.id);
    socket.leave(user.sala);
    

    if (salaActual) {
        salaActual.players = salaActual.players.filter((id) => id !== socket.id);
        if (salaActual.players.length === 0) {
            delete rooms[salaActual.id];
            borrarRegistro(salaActual.id); // el registre de partides mor amb la sala
            borrarPartidasDeSala(salaActual.id);
        }
    }

    user.sala = null;
    user.listo = false;
    user.x = 0;
    user.y = 0;
    user.moviendose = false;
}

// guardar el resultado de una partida y enviarlo a la sala
// ganadores i perdedores: llistes de jugadors { id, nombre }
function terminarPartida(sala, minijuego, ganadores, perdedores, empate) {
    guardarPartida(
        sala,
        minijuego,
        ganadores.map((j) => j.nombre),
        perdedores.map((j) => j.nombre),
        empate
    );

    if (!empate) {
        ganadores.forEach((j) => sumarVictoria(j.nombre));
        perdedores.forEach((j) => sumarDerrota(j.nombre));
    }

    // cada jugador rep les seves victòries i derrotes actualitzades
    [...ganadores, ...perdedores].forEach((j) => {
        io.to(j.id).emit('misEstadisticas', verEstadisticas(j.nombre));
    });

    io.to(sala).emit('registro', verRegistro(sala));
}

io.on('connection', (socket) => {
    console.log('Usuario conectado');

    socket.on('join', (data, respuesta) => {
        const name = data?.name;
        const character= data?.character;

        if (typeof name !== 'string' || name.trim() === '') return;

        const personajesValidos = [
            'char-1',
            'char-2',
            'char-3',
            'char-4',
            'char-5',
            'char-6'
        ];

        if(!personajesValidos.includes(character)) return;

        if (name.trim().length > 20) return; // igual que el límite del login
        socket.emit('salasActualizadas', getPublicRooms());

        if (users[socket.id]) { // ya había entrado (no borrar su sala)
            if (typeof respuesta === 'function') respuesta({ ok: true });
            return;
        }

        // no puede haber dos usuarios conectados con el mismo nombre
        const nombreOcupado = Object.values(users).some(
            (u) => u.name.toLowerCase() === name.trim().toLowerCase()
        );
        if (nombreOcupado) {
            if (typeof respuesta === 'function') {
                respuesta({ ok: false, error: 'Ya hay alguien conectado con este nombre' });
            }
            return;
        }

        users[socket.id] = { 
            name: name.trim(), 
            character: character,
            sala: null,
            maquina: null, 
            x: 0, 
            y: 0 , 
            direccio: 'avall', 
            moviendose: false
        };

        buscarUsuario(name.trim()); // guardar el usuario en la base de datos
        sendUsers();

        if (typeof respuesta === 'function') respuesta({ ok: true });
    });

    // el cliente pide la lista de usuarios (por si se perdió el último aviso)
    socket.on('getUsers', () => {
        sendUsers();
    });

    socket.on('abandonarSala', () => {
        treureUsuariDeSalaActual(socket);
        sendSalas();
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
            maxPlayers: 20,
            players: [socket.id]
        };

        socket.join(roomId);
        user.sala = roomId;

        socket.emit('jugadoresIniciales',
            obtenerJugadoresSala(roomId, socket.id)
        );

        sendSalas();
        sendUsers();

        socket.emit('datosSala', { //enviamos info de la sala
            id: roomId,
            name: name,
            isPrivate: isPrivate,
            codigo: isPrivate ? password : ''
        });
        callback?.({
            ok: true,
            sala: {
                id: roomId,
                name,
                isPrivate,
                players: 1,
                maxPlayers: 20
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

        socket.emit('jugadoresIniciales', obtenerJugadoresSala(salaId, socket.id));

        console.log(user.name + ' ha entrado en ' + salaId);
        sendSalas();
        sendUsers();
        socket.emit('datosSala', { //enviamos la info de la sala a los usuarios que entran a la sala
            id: sala.id,
            name: sala.name,
            isPrivate: sala.isPrivate,
            codigo: sala.isPrivate ? sala.password : ''
        });

        io.to(salaId).emit('mensaje', {
            tipo: 'entrada',
            texto: user.name + ' ha entrado en la sala'
        });

        callback?.({ ok: true, salaId });
    });

    socket.on('entrarMaquina', (maquina) => {
        const user = users[socket.id];
        if (!user || !user.sala) return; // tiene que estar en una sala
        if (typeof maquina !== 'string' || maquina === '') return;
        if (!JUEGOS.includes(maquina.split('-')[0])) return; // màquina sense joc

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
    
    // Enviar la configuración STUN/TURN a los jugadores de una partida
    socket.on('voz:configuracion', (respuesta) => {
        const user = users[socket.id];

        if (!user || !user.maquina || !socket.rooms.has('voz:' + user.maquina)) return;
        if (typeof respuesta !== 'function') return;

        respuesta({ iceServers });
    });

    // Enviar señales WebRTC entre jugadores de la misma partida
    socket.on('voz:senal', ({destino, senal}) => {
        const user = users[socket.id];
        const otroSocket = io.sockets.sockets.get(destino);

        if(!user || !user.maquina || !otroSocket) return;

        const salaVoz = 'voz:' + user.maquina;

        // Comprobar que ambos están en la misma sala de voz
        if (!socket.rooms.has(salaVoz) || !otroSocket.rooms.has(salaVoz)) return;

        io.to(destino).emit('voz:senal', {
            origen: socket.id,
            senal: senal
        });

    });

    socket.on('sentarse', () => {
        const user = users[socket.id];
        if (!user || !user.maquina) return; // tiene que estar en una máquina

        const partida = getPartida(user.maquina);
        if (partida.X && partida.X.id === socket.id) return; // ya soy X
        if (partida.O && partida.O.id === socket.id) return; // ya soy O
        const jugadoresAntes = [partida.X, partida.O].filter(j => j !== null).length; //Cuenta cuantos jugadores hay sentados en la maquina

        const jugador = { id: socket.id, nombre: user.name };
        if (!partida.X) {
            partida.X = jugador;
        } else if (!partida.O) {
            partida.O = jugador;
        }

        // Si he conseguido sentarme, entro en la sala de voz de mi partida
        if (partida.X?.id === socket.id || partida.O?.id === socket.id) {
            const salaVoz = 'voz:' + user.maquina;

            socket.join(salaVoz);

            io.to(salaVoz).emit('voz:usuarios', 
                [partida.X, partida.O]
                    .filter(j => j !== null)
                    .map(j => ({
                        id: j.id,
                        nombre: j.nombre
                    }))
            );
        }
        const jugadoresAhora = [partida.X, partida.O].filter(j => j !== null).length;

        if (jugadoresAntes === 0 && jugadoresAhora === 1) { // si hay un jugador esperando envia lanotif
            avisoEspera(user.sala, user.maquina, user.name,
                user.name + ' está esperando a otro jugador para empezar el 3 en raya.');
        }

        if (jugadoresAntes === 1 && jugadoresAhora === 2) { // si hay 2 jugadores envia la notificacion al chat
            cerrarAviso(user.maquina);
            io.to(user.sala).emit('mensaje', {
                tipo: 'sistema',
                texto: '¡Ya hay dos jugadores! El 3 en raya puede comenzar.'
            });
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
            terminarPartida(user.sala, 'tresraya', [jugador], [perdedor], false);
        } else if (!partida.tablero.includes('')) {
            // no quedan huecos
            partida.ganador = 'empate';
            terminarPartida(user.sala, 'tresraya', [partida.X], [partida.O], true);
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

    //Guardar pos actual del jugador en servidor y enviar su movimiento a los demas
    socket.on('jugadorMoviment', (datos) => {
        const user = users[socket.id];

        if(!user || !user.sala) return;

        //comprueba que el numbero de x y y sean validos i finitos.
        if(!Number.isFinite(datos?.x) || !Number.isFinite(datos?.y)) return;

        const direcciones = ['avall', 'amunt', 'esquerra', 'dreta'];

        //Valida que las direcciones sean las mismas
        if(!direcciones.includes(datos.direccio)) return;

        user.x = datos.x;
        user.y = datos.y;
        user.direccio = datos.direccio;
        user.moviendose = Boolean(datos.moviendose);
        user.listo = true;

        socket.to(user.sala).emit('jugadorMoviment', {
            id: socket.id,
            nombre: user.name,
            character: user.character,
            x: user.x,
            y: user.y,
            direccio: user.direccio,
            moviendose: user.moviendose
        });
    });

    // Señalización WebRTC: el servidor solo reenvía, el audio va directo entre navegadores
    socket.on('senyal', (paquete) => {
        const yo = users[socket.id];
        const otro = users[paquete?.para];

        if (!yo || !otro) return;            // los dos tienen que existir
        if (!yo.sala || yo.sala !== otro.sala) return; // y estar en la misma sala

        io.to(paquete.para).emit('senyal', { de: socket.id, datos: paquete.datos });
    });

    // Entrar al Bar: respondemos con quién ya está (para que el nuevo les llame) y los servidores STUN/TURN
    socket.on('entrarBar', (respuesta) => {
        const yo = users[socket.id];
        if (!yo || !yo.sala || typeof respuesta !== 'function') return;

        yo.enBar = true;
        sendUsers(); // la lista de usuarios lo marca en el Bar
        const ids = Object.keys(users).filter((id) =>
            id !== socket.id && users[id].sala === yo.sala && users[id].enBar);
        respuesta({ ids, iceServers });
    });

    socket.on('salirBar', () => {
        const yo = users[socket.id];
        if (yo) salirDelBar(socket, yo);
    });

    socket.on('disconnect', () => {
        treureUsuariDeSalaActual(socket); // también saca de la máquina
        delete users[socket.id];
        sendSalas();
        sendUsers();
    });

    // ---------- PINTURILLO CON IMPOSTOR ----------

    // apuntarse a la próxima partida de la máquina
    socket.on('pinturillo:unirse', () => {
        const user = users[socket.id];
        if (!user || !user.maquina) return;

        const partida = getPartida(user.maquina);
        if (partida.tipo !== 'pinturillo') return;
        if (partida.estado !== 'esperando' && partida.estado !== 'final') return; // no se entra a media partida
        if (partida.jugadores.length >= MAX_JUGADORES) return;

        const yaEsta = partida.jugadores.some((j) => j.id === socket.id);
        if (!yaEsta) {
            partida.jugadores.push({ id: socket.id, nombre: user.name, puntos: 0 });

            // el primero que se apunta avisa a la sala, como en el 3 en raya
            if (partida.jugadores.length === 1) {
                avisoEspera(user.sala, user.maquina, user.name,
                    user.name + ' está esperando jugadores para el Pinturillo (de 2 a 7).');
            }
            if (partida.jugadores.length === MAX_JUGADORES) {
                cerrarAviso(user.maquina); // ya está llena
            }
        }
        // Si estoy apuntado, entro en la sala de voz
        if (partida.jugadores.some(j => j.id === socket.id)) {
            const salaVoz = 'voz:' + user.maquina;
            socket.join(salaVoz);
            io.to(salaVoz).emit('voz:usuarios',
                partida.jugadores.map(j => ({
                    id: j.id,
                    nombre: j.nombre
                }))
            );
        }

        sendPartida(user.maquina);
    });

    // cualquier jugador apuntado puede empezar si hay suficientes
    socket.on('pinturillo:empezar', () => {
        const user = users[socket.id];
        if (!user || !user.maquina) return;

        const partida = getPartida(user.maquina);
        if (partida.tipo !== 'pinturillo') return;
        if (partida.estado !== 'esperando' && partida.estado !== 'final') return;
        if (!buscarJugador(partida, socket.id)) return; // tiene que estar apuntado
        if (partida.jugadores.length < MIN_JUGADORES) return;

        empezarPinturillo(user.maquina, partida);
    });

    // el que dibuja puede acabar su turno antes
    socket.on('pinturillo:listo', () => {
        const user = users[socket.id];
        if (!user || !user.maquina) return;

        const partida = getPartida(user.maquina);
        if (partida.tipo !== 'pinturillo' || partida.estado !== 'dibujando') return;
        if (!partida.dibujante || partida.dibujante.id !== socket.id) return;
        if (partida.dos) return; // con 2 el turno dura hasta que lo adivine

        siguienteTurno(user.maquina, partida);
    });

    socket.on('pinturillo:trazo', (trazo) => {
        const user = users[socket.id];
        if (!user || !user.maquina) return;

        const partida = getPartida(user.maquina);
        if (partida.tipo !== 'pinturillo' || partida.estado !== 'dibujando') return;
        if (!partida.dibujante || partida.dibujante.id !== socket.id) return;

        // comprobar que el trazo tiene sentido
        if (!trazo || (trazo.tipo !== 'inicio' && trazo.tipo !== 'linea')) return;
        if (typeof trazo.x !== 'number' || typeof trazo.y !== 'number') return;

        // se guarda para quien abra la máquina más tarde
        const limpio = {
            tipo: trazo.tipo,
            x: trazo.x,
            y: trazo.y,
            color: String(trazo.color),
            grosor: Number(trazo.grosor) || 4
        };
        partida.trazos.push(limpio);
        socket.to('maquina:' + user.maquina).emit('pinturillo:trazo', limpio);
    });

    // al abrir la máquina, el cliente pide todo lo que ya está dibujado
    socket.on('pinturillo:pedirLienzo', () => {
        const user = users[socket.id];
        if (!user || !user.maquina) return;

        const partida = getPartida(user.maquina);
        if (partida.tipo !== 'pinturillo') return;

        socket.emit('pinturillo:lienzo', partida.trazos);
    });

    // votar a quién crees que es el impostor (o 'nadie')
    socket.on('pinturillo:votar', (votado) => {
        const user = users[socket.id];
        if (!user || !user.maquina) return;

        const partida = getPartida(user.maquina);
        if (partida.tipo !== 'pinturillo' || partida.estado !== 'votando') return;
        if (!buscarJugador(partida, socket.id)) return; // solo votan los que juegan
        if (partida.votos[socket.id] !== undefined) return; // ya ha votado
        if (votado === socket.id) return; // no te puedes votar
        if (votado !== 'nadie' && !buscarJugador(partida, votado)) return;

        partida.votos[socket.id] = votado;

        if (todosHanVotado(partida)) {
            contarVotos(user.maquina, partida);
        } else {
            sendPartida(user.maquina);
        }
    });

    // chat del juego (y el intento del impostor cuando le pillan)
    socket.on('pinturillo:intento', (texto) => {
        const user = users[socket.id];
        if (!user || !user.maquina) return;
        if (typeof texto !== 'string' || texto.trim() === '') return;
        if (texto.length > 100) return;

        const partida = getPartida(user.maquina);
        if (partida.tipo !== 'pinturillo') return;

        const limpio = texto.trim();
        const acierta = diceLaPalabra(partida, limpio);

        // con 2 jugadores, el que adivina prueba por el chat
        if (partida.estado === 'dibujando' && partida.dos && socket.id === partida.impostor && acierta) {
            terminarDos(user.maquina, partida, true);
            return;
        }

        // el impostor pillado tiene un solo intento
        if (partida.estado === 'adivinando' && socket.id === partida.impostor) {
            partida.mensajes.push({ autor: user.name, texto: limpio, esAcierto: false });
            acabarAdivinar(user.maquina, partida, acierta);
            return;
        }

        // nadie puede chivar la palabra
        const enPartida = ['dibujando', 'votando', 'adivinando'].includes(partida.estado);
        if (enPartida && acierta) {
            socket.emit('pinturillo:aviso', 'No puedes decir la palabra');
            return;
        }

        partida.mensajes.push({ autor: user.name, texto: limpio, esAcierto: false });
        sendPartida(user.maquina);
    });
});

//------------------------------------------
// PINTURILLO CON IMPOSTOR
// Mezcla del pinturillo de Eric (máquinas, pizarra, colores, puntos)
// y del impostor (todos dibujan la misma palabra por turnos,
// pero uno no la sabe; al final se vota quién es)
//------------------------------------------
const SEGUNDOS_TURNO = 20;
const SEGUNDOS_DOS = 60; // con 2 jugadores hay un solo turno, más largo
const SEGUNDOS_VOTAR = 45;
const SEGUNDOS_ADIVINAR = 20;
const MIN_JUGADORES = 2;
const MAX_JUGADORES = 7;
// con 2 no hay impostor: uno dibuja y el otro adivina por el chat (el pinturillo de siempre)

const timersPinturillo = {};

function esMaquinaPinturillo(maquinaKey) {
    return juegoDeMaquina(maquinaKey) === 'pinturillo';
}

function crearPartidaPinturillo() {
    return {
        tipo: 'pinturillo',
        estado: 'esperando', // esperando, dibujando, votando, adivinando o final
        jugadores: [],       // { id, nombre, puntos }
        dibujante: null,
        turnos: [],          // ids en el orden en que dibujan
        turno: 0,
        impostor: null,      // id del impostor (no se envía a nadie)
        nombreImpostor: '',
        tema: '',
        palabra: '',         // no se envía al impostor
        tiempo: 0,
        votos: {},           // { id: idVotado o 'nadie' }, secretos
        trazos: [],          // todo lo dibujado en esta partida
        mensajes: [],
        resultado: '',
        dos: false,          // partida de 2: sin impostor ni votación
        numPartidas: 0
    };
}

function buscarJugador(partida, id) {
    return partida.jugadores.find((j) => j.id === id);
}

function todosHanVotado(partida) {
    return partida.jugadores.every((j) => partida.votos[j.id] !== undefined);
}

// minúsculas y sin acentos
function limpiarTexto(texto) {
    return texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function diceLaPalabra(partida, texto) {
    return partida.palabra !== '' && limpiarTexto(texto).includes(limpiarTexto(partida.palabra));
}

// cada uno recibe la partida con lo que puede ver
// (el impostor no ve la palabra y nadie ve quién es el impostor hasta el final)
function sendPinturillo(maquinaKey) {
    const partida = partidas[maquinaKey];
    if (!partida) return;
    const acabada = partida.estado === 'final';

    for (const id in users) {
        if (users[id].maquina !== maquinaKey) continue;

        const juega = !!buscarJugador(partida, id);
        const soyImpostor = juega && id === partida.impostor;

        io.to(id).emit('partida', {
            tipo: partida.tipo,
            estado: partida.estado,
            jugadores: partida.jugadores.map((j) => ({
                id: j.id,
                nombre: j.nombre,
                puntos: j.puntos,
                haVotado: partida.votos[j.id] !== undefined
            })),
            dibujante: partida.dibujante,
            tiempo: partida.tiempo,
            tema: partida.tema,
            palabra: acabada || (juega && !soyImpostor) ? partida.palabra : '',
            juego: juega,
            dos: partida.dos,
            soyImpostor: soyImpostor,
            impostor: acabada ? partida.nombreImpostor : '',
            miVoto: partida.votos[id] || null,
            mensajes: partida.mensajes,
            resultado: partida.resultado
        });
    }
}

function limpiarTimerPinturillo(maquinaKey) {
    if (timersPinturillo[maquinaKey]) {
        clearInterval(timersPinturillo[maquinaKey]);
        delete timersPinturillo[maquinaKey];
    }
}

// cuenta atrás; cuando llega a 0 llama a alAcabar
function empezarReloj(maquinaKey, partida, segundos, alAcabar) {
    limpiarTimerPinturillo(maquinaKey);
    partida.tiempo = segundos;

    timersPinturillo[maquinaKey] = setInterval(() => {
        partida.tiempo -= 1;

        if (partida.tiempo <= 0) {
            limpiarTimerPinturillo(maquinaKey);
            alAcabar();
        } else {
            sendPinturillo(maquinaKey);
        }
    }, 1000);
}

function empezarPinturillo(maquinaKey, partida) {
    const ids = partida.jugadores.map((j) => j.id);
    const elegida = palabras[Math.floor(Math.random() * palabras.length)];

    partida.tema = elegida.tema;
    partida.palabra = elegida.palabra;
    partida.numPartidas++;
    partida.dos = ids.length === 2;

    if (partida.dos) {
        // con 2: se turnan para adivinar, y el otro dibuja
        partida.impostor = ids[partida.numPartidas % 2];
        partida.turnos = ids.filter((id) => id !== partida.impostor);
    } else {
        partida.impostor = ids[Math.floor(Math.random() * ids.length)];
        // si son pocos, cada uno dibuja dos veces
        partida.turnos = ids.length <= 5 ? ids.concat(ids) : ids;
    }
    partida.nombreImpostor = buscarJugador(partida, partida.impostor).nombre;
    partida.turno = 0;
    partida.votos = {};
    partida.trazos = [];
    partida.resultado = '';
    partida.mensajes = [{
        autor: 'Sistema',
        texto: partida.dos
            ? '¡Empieza la partida! ' + partida.nombreImpostor + ' tiene que adivinar el dibujo.'
            : '¡Empieza la partida! Uno de vosotros es el impostor.',
        esAcierto: true
    }];

    partida.estado = 'dibujando';
    cerrarAviso(maquinaKey); // ya ha empezado
    io.to('maquina:' + maquinaKey).emit('pinturillo:lienzo', []); // pizarra en blanco
    empezarTurno(maquinaKey, partida);
}

function empezarTurno(maquinaKey, partida) {
    // saltar a los que se han ido
    while (partida.turno < partida.turnos.length && !buscarJugador(partida, partida.turnos[partida.turno])) {
        partida.turno++;
    }

    // ya han dibujado todos
    if (partida.turno >= partida.turnos.length) {
        if (partida.dos) {
            terminarDos(maquinaKey, partida, false); // no lo ha adivinado a tiempo
        } else {
            empezarVotacion(maquinaKey, partida);
        }
        return;
    }

    const jugador = buscarJugador(partida, partida.turnos[partida.turno]);
    partida.dibujante = { id: jugador.id, nombre: jugador.nombre };

    const segundos = partida.dos ? SEGUNDOS_DOS : SEGUNDOS_TURNO;
    empezarReloj(maquinaKey, partida, segundos, () => siguienteTurno(maquinaKey, partida));
    sendPinturillo(maquinaKey);
}

function siguienteTurno(maquinaKey, partida) {
    partida.turno++;
    empezarTurno(maquinaKey, partida);
}

function empezarVotacion(maquinaKey, partida) {
    partida.estado = 'votando';
    partida.dibujante = null;
    partida.mensajes.push({ autor: 'Sistema', texto: '¿Quién es el impostor? ¡A votar!', esAcierto: true });

    empezarReloj(maquinaKey, partida, SEGUNDOS_VOTAR, () => contarVotos(maquinaKey, partida));
    sendPinturillo(maquinaKey);
}

// devuelve el id del más votado, o null si hay empate o gana 'nadie'
function masVotado(votos) {
    const cuenta = {};
    for (const id in votos) {
        cuenta[votos[id]] = (cuenta[votos[id]] || 0) + 1;
    }

    let mejor = null;
    let maximo = 0;
    for (const votado in cuenta) {
        if (cuenta[votado] > maximo) {
            maximo = cuenta[votado];
            mejor = votado;
        } else if (cuenta[votado] === maximo) {
            mejor = null; // empate
        }
    }
    return mejor === 'nadie' ? null : mejor;
}

function contarVotos(maquinaKey, partida) {
    limpiarTimerPinturillo(maquinaKey);

    // decir a quién ha votado cada uno
    for (const id in partida.votos) {
        const votante = buscarJugador(partida, id);
        const votado = buscarJugador(partida, partida.votos[id]);
        if (votante) {
            partida.mensajes.push({
                autor: 'Sistema',
                texto: votante.nombre + ' ha votado a ' + (votado ? votado.nombre : 'nadie'),
                esAcierto: false
            });
        }
    }

    if (masVotado(partida.votos) === partida.impostor) {
        // le han pillado: puede salvarse si acierta la palabra
        partida.estado = 'adivinando';
        partida.mensajes.push({
            autor: 'Sistema',
            texto: '¡Habéis pillado a ' + partida.nombreImpostor + '! Puede salvarse si acierta la palabra.',
            esAcierto: true
        });
        empezarReloj(maquinaKey, partida, SEGUNDOS_ADIVINAR, () => acabarAdivinar(maquinaKey, partida, false));
        sendPinturillo(maquinaKey);
    } else {
        buscarJugador(partida, partida.impostor).puntos += 2;
        terminarPinturillo(maquinaKey, partida, true, '¡El impostor se ha librado!');
    }
}

function acabarAdivinar(maquinaKey, partida, acierta) {
    if (acierta) {
        buscarJugador(partida, partida.impostor).puntos += 1;
        terminarPinturillo(maquinaKey, partida, true, '¡El impostor ha acertado la palabra y se salva!');
    } else {
        partida.jugadores.forEach((j) => {
            if (j.id !== partida.impostor) j.puntos += 1;
        });
        terminarPinturillo(maquinaKey, partida, false, '¡Gana el grupo!');
    }
}

// fin de la partida: se guarda en la base de datos y en el registro de la sala
function terminarPinturillo(maquinaKey, partida, ganaImpostor, texto) {
    limpiarTimerPinturillo(maquinaKey);

    partida.estado = 'final';
    partida.dibujante = null;
    partida.resultado = texto + ' El impostor era ' + partida.nombreImpostor +
        ' y la palabra era "' + partida.palabra + '".';
    partida.mensajes.push({ autor: 'Sistema', texto: partida.resultado, esAcierto: true });

    const impostor = partida.jugadores.filter((j) => j.id === partida.impostor);
    const grupo = partida.jugadores.filter((j) => j.id !== partida.impostor);
    const sala = maquinaKey.split('/')[0];

    if (ganaImpostor) {
        terminarPartida(sala, 'pinturillo', impostor, grupo, false);
    } else {
        terminarPartida(sala, 'pinturillo', grupo, impostor, false);
    }

    sendPinturillo(maquinaKey);
}

// fin de una partida de 2: si lo adivina ganan los dos, si no pierden los dos
function terminarDos(maquinaKey, partida, acertado) {
    limpiarTimerPinturillo(maquinaKey);

    partida.estado = 'final';
    partida.dibujante = null;
    const adivina = buscarJugador(partida, partida.impostor);
    
    if (acertado) {
        adivina.puntos += 1;
        partida.resultado = '¡' + partida.nombreImpostor + ' lo ha acertado! La palabra era "' + partida.palabra + '".';
    } else {
        partida.resultado = '¡Se ha acabado el tiempo! La palabra era "' + partida.palabra + '".';
    }
    partida.mensajes.push({ autor: 'Sistema', texto: partida.resultado, esAcierto: true });

    const sala = maquinaKey.split('/')[0];
    if (acertado) {
        terminarPartida(sala, 'pinturillo', [adivina], [], false);
    } else {
        terminarPartida(sala, 'pinturillo', [], [adivina], false);
    }

    sendPinturillo(maquinaKey);
}

// parar la partida y volver a esperar (los jugadores siguen apuntados)
function volverAlInicio(maquinaKey, partida) {
    limpiarTimerPinturillo(maquinaKey);

    partida.estado = 'esperando';
    partida.dibujante = null;
    partida.impostor = null;
    partida.nombreImpostor = '';
    partida.tema = '';
    partida.palabra = '';
    partida.turnos = [];
    partida.turno = 0;
    partida.votos = {};
    partida.trazos = [];
    partida.tiempo = 0;
    partida.dos = false;

    io.to('maquina:' + maquinaKey).emit('pinturillo:lienzo', []);
    sendPinturillo(maquinaKey);
}

// un jugador se va de la máquina
function dejarPinturillo(id, maquinaKey, partida) {
    const jugador = buscarJugador(partida, id);
    if (!jugador) {
        sendPinturillo(maquinaKey); // solo miraba
        return;
    }

    const dibujaba = partida.dibujante && partida.dibujante.id === id;
    partida.jugadores = partida.jugadores.filter((j) => j.id !== id);
    delete partida.votos[id];

    const enPartida = ['dibujando', 'votando', 'adivinando'].includes(partida.estado);
    if (!enPartida) {
        if (partida.jugadores.length === 0) cerrarAviso(maquinaKey); // se han ido todos
        sendPinturillo(maquinaKey);
        return;
    }

    // sin impostor o con muy pocos jugadores no se puede seguir
    const minimo = partida.dos ? 2 : 3; // con impostor hacen falta 3
    if (id === partida.impostor || partida.jugadores.length < minimo) {
        partida.mensajes.push({ autor: 'Sistema', texto: jugador.nombre + ' se ha ido. La partida se ha parado.', esAcierto: false });
        volverAlInicio(maquinaKey, partida);
    } else if (dibujaba) {
        siguienteTurno(maquinaKey, partida);
    } else if (partida.estado === 'votando' && todosHanVotado(partida)) {
        contarVotos(maquinaKey, partida);
    } else {
        sendPinturillo(maquinaKey);
    }
}

const PORT = process.env.PORT || 3000;

server.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor escoltant al port ${PORT}`);
});