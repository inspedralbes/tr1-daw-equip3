# Documentació técnica d'Arcadia

## Objectius

Arcadia és un espai social virtual 2D inspirat en les sales recreatives. L'objectiu és que la gent es trobi en un mapa, parli i jugui en temps real:

- Entrar amb un nom i un avatar, i crear una sala o unir-s'hi (pública o amb contrasenya).
- Moure's pel mapa i veure els altres jugadors en temps real.
- Parlar pel xat de text de la sala i, a la zona del Bar, per veu.
- Jugar a les màquines recreatives (3 en ratlla i Pinturillo amb impostor).
- Guardar les victòries i derrotes de cada jugador.

---

## Arquitectura

### Tecnologies

| Part | Tecnologia | Carpeta |
|---|---|---|
| Interfície | Vue 3, Pinia, Vue Router, PrimeVue | `client/` |
| Mapa i avatars | Phaser 4 + Tiled | `client/src/phaser/` |
| Servidor | Node.js 22, Express, Socket.IO | `backend/` |
| Base de dades | SQLite (`node:sqlite`) | `backend/db.js` |
| Veu | WebRTC (STUN i TURN amb coturn) | `client/src/stores/llamadaStore.js` |
| Desplegament | Docker Compose, Nginx, Certbot | arrel del projecte |

### Com es relacionen els components

```text
Navegadors ── HTTPS ──> Nginx del servidor
                          ├─ /            ──> contenidor client (Nginx + build de Vue)
                          └─ /socket.io/  ──> contenidor backend (Node + Socket.IO) ──> SQLite

Navegador A <──── veu (WebRTC, directe) ────> Navegador B
Navegador A <──── contenidor turn (només si la connexió directa falla) ────> Navegador B
```

- Els clients no parlen entre ells per Socket.IO: tot passa pel servidor, que fa d'**àrbitre**.
- La veu és l'excepció: va directa entre navegadors i el servidor només fa la senyalització.
- Els usuaris, les sales, les partides i el registre són a la memòria del servidor. Les victòries i derrotes són a SQLite.

### Comunicació entre Vue i Phaser

| Direcció | Mecanisme | Per a què |
|---|---|---|
| Phaser → Vue | `game.events` `canvi-zona` | Saber en quina zona és el jugador (el Bar activa la veu) |
| Phaser → Vue | `game.events` `canvi-maquina` (`{ id, joc }` o `null`) | Mostrar l'avís per jugar amb la tecla E |
| Vue → Phaser | `registry` `bloqueado` | Aturar el moviment mentre hi ha un joc obert |
| Vue → Phaser | propietats de l'escena (`username`, `character`, `socketStore`) | Dades inicials del jugador |
| Phaser ↔ Pinia | `socketStore` | Enviar la pròpia posició i rebre la dels altres |

`PhaserCanvas.vue` crea el joc a `onMounted` i el destrueix a `onUnmounted`.

### Per què Vue Router

Fem servir Vue Router en lloc de `v-if` perquè cada vista té la seva URL, el botó d'enrere del navegador funciona i podem protegir rutes: no es pot entrar a `/room` sense ser dins d'una sala.

---

## Entorn de desenvolupament

Només cal Git i Docker.

```bash
git clone https://github.com/inspedralbes/tr1-daw-equip3.git
cd tr1-daw-equip3
git switch dev
docker compose -f docker-compose.dev.yaml up
```

- Client: http://localhost:5173 (s'actualitza sol en guardar).
- Backend: port 3000 (es reinicia sol amb `node --watch`).
- En local la veu fa servir només STUN: no cal el servidor TURN.

Treballem amb GitFlow: una branca per funcionalitat, pull request a `dev` revisada per un company, i pull request de `dev` a `main` per publicar.

---

## Desplegament a producció

URL: https://arcadia.daw.inspedralbes.cat

El servidor és un VPS amb Docker, un Nginx que fa de proxy invers amb HTTPS (Certbot) i el codi a `/opt/arcadia`, a la branca `main`.

