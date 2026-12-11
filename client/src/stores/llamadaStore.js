import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { socket } from '../socket'; // la misma conexión de siempre
import { useSocketStore } from './socketStore';

// Chat de voz del Bar con WebRTC: el audio va directo entre navegadores,
// el servidor solo reenvía los mensajes de 'senyal' (offer y answer)
export const useLlamadaStore = defineStore('llamada', () => {
    const enLlamada = ref(false);
    const muteado = ref(false);
    const sinMicro = ref(false); // no dio permiso: escucha pero no habla
    const participantes = ref([]); // ids de los que tengo conectados

    let microfono = null; // mi audio
    const conexiones = {}; // id -> RTCPeerConnection
    const audios = {}; // id -> <audio> (si no lo guardamos, el navegador lo borra y deja de sonar)

    // servidores STUN/TURN: nos los da el servidor al entrar al Bar
    let configuracion = {};
    let configuracionVoz = {};

    // Chat de voz de las máquinas de Arcadia
    const socketStore = useSocketStore();

    const vozActiva = ref(false);
    const vozMuteada = ref(false);
    const vozSinMicro = ref(false);

    let microfonoVoz = null;

    const conexionesVoz = {};
    const audiosVoz = {};
    let vozPreparada = false;
    let senalesPendientes = [];

    function esIniciador(id) {
        return socket.id < id;
    }
    // guarda los servidores en configuracion
    function obtenerConfiguracionVoz() {
        return new Promise((resolve, reject) => {
            socket.emit('voz:configuracion', (respuesta) => {
                if (!respuesta || !respuesta.iceServers) {
                    reject(new Error('No se ha recibido la configuración ICE'));
                    return;
                }

                configuracionVoz = {
                    iceServers: respuesta.iceServers
                };

                resolve();
            });
        });
    }

    // para chats de voz en minijuegos
    function crearConexionVoz(id) {
        const conexion = new RTCPeerConnection(configuracionVoz);
        if(microfonoVoz){
            microfonoVoz.getTracks().forEach((pista) => {
                conexion.addTrack(pista,microfonoVoz);
            });
        }else {
            conexion.addTransceiver('audio', { direction: 'recvonly'}); // si no tenemos micro la conexion configura solo el audio
        }

        //cuando recibimos el audio de otro jugador
        conexion.ontrack = (e) => {
            const audio = new Audio();
            audio.srcObject = e.streams[0];
            audiosVoz[id] = audio;
            audio.play();
        };

        conexionesVoz[id] = conexion;

        return conexion;
    }

    async function llamarVoz(id){
        const conexion = crearConexionVoz(id);

        const oferta = await conexion.createOffer();
        await conexion.setLocalDescription(oferta);

        await esperarCandidatos(conexion);
        socket.emit('voz:senal', {
            destino: id,
            senal: conexion.localDescription
        });
    }

    //para chat de vooz en el bar
    function crearConexion(id) {
        const conexion = new RTCPeerConnection(configuracion);

        if (microfono) {
            microfono.getTracks().forEach((pista) => conexion.addTrack(pista, microfono));
        } else {
            conexion.addTransceiver('audio', { direction: 'recvonly' }); // sin micro: solo escuchar
        }

        // llega el audio del otro: lo reproducimos
        conexion.ontrack = (e) => {
            const audio = new Audio();
            audio.srcObject = e.streams[0];
            audios[id] = audio;
            audio.play();
        };

        conexiones[id] = conexion;
        participantes.value.push(id);
        return conexion;
    }

    // esperamos a tener todas las rutas de red (candidatos ICE),
    // así van dentro de la offer/answer y solo hay que enviar un mensaje
    function esperarCandidatos(conexion) {
        return new Promise((resolve) => {
            setTimeout(resolve, 1000); // como mucho 1 s: las rutas buenas ya han salido
            if (conexion.iceGatheringState === 'complete') return resolve();
            conexion.onicegatheringstatechange = () => {
                if (conexion.iceGatheringState === 'complete') resolve();
            };
        });
    }

    // yo acabo de llegar al Bar: llamo (offer) a uno que ya estaba
    async function llamar(id) {
        const conexion = crearConexion(id);
        await conexion.setLocalDescription(await conexion.createOffer());
        await esperarCandidatos(conexion);
        socket.emit('senyal', { para: id, datos: conexion.localDescription });
    }

    // me llega una offer (alguien nuevo me llama) o la answer a mi llamada
    socket.on('senyal', async ({ de, datos }) => {
        if (!enLlamada.value) return;

        if (datos.type === 'offer') {
            const conexion = crearConexion(de);
            await conexion.setRemoteDescription(datos);
            await conexion.setLocalDescription(await conexion.createAnswer());
            await esperarCandidatos(conexion);
            socket.emit('senyal', { para: de, datos: conexion.localDescription });
        }
        if (datos.type === 'answer' && conexiones[de]) {
            await conexiones[de].setRemoteDescription(datos);
        }
    });

    async function procesarSenalVoz(origen, senal) {
        if (!vozActiva.value) return;

        // Si recibimos una oferta
        if (senal.type === 'offer') {
            const conexion = crearConexionVoz(origen);

            await conexion.setRemoteDescription(senal);

            if (!vozActiva.value) {
                colgarVoz(origen);
                return;
            }

            const respuesta = await conexion.createAnswer();
            await conexion.setLocalDescription(respuesta);
            await esperarCandidatos(conexion);

            if (!vozActiva.value) {
                colgarVoz(origen);
                return;
            }

            socket.emit('voz:senal', {
                destino: origen,
                senal: conexion.localDescription
            });
        }

        // Si recibimos una respuesta a nuestra oferta
        if (senal.type === 'answer' && conexionesVoz[origen]) {
            await conexionesVoz[origen].setRemoteDescription(senal);
        }
    }

    socket.on('voz:senal', ({ origen, senal }) => {
        if (!vozActiva.value) return;

        if (!vozPreparada) {
            senalesPendientes.push({ origen, senal });
            return;
        }

        procesarSenalVoz(origen, senal);
    });

    //cuando alguien sale del chat de voz
    function colgarVoz(id) {
        conexionesVoz[id]?.close();

        if (audiosVoz[id]) {
            audiosVoz[id].srcObject = null;
        }

        delete conexionesVoz[id];
        delete audiosVoz[id];
    }
 
    function actualizarParticipantes() {
        const usuarios = socketStore.usuariosVoz;

        // Cerrar conexiones con jugadores que ya no están
        Object.keys(conexionesVoz).forEach((id) => {
            const sigueDentro = usuarios.some((usuario) => usuario.id === id);

            if (!sigueDentro) {
                colgarVoz(id);
            }
        });

        // Preparar conexiones con los nuevos jugadores
        usuarios.forEach((usuario) => {
            if (usuario.id === socket.id) return;
            if (conexionesVoz[usuario.id]) return;

            if (esIniciador(usuario.id)) {
                llamarVoz(usuario.id);
            }
        });
    }

    watch(
        () => socketStore.usuariosVoz, //vigilamos usuariosvoz
        () => {
            if (vozActiva.value) { //cuando hay un cambio en la lista se ejecuta la funcion actualizarParticipantes si estamos dentro 
                actualizarParticipantes();
            }
        }
    );

    async function entrarVoz() {
        vozActiva.value = true;
        vozMuteada.value = false;

        try {
            await obtenerConfiguracionVoz();
        } catch (error) {
            console.error('Error al obtener los servidores STUN/TURN:', error);
            vozActiva.value = false;
            alert('No se ha podido conectar al chat de voz. Inténtalo de nuevo.');
            return;
        }

        if (!vozActiva.value) return;

        try {
            microfonoVoz = await navigator.mediaDevices.getUserMedia({
                audio: true
            });

            vozSinMicro.value = false;
        } catch {
            microfonoVoz = null;
            vozSinMicro.value = true;
        }

        // Comprobar que seguimos dentro después de pedir permiso
        if (!vozActiva.value) {
            microfonoVoz?.getTracks().forEach((pista) => pista.stop());
            microfonoVoz = null;
            vozPreparada = false;
            senalesPendientes = [];
            return;
        }

        vozPreparada = true;

        // Procesar las señales que habían llegado mientras esperábamos el micrófono
        for (const senal of senalesPendientes) {
            await procesarSenalVoz(senal.origen, senal.senal);
        }
        senalesPendientes = [];
        actualizarParticipantes();
    }

    function silenciarVoz() {//por si queremos mutearnos
        if (!microfonoVoz) return;

        vozMuteada.value = !vozMuteada.value;

        microfonoVoz.getAudioTracks().forEach((pista) => {
            pista.enabled = !vozMuteada.value;// permite mutear sin cortar la conexion webrtc
        });
    }


    function salirVoz() {
        if (!vozActiva.value) return;

        vozActiva.value = false;
        vozPreparada = false;
        senalesPendientes = [];

        // Cerrar todas las conexiones WebRTC
        Object.keys(conexionesVoz).forEach((id) => {
            colgarVoz(id);
        });

        // Apagar el micrófono
        microfonoVoz?.getTracks().forEach((pista) => {
            pista.stop();
        });

        microfonoVoz = null;

        vozMuteada.value = false;
        vozSinMicro.value = false;
    }


    // alguien se ha ido del Bar: cuelgo con él
    socket.on('salirBar', (id) => colgar(id));

    function colgar(id) {
        conexiones[id]?.close();
        if (audios[id]) audios[id].srcObject = null;
        delete conexiones[id];
        delete audios[id];
        participantes.value = participantes.value.filter((p) => p !== id);
    }

    async function entrarBar() {
        if (enLlamada.value) return;
        enLlamada.value = true;
        muteado.value = false;

        try {
            microfono = await navigator.mediaDevices.getUserMedia({ audio: true });
            sinMicro.value = false;
        } catch {
            microfono = null; // sin permiso también puede entrar, solo escuchando
            sinMicro.value = true;
        }

        // si ha salido del Bar mientras pedíamos el micro, no entramos
        if (!enLlamada.value) {
            microfono?.getTracks().forEach((pista) => pista.stop());
            return;
        }

        // el servidor me dice quién está ya en el Bar y les llamo
        socket.emit('entrarBar', (respuesta) => {
            configuracion = { iceServers: respuesta.iceServers };
            respuesta.ids.forEach(llamar);
        });
    }

    function salirBar() {
        if (!enLlamada.value) return;
        enLlamada.value = false;
        socket.emit('salirBar');
        Object.keys(conexiones).forEach(colgar);
        microfono?.getTracks().forEach((pista) => pista.stop()); // apaga el micro
        microfono = null;
    }

    function silenciar() {
        if (!microfono) return;
        muteado.value = !muteado.value;
        microfono.getAudioTracks().forEach((pista) => { pista.enabled = !muteado.value; });
    }

    return { enLlamada, muteado, sinMicro, participantes, entrarBar, salirBar, silenciar, vozActiva, vozMuteada, vozSinMicro, entrarVoz, salirVoz, silenciarVoz };
});
