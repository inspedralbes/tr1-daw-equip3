let registro = []; // en memoria

function guardarPartida(sala, minijuego, ganador, perdedor, empate) {
    registro.push({
        sala: sala,
        minijuego: minijuego,
        ganador: ganador,
        perdedor: perdedor,
        empate: empate
    });
}

function verRegistro(sala) {
    return registro.filter((partida) => partida.sala === sala);
}

function borrarRegistro(sala) {
    registro = registro.filter((partida) => partida.sala !== sala);
}

module.exports = { guardarPartida, verRegistro, borrarRegistro };
