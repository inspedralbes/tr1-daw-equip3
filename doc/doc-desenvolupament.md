# ⚙️ Entorn de desenvolupament – Arcadia

## 1. Introducció

Aquest document recull les eines, tecnologies, extensions i configuracions que hem fet servir per desenvolupar i executar Arcadia en un entorn local (`localhost`).

## 2. Eines i requisits previs

Per treballar amb Arcadia es necessiten les eines següents:

| Eina | Descripció |
|---|---|
| Visual Studio Code | Editor de codi utilitzat per desenvolupar el projecte. |
| Git | Sistema de control de versions per gestionar els canvis del codi. |
| Docker | Plataforma que permet executar l'aplicació mitjançant contenidors. |
| Docker Compose | Eina per gestionar i executar conjuntament els contenidors del client i del backend. |

**Docker Compose** permet executar tots els serveis necessaris sense haver d'instal·lar manualment les dependències de Node.js a l'ordinador.

## 3. Tecnologies utilitzades

### 3.1. Frontend

- **Vue 3:** framework JavaScript utilitzat per desenvolupar la interfície de l'aplicació.
- **Vite:** eina de desenvolupament que permet executar el servidor local del client.
- **Pinia:** gestor d'estat per compartir i administrar les dades de l'aplicació.
- **PrimeVue:** biblioteca de components per construir la interfície gràfica.
- **PrimeIcons:** biblioteca d'icones utilitzada en els diferents elements visuals.
- **Phaser:** motor de desenvolupament de videojocs utilitzat per crear el món virtual 2D i gestionar els personatges i les interaccions.

### 3.2. Backend

- **Node.js:** entorn d'execució de JavaScript utilitzat al servidor.
- **Socket.IO:** biblioteca que permet la comunicació en temps real entre els usuaris i el servidor.

### 3.3. Comunicació en temps real

Arcadia utilitza **Socket.IO** per gestionar la comunicació entre els clients i el servidor, com ara el moviment dels personatges, els missatges del xat i les interaccions entre usuaris.

Per al xat de veu s'utilitza **WebRTC**, que permet establir comunicacions d'àudio entre els participants.

## 4. Estructura del projecte

El repositori està organitzat en les carpetes i fitxers principals següents:

| Element | Descripció |
|---|---|
| `client/` | Conté el codi del frontend desenvolupat amb Vue 3 i Phaser. |
| `backend/` | Conté el servidor Node.js i la gestió de les comunicacions amb Socket.IO. |
| `doc/` | Conté la documentació del projecte. |
| `docker-compose.yaml` | Configuració dels contenidors per a l'entorn de producció. |
| `docker-compose.dev.yaml` | Configuració dels contenidors per a l'entorn de desenvolupament. |

## 5. Configuració de l'entorn local (localhost)

Arcadia utilitza Docker Compose per executar el client i el backend en contenidors independents.

En l'entorn de desenvolupament, els serveis utilitzen els ports següents:

| Servei | Port | Adreça |
|---|---|---|
| Client (Vue + Vite) | 5173 | `http://localhost:5173` |
| Backend (Node.js + Socket.IO) | 3000 | `http://localhost:3000` |

La configuració de desenvolupament permet que els canvis realitzats al codi s'actualitzin automàticament sense haver de reconstruir manualment els contenidors.

### 5.1. Execució en desenvolupament

Per iniciar l'entorn local, només cal tenir Docker instal·lat i executar la comanda següent des de l'arrel del repositori:

```bash
docker compose -f docker-compose.dev.yaml up
```

Aquesta comanda inicia els contenidors del client i del backend.

Una vegada iniciats, es pot accedir a l'aplicació des del navegador:

- Client: http://localhost:5173
- Backend: port 3000.

Per aturar els serveis, cal prémer `Ctrl + C` al terminal on s'està executant Docker Compose.

Per aturar els contenidors en segon pla o eliminar-los, es pot utilitzar:

