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
