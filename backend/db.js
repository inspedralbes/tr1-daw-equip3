const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

// la carpeta data no va dins la imatge (.dockerignore): la creem si no hi és
const carpeta = path.join(__dirname, 'data');
fs.mkdirSync(carpeta, { recursive: true });

const db = new DatabaseSync(path.join(carpeta, 'arcadia.db'));

// COLLATE NOCASE: "Pepe" i "pepe" són el mateix usuari
db.exec(`CREATE TABLE IF NOT EXISTS usuario (
    id INTEGER PRIMARY KEY,
    nombre TEXT UNIQUE COLLATE NOCASE,
    victorias INTEGER DEFAULT 0,
    derrotas INTEGER DEFAULT 0
)`);

// busca l'usuari i, si no existeix, el crea
// (el COLLATE NOCASE de les consultes serveix també per a bases de dades antigues)
function buscarUsuario(nombre) {
    let usuario = db.prepare('SELECT * FROM usuario WHERE nombre = ? COLLATE NOCASE').get(nombre);
    if (!usuario) {
        db.prepare('INSERT INTO usuario (nombre) VALUES (?)').run(nombre);
        usuario = db.prepare('SELECT * FROM usuario WHERE nombre = ? COLLATE NOCASE').get(nombre);
    }
    return usuario;
}

function sumarVictoria(nombre) {
    db.prepare('UPDATE usuario SET victorias = victorias + 1 WHERE nombre = ? COLLATE NOCASE').run(nombre);
}

function sumarDerrota(nombre) {
    db.prepare('UPDATE usuario SET derrotas = derrotas + 1 WHERE nombre = ? COLLATE NOCASE').run(nombre);
}

function verEstadisticas(nombre) {
    const fila = db.prepare('SELECT victorias, derrotas FROM usuario WHERE nombre = ? COLLATE NOCASE').get(nombre);
    return fila ? { victorias: fila.victorias, derrotas: fila.derrotas } : { victorias: 0, derrotas: 0 };
}

module.exports = { buscarUsuario, sumarVictoria, sumarDerrota, verEstadisticas };