1. Només la primera vegada, crear el fitxer `.env` a partir de `.env.example` (no es puja mai al repositori):

   | Variable | Descripció |
   |---|---|
   | `FRONT_PORT`, `BACK_PORT` | Ports del client i del backend, només a `127.0.0.1` |
   | `TURN_IP` | IP pública del servidor |
   | `TURN_URL` | `turn:domini:3478` |
   | `TURN_USER`, `TURN_PASS` | Credencials del servidor TURN |

2. Publicar:

   ```bash
   cd /opt/arcadia
   git pull
   docker compose up -d --build
   docker compose ps
   ```

3. Per tornar enrere: `git checkout <commit anterior>` i `docker compose up -d --build`.

No s'ha de fer servir mai `docker compose down -v`, perquè esborra el volum de la base de dades.

### Seguretat

- El client i el backend només escolten a `127.0.0.1`; des de fora només s'hi arriba pel Nginx.
- El TURN és l'únic servei amb ports públics i té prohibit retransmetre cap a adreces de xarxes privades.
- El tallafocs (`ufw`) i `fail2ban` estan actius, i per SSH només s'entra amb clau.

---

## API HTTP i aplicació Android

El backend no té rutes HTTP pròpies: tota la comunicació és per Socket.IO (vegeu el protocol). No hi ha aplicació Android.

---

## Protocol de Socket.IO

El servidor és l'àrbitre: el client demana coses i el servidor les comprova. Si una petició no és vàlida, el servidor la ignora (no envia cap missatge d'error), excepte en els esdeveniments amb callback, que responen `{ ok: false, error }`.

Cada usuari té dos llocs separats:

- **`sala`**: la sala on és (el seu mapa, el xat i la llista d'usuaris). Room de Socket.IO: l'id de la sala (`"1"`, `"2"`...).
- **`maquina`**: la màquina on juga o mira. La clau és `sala/màquina` (per exemple `1/tresEnRaya-21`), així dues sales diferents no comparteixen partida. Room de Socket.IO: `maquina:` + la clau.

Així, quan algú entra en una màquina, continua a la mateixa sala i al mateix xat. No hi ha sala per defecte: cal crear-ne una o unir-s'hi.

### Esdeveniments del client al servidor

| Esdeveniment | Dades | Què fa | Condicions |
|---|---|---|---|
| `join` | `{ name, character }` + callback | Registra l'usuari i el guarda a la BD. Respon `{ ok: true }` o `{ ok: false, error }` | Nom no buit, màxim 20 caràcters i que ningú connectat el tingui. `character` de `char-1` a `char-6` |
| `getUsers` | cap | Torna a enviar la llista `users` | — |
| `getSalas` | callback | Respon amb la llista de sales | — |
| `crearSala` | `{ name, isPrivate, password }` + callback | Crea la sala i hi entra. Respon `{ ok: true, sala }` | Estar registrat. Nom de màxim 20 caràcters. Contrasenya si és privada |
| `joinSala` | id de la sala, o `{ salaId, password }` + callback | Entra a la sala (si era en una altra, en surt, i també de la màquina). Respon `{ ok: true, salaId }` | Que existeixi, que no estigui plena (20) i la contrasenya si és privada |
| `abandonarSala` | cap | Surt de la sala | — |
| `mensaje` | text | Envia un missatge al xat de la sala | Estar en una sala. Màxim 200 caràcters |
| `jugadorMoviment` | `{ x, y, direccio, moviendose }` | Guarda la posició i l'envia a la resta de la sala | Estar en una sala. `x` i `y` números. `direccio`: `avall`, `amunt`, `esquerra` o `dreta` |
| `entrarMaquina` | identificador, per exemple `tresEnRaya-21` | Entra a la màquina d'aquesta sala. Si era en una altra, en surt | Estar en una sala. El joc ha de ser `tresEnRaya` o `pinturillo` |
| `salirMaquina` | cap | Surt de la màquina i deixa lliure el lloc | Estar registrat |
| `sentarse` | cap | Demana jugar al 3 en ratlla: rep el lloc X o, si està ocupat, l'O | Estar en una màquina |
| `jugar` | casella (número del 0 al 8) | Posa la fitxa en una casella | Ser el jugador que té el torn, amb dos jugadors, casella buida i partida no acabada |
| `reiniciar` | cap | Comença una partida nova | Ser X o O i que la partida hagi acabat |
| `misEstadisticas` | cap | Demana les meves victòries i derrotes | Estar registrat |
| `registro` | cap | Demana les últimes partides de la sala | Estar en una sala |

Quan un usuari es desconnecta, el servidor el treu de la màquina, de la sala i de la llista d'usuaris. Si un jugador (X o O) surt de la màquina, el tauler es buida. Si surt algú que només mira, la partida continua.

### Esdeveniments del servidor al client

| Esdeveniment | Qui el rep | Dades | Quan s'envia |
|---|---|---|---|
| `users` | Tothom | Llista d'usuaris | Quan algú es registra, canvia de sala, entra o surt d'una màquina, o es desconnecta |
| `salasActualizadas` | Tothom | Llista de sales | Quan es crea una sala, algú hi entra o en surt |
| `datosSala` | Qui entra a la sala | `{ id, name, isPrivate, codigo }` | En crear una sala o unir-s'hi |
| `jugadoresIniciales` | Qui entra a la sala | Llista de jugadors amb la seva posició | En crear una sala o unir-s'hi, per pintar els que ja hi són |
| `jugadorMoviment` | La sala (menys qui es mou) | `{ id, nombre, character, x, y, direccio, moviendose }` | Quan algú es mou |
| `jugadorSortit` | La sala | id de l'usuari | Quan algú surt de la sala |
| `mensaje` | La sala | `{ nombre, texto }` o `{ tipo, texto }` | Missatges del xat i avisos (vegeu més avall) |
| `avisoCerrado` | La sala | identificador de la màquina | Quan una partida que esperava jugadors s'omple o comença (s'amaga el botó Unir-se) |
| `partida` | La màquina | Estat de la partida del 3 en ratlla | Quan algú entra a la màquina i quan canvia la partida |
| `misEstadisticas` | Qui ho demana, i els jugadors en acabar una partida | `{ victorias, derrotas }` | Quan es demana i quan acaba una partida |
| `registro` | Qui ho demana | Llista de partides de la sala | Quan es demana |

