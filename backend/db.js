const { DatabaseSync } = require('node:sqlite');

const db = new DatabaseSync(__dirname + '/data/arcadia.db');

db.exec(`CREATE TABLE IF NOT EXISTS usuario (
    id INTEGER PRIMARY KEY,
    nombre TEXT UNIQUE,
    victorias INTEGER DEFAULT 0,
    derrotas INTEGER DEFAULT 0
)`);

function buscarUsuario(nombre) {
    let usuario = db.prepare('SELECT * FROM usuario WHERE nombre = ?').get(nombre);
    if (!usuario) {
        db.prepare('INSERT INTO usuario (nombre) VALUES (?)').run(nombre);
        usuario = db.prepare('SELECT * FROM usuario WHERE nombre = ?').get(nombre);
    }
    return usuario;
}

function sumarVictoria(nombre) {
    db.prepare('UPDATE usuario SET victorias = victorias + 1 WHERE nombre = ?').run(nombre);
}

function sumarDerrota(nombre) {
    db.prepare('UPDATE usuario SET derrotas = derrotas + 1 WHERE nombre = ?').run(nombre);
}

function verEstadisticas(nombre) {
    return db.prepare('SELECT victorias, derrotas FROM usuario WHERE nombre = ?').get(nombre);
}

module.exports = { buscarUsuario, sumarVictoria, sumarDerrota, verEstadisticas };
