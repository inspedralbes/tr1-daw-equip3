# Documentació
Llistat d'alguns dels punts que han de quedar explicats en aquesta carpeta. Poden ser tots en aquest fitxer o en diversos fitxers enllaçats.

És obligatori modificar aquest document!!

## Documentació bàsica MÍNIMA
 * Objectius
 * Arquitectura bàsica
   * Tecnologies utilitzades
   * Interrelació entre els diversos components
 * Com crees l'entorn de desenvolupament
 * Com desplegues l'aplicació a producció
 * Llistat d'endpoints de l'API de backend (també podeu documentar-ho amb swagger)
    * Rutes
   * Exemples de JSON de peticó
   * Exemples de JSON de resposta i els seus codis d'estat 200? 404?
 * Aplicació Android
 * Altres elements importants.
 * ...

---

## Protocol de Socket.IO

El servidor és l'àrbitre: el client demana coses i el servidor les comprova. Si una petició no és vàlida, el servidor la ignora (no envia cap missatge d'error).

Cada usuari té dos llocs separats:

- **`sala`**: on és al mapa. El xat és de la sala. Room de Socket.IO: el nom de la sala.
- **`maquina`**: a quina màquina està jugant o mirant. Room de Socket.IO: `maquina:` + l'identificador.

Així, quan algú entra en una màquina, continua a la mateixa sala i al mateix xat.

### Esdeveniments del client al servidor

| Esdeveniment | Dades | Què fa | Condicions |
|---|---|---|---|
| `join` | nom (text) | Registra l'usuari i l'entra al `lobby` | El nom no pot estar buit i l'usuari no pot estar ja registrat |
| `joinSala` | nom de la sala (text) | Entra en una sala. Si en tenia una altra, en surt, i també de la màquina | Estar registrat |
| `mensaje` | text | Envia un missatge al xat de la sala | Estar en una sala. Màxim 200 caràcters |
| `entrarMaquina` | identificador (text), per exemple `tresraya-1` | Entra en una màquina. Si estava en una altra, en surt | Estar en una sala |
| `salirMaquina` | cap | Surt de la màquina i deixa lliure el lloc | Estar registrat |
| `sentarse` | cap | Demana jugar: rep el lloc X o, si està ocupat, l'O | Estar en una màquina |
| `jugar` | casella (número del 0 al 8) | Posa la fitxa en una casella | Ser el jugador que té el torn, amb dos jugadors, casella buida i partida no acabada |
| `reiniciar` | cap | Comença una partida nova | Ser X o O i que la partida hagi acabat |

Quan un usuari es desconnecta, el servidor el treu de la màquina i de la llista d'usuaris.

Si un jugador (X o O) surt de la màquina, el tauler es buida. Si surt algú que només mira, la partida continua.

### Esdeveniments del servidor al client

| Esdeveniment | Qui el rep | Dades | Quan s'envia |
|---|---|---|---|
| `users` | Tothom | Llista d'usuaris | Quan algú es registra, canvia de sala, entra o surt d'una màquina, o es desconnecta |
| `mensaje` | La sala | `{ nombre, texto }` | Quan algú escriu al xat |
| `partida` | La màquina | Estat de la partida | Quan algú entra a la màquina i quan canvia la partida |

### Exemples de dades

`users`:

```json
[
  { "id": "k3J9aQ", "name": "Anna", "sala": "sala1", "maquina": "tresraya-1" },
  { "id": "p8Lm2x", "name": "Marc", "sala": "sala1", "maquina": null }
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

Les partides es guarden a la memòria del servidor: si el servidor es reinicia, s'esborren.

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