Tipus de `mensaje`:

| `tipo` | Exemple | Camps extra |
|---|---|---|
| (cap) | Missatge normal del xat | `nombre` |
| `entrada` / `salida` | "Anna ha entrado en la sala" | — |
| `sistema` | "¡Ya hay dos jugadores!" | — |
| `espera` | "Anna está esperando a otro jugador..." | `maquina`, `juego`, `jugador` (per al botó Unir-se) |

El Pinturillo té el seu propi apartat més avall.

### Exemples de dades

`users`:

```json
[
  { "id": "k3J9aQ", "name": "Anna", "sala": "1", "maquina": "1/tresEnRaya-21", "character": "char-2" },
  { "id": "p8Lm2x", "name": "Marc", "sala": "1", "maquina": null, "character": "char-5" }
]
```

`crearSala` (petició i resposta):

```json
{ "name": "Retro", "isPrivate": true, "password": "1234" }
```

```json
{ "ok": true, "sala": { "id": "1", "name": "Retro", "isPrivate": true, "players": 1, "maxPlayers": 20 } }
```

`registro`:

```json
[
  { "minijuego": "tresraya", "ganadores": ["Anna"], "perdedores": ["Marc"], "empate": false, "hora": 1765290000000 }
]
```

`partida`:

```json
{
  "X": { "id": "k3J9aQ", "nombre": "Anna" },
  "O": { "id": "w5Rt7b", "nombre": "Laia" },
  "tablero": ["X", "X", "X", "O", "O", "", "", "", ""],
  "turno": "X",
  "ganador": "X",
  "linea": [0, 1, 2]
}
```

| Camp | Valors |
|---|---|
| `X`, `O` | `{ id, nombre }` o `null` si el lloc està lliure |
| `tablero` | 9 caselles amb `""`, `"X"` o `"O"` |
| `turno` | `"X"` o `"O"` |
| `ganador` | `null`, `"X"`, `"O"` o `"empate"` |
| `linea` | Les 3 caselles guanyadores, o `null` |

El tauler es numera així:

```text
 0 | 1 | 2
 3 | 4 | 5
 6 | 7 | 8
```

