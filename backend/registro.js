// registre de partides de cada sala, només en memòria
// quan la sala es queda buida s'esborra i les partides desapareixen
const registros = {}; // { idSala: [partida, partida, ...] }

const MAXIMO = 50; // només guardem les últimes 50 partides de cada sala

// ganadores i perdedores són llistes de noms
function guardarPartida(sala, minijuego, ganadores, perdedores, empate) {
    if (!registros[sala]) registros[sala] = [];

    registros[sala].unshift({ // la més nova la primera
        minijuego,
        ganadores,
        perdedores,
        empate,
        hora: Date.now()
    });

    registros[sala] = registros[sala].slice(0, MAXIMO);
}

function verRegistro(sala) {
    return registros[sala] || [];
}

function borrarRegistro(sala) {
    delete registros[sala];
}

module.exports = { guardarPartida, verRegistro, borrarRegistro };
