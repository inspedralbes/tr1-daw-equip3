import { defineStore } from 'pinia';
import { ref } from 'vue';
import { socket } from '../socket'; // la misma conexión de siempre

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

    return { enLlamada, muteado, sinMicro, participantes, entrarBar, salirBar, silenciar };
});