Les partides i el registre es guarden a la memòria del servidor: si el servidor es reinicia, s'esborren. Les victòries i derrotes es guarden a SQLite (`backend/data`) i no es perden.

---

## Pinturillo amb impostor

De 2 a 7 jugadors. Es dibuixa una paraula entre tots i un jugador, l'impostor, no la sap. El servidor envia a cadascú només el que pot veure: l'impostor no rep la paraula i ningú sap qui és l'impostor fins al final.

### Regles

- **De 3 a 7 jugadors:** cada torn de dibuix dura 20 s (amb 5 o menys, cadascú dibuixa dues vegades). Després es vota (45 s). Si l'impostor no és descobert, guanya 2 punts. Si el descobreixen, té un intent (20 s) per encertar la paraula: si l'encerta guanya 1 punt i, si no, el grup guanya 1 punt cadascú.
- **2 jugadors:** un dibuixa i l'altre endevina (60 s). Només puntua, i només compta a les estadístiques, qui endevina.

### Client → servidor

| Esdeveniment | Dades | Què fa | Condicions |
|---|---|---|---|
| `pinturillo:unirse` | cap | S'apunta a la partida | Partida no començada i menys de 7 jugadors |
| `pinturillo:empezar` | cap | Comença la partida | Estar apuntat i mínim 2 jugadors |
| `pinturillo:trazo` | `{ tipo, x, y, color, grosor }` | Dibuixa. `tipo` és `inicio` o `linea` | Ser qui té el torn de dibuix |
| `pinturillo:listo` | cap | Acaba el torn abans d'hora | Ser qui dibuixa, amb 3 jugadors o més |
| `pinturillo:pedirLienzo` | cap | Demana tot el que ja està dibuixat | Estar a la màquina |
| `pinturillo:votar` | id d'un jugador o `"nadie"` | Vota qui és l'impostor | Un vot per jugador, no a un mateix |
| `pinturillo:intento` | text (màxim 100) | Xat del joc i intent d'endevinar | Estar a la màquina |

### Servidor → client

| Esdeveniment | Qui el rep | Dades |
|---|---|---|
| `partida` | Cadascú de la màquina, per separat | `{ tipo: "pinturillo", estado, jugadores, dibujante, tiempo, tema, palabra, juego, dos, soyImpostor, impostor, miVoto, mensajes, resultado }` |
| `pinturillo:trazo` | La resta de la màquina | El traç dibuixat |
| `pinturillo:lienzo` | La màquina o qui ho demana | Llista de traços |
| `pinturillo:aviso` | Qui ha escrit | Text, per exemple "No puedes decir la palabra" |

`estado` pot ser `esperando`, `dibujando`, `votando`, `adivinando` o `final`.

---

## Xat de veu als minijocs

Els jugadors d'una mateixa partida (els dos del 3 en ratlla o els apuntats al Pinturillo) parlen per veu amb WebRTC. Entren a la room `voz:` + clau de la màquina en asseure's o apuntar-se.

| Esdeveniment | Direcció | Dades | Què fa |
|---|---|---|---|
| `voz:usuarios` | servidor → room de veu | `[{ id, nombre }]` | Qui és a la veu de la partida |
| `voz:configuracion` | client → servidor | callback | Respon `{ iceServers }` (STUN i TURN) |
| `voz:senal` | client → servidor | `{ destino, senal }` | Envia una offer o una answer |
| `voz:senal` | servidor → client | `{ origen, senal }` | La reenvia, només si tots dos són a la mateixa room de veu |