```bash
docker compose -f docker-compose.dev.yaml down
```

## 6. Variables d'entorn

Arcadia utilitza variables d'entorn per configurar diferents aspectes de l'execució de l'aplicació.

### 6.1. Fitxer `.env`

El fitxer `.env` es troba a l'arrel del projecte i és utilitzat per Docker Compose.

Aquest fitxer no es puja al repositori per evitar publicar configuracions que poden ser específiques de cada entorn.

Per crear-lo, es pot utilitzar el fitxer de plantilla `.env.example`.

```bash
cp .env.example .env
```

Les variables principals són:

| Variable | Exemple | Descripció |
|---|---|---|
| `FRONT_PORT` | `8080` | Port local on s'exposa el client en l'entorn de producció. |
| `BACK_PORT` | `3000` | Port local on s'exposa el backend. |


## 7. Control de versions# ⚙️ Entorn de desenvolupament – Arcadia

## 🎮 1. Introducció

Aquest document recull les eines, tecnologies i configuracions utilitzades per desenvolupar i executar **Arcadia** en un entorn local (`localhost`).

L'objectiu és explicar els requisits necessaris, l'estructura del projecte i els passos per posar en funcionament l'aplicació durant el desenvolupament.

## 🛠️ 2. Eines i requisits previs

Per treballar amb Arcadia es necessiten les eines següents:

| Eina | Descripció |
|---|---|
| **Visual Studio Code** | Editor de codi utilitzat per desenvolupar el projecte. |
| **Git** | Sistema de control de versions per gestionar els canvis del codi i treballar amb branques. |
| **Docker** | Plataforma que permet executar l'aplicació mitjançant contenidors. |
| **Docker Compose** | Eina que permet gestionar i executar conjuntament els contenidors del client i del backend. |

🐳 **Per què utilitzem Docker Compose?**

Permet executar els serveis necessaris per al funcionament d'Arcadia sense haver d'instal·lar manualment les dependències de Node.js a l'ordinador. Cada servei s'executa dins del seu propi contenidor.

No és necessari instal·lar extensions addicionals de Visual Studio Code per executar el projecte.

## 💻 3. Tecnologies utilitzades

### 3.1. Frontend

- **Vue 3:** framework JavaScript utilitzat per desenvolupar la interfície de l'aplicació.
- **Vite:** eina de desenvolupament que permet executar el servidor local del client.
- **Pinia:** gestor d'estat per compartir i administrar les dades de l'aplicació.
- **PrimeVue:** biblioteca de components per construir la interfície gràfica.
- **PrimeIcons:** biblioteca d'icones utilitzada en els diferents elements visuals.
- **Phaser:** motor de desenvolupament de videojocs utilitzat per crear el món virtual 2D i gestionar els personatges i les interaccions.

### 3.2. Backend

- **Node.js:** entorn d'execució de JavaScript utilitzat al servidor.
- **Socket.IO:** biblioteca que permet la comunicació en temps real entre els clients i el servidor.

### 3.3. Comunicació en temps real

Arcadia utilitza **Socket.IO** per gestionar la comunicació entre els clients i el servidor, com ara el moviment dels personatges, els missatges del xat i les interaccions entre usuaris.

Per al xat de veu s'utilitza **WebRTC**, que permet establir comunicacions d'àudio entre els participants.

## 📁 4. Estructura del projecte

El repositori està organitzat en les carpetes i fitxers principals següents:

| Carpeta o fitxer | Descripció |
|---|---|
| `client/` | Conté el codi del frontend desenvolupat amb Vue 3 i Phaser. |
| `backend/` | Conté el codi del servidor i la gestió de la comunicació amb Socket.IO. |
| `doc/` | Conté la documentació del projecte. |
| `docker-compose.yaml` | Configuració de Docker Compose per executar l'entorn habitual de l'aplicació. |
| `docker-compose.dev.yaml` | Configuració de Docker Compose per executar l'entorn de desenvolupament local. |