De cada parella només truca un (el que té l'id de socket més petit), així no es truquen alhora.

---

## Xat de veu del Bar (WebRTC)

Quan un usuari entra a la zona **Bar** del mapa, es connecta per veu amb els altres usuaris de la seva sala que també hi són. L'àudio va **directe entre navegadors** amb WebRTC: el servidor només fa d'intermediari (senyalització) i no rep mai l'àudio.

### Qui decideix quan comença la trucada

Ho decideix el **client**. Phaser ja sap en quina zona és el jugador i avisa Vue amb l'esdeveniment `canvi-zona`. Quan la zona és `Bar`, el client envia `entrarBar`, i quan en surt, `salirBar`.

El servidor continua sent l'àrbitre: guarda qui és al Bar (`enBar`) i només deixa enviar senyals entre usuaris de la mateixa sala.

### Com es connecten

1. L'usuari A entra al Bar i envia `entrarBar`. El servidor li respon amb els ids dels que ja hi són.
2. A crea una connexió (`RTCPeerConnection`) amb cadascun i li envia una **offer** amb `senyal`.
3. B rep l'offer, crea la seva connexió i respon amb una **answer**, també amb `senyal`.
4. A partir d'aquí l'àudio va directe d'un navegador a l'altre.

Només truca el que arriba, i els altres responen. Així dos usuaris no es truquen alhora.

Els candidats ICE (les possibles rutes de xarxa) no s'envien un per un: s'esperen com a màxim 1 segon i van dins de l'offer o l'answer. Així només hi ha un tipus de missatge.

Fem servir WebRTC directe, sense llibreries com simple-peer, perquè amb Vite calien canvis a la configuració i el codi queda curt igualment.

### Esdeveniments

| Esdeveniment | Direcció | Dades | Què fa |
|---|---|---|---|
| `entrarBar` | client → servidor | callback | Marca l'usuari com a dins del Bar i respon amb els ids dels que ja hi són i els servidors STUN/TURN |
| `salirBar` | client → servidor | cap | Treu l'usuari del Bar |
| `salirBar` | servidor → sala | id de l'usuari | Avisa que algú ha sortit, per penjar la connexió amb ell |
| `senyal` | client → servidor | `{ para, datos }` | Envia una offer o una answer a un altre usuari |
| `senyal` | servidor → client | `{ de, datos }` | Reenvia l'offer o l'answer al destinatari |

Si un usuari es desconnecta o canvia de sala estant al Bar, el servidor també envia `salirBar` a la seva sala.

Exemple de resposta d'`entrarBar` (dos usuaris ja eren al Bar):

```json
{
  "ids": ["k3J9aQ", "p8Lm2x"],
  "iceServers": [
    { "urls": "stun:stun.l.google.com:19302" },
    { "urls": "turn:arcadia.daw.inspedralbes.cat:3478", "username": "...", "credential": "..." }
  ]
}
```

Exemple de `senyal` que rep el client:

```json
{
  "de": "k3J9aQ",
  "datos": { "type": "offer", "sdp": "v=0..." }
}
```

### Interfície

Quan l'usuari és al Bar surt un panell amb el nombre de persones connectades i dos botons:

- **Silenciar / Activar micro**: deixa d'enviar so sense tallar la connexió.
- **Sortir**: penja la trucada i apaga el micròfon.

Si l'usuari no dona permís al micròfon, pot entrar igualment: escolta els altres però no parla.

A la llista d'usuaris de la sala surt 🎙️ al costat de qui és al xat de veu. Per això la llista `users` inclou el camp `enBar` (`true` o `false`), i el servidor la torna a enviar quan algú entra o surt del Bar.

L'estat de la trucada (si hi és, si està silenciat, amb qui està connectat) es guarda a Pinia, a `client/src/stores/llamadaStore.js`.

### Servidor TURN (coturn)

Amb STUN els navegadors descobreixen la seva IP pública i intenten connectar-se directament. Si un tallafocs ho impedeix (per exemple, el de l'institut), el **TURN** fa de pont i retransmet l'àudio.

- És el servei `turn` del `docker-compose.yaml` (imatge `coturn/coturn`).
- L'usuari i la contrasenya són a l'`.env` (`TURN_USER`, `TURN_PASS`), que no es puja al repositori. Vegeu `.env.example`.
- El backend llegeix `TURN_URL`, `TURN_USER` i `TURN_PASS` i els envia al client a la resposta d'`entrarBar`. Així no queden escrits al codi del client.
- Si `TURN_URL` està buit, només es fa servir STUN.
- Ports: `3478` (TCP i UDP) i `49160-49200` (UDP). A diferència del front i del back, **han de ser públics**, perquè els navegadors s'hi connecten des de fora. Al servidor cal obrir-los al tallafocs (`ufw`).

### Limitacions

- Només és veu, sense vídeo.
- Les credencials del TURN són fixes: qualsevol usuari de l'aplicació les pot veure. Per a un projecte real caldrien credencials temporals.