## 🌐 5. Configuració de l'entorn local (localhost)

Arcadia utilitza **Docker Compose** per executar el client i el backend en contenidors independents.

Els serveis principals funcionen als ports següents:

| Servei | Tecnologia | Port | Accés |
|---|---|---:|---|
| Client | Vue 3 + Vite | `5173` | `http://localhost:5173` |
| Backend | Node.js + Socket.IO | `3000` | Servei de comunicació intern del client |

El client s'obre des del navegador mitjançant `http://localhost:5173`. El backend escolta al port `3000` i gestiona la comunicació en temps real amb els clients.

Durant el desenvolupament, Vite permet actualitzar els canvis del frontend automàticament, mentre que el backend es pot reiniciar quan es detecten modificacions al codi.

### 5.1. 🚀 Execució en desenvolupament

Per iniciar Arcadia en local, cal situar-se a la carpeta arrel del projecte i executar:

```bash
docker compose -f docker-compose.dev.yaml up
```

Aquesta ordre inicia els contenidors del client i del backend amb la configuració de desenvolupament.

Un cop iniciats els serveis:

1. Obrir el navegador.
2. Accedir a `http://localhost:5173`.
3. L'aplicació Arcadia estarà disponible per fer proves en local.

Per aturar els contenidors, prémer `Ctrl + C` al terminal.

També es poden aturar els serveis amb:

```bash
docker compose -f docker-compose.dev.yaml down
```

## 🔐 6. Variables d'entorn

### 6.1. Fitxer `.env` de l'arrel

El fitxer `.env` situat a l'arrel del projecte s'utilitza per configurar determinats valors de l'entorn de producció mitjançant Docker Compose.

Aquest fitxer no es puja al repositori per evitar compartir configuracions locals o dades sensibles.

Per crear-lo, es pot utilitzar el fitxer d'exemple inclòs al projecte:

```bash
cp .env.example .env
```

Les variables definides al fitxer d'exemple són:

| Variable | Descripció |
|---|---|
| `FRONT_PORT` | Port del client quan s'executa l'entorn de producció. |
| `BACK_PORT` | Port del backend quan s'executa l'entorn de producció. |

**Important:** aquest fitxer no és necessari per iniciar l'entorn de desenvolupament amb `docker-compose.dev.yaml`, ja que aquest utilitza la seva pròpia configuració.

## 🌿 7. Control de versions amb Git

El projecte utilitza **Git** per gestionar els canvis del codi i facilitar el treball col·laboratiu mitjançant branques.

Per descarregar el repositori, executar:

```bash
git clone https://github.com/inspedralbes/tr1-daw-equip3.git
```

A continuació, entrar a la carpeta del projecte:

```bash
cd tr1-daw-equip3
```

Per treballar amb la branca de desenvolupament, es pot executar:

```bash
git switch dev
```

Un cop descarregat el projecte, ja es pot iniciar l'entorn local seguint els passos de l'apartat 5.1.

## 📚 8. Documentació complementària

Aquest document se centra en la configuració i l'execució d'Arcadia en un entorn local.

Per consultar informació més detallada sobre l'arquitectura del projecte, el funcionament dels diferents components, la comunicació entre el client i el servidor, els minijocs i el xat de veu, es pot consultar la documentació tècnica del projecte:

📖 **[Documentació tècnica d'Arcadia](./documentacio-tecnica.md)**



El projecte utilitza Git per gestionar les diferents versions del codi i facilitar el treball col·laboratiu entre els membres de l'equip.

El repositori permet treballar amb diferents branques per desenvolupar funcionalitats, corregir errors i integrar els canvis.

Per obtenir el projecte en un ordinador nou, cal clonar el repositori:

```bash
git clone URL_DEL_REPOSITORI
```

Després, cal entrar a la carpeta del projecte i executar l'entorn de desenvolupament amb Docker Compose, tal com s'ha explicat anteriorment.

