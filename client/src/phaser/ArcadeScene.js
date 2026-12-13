import Phaser from 'phaser';
import { crearMaquinas, comprobarMaquinas } from './maquinas';

export class ArcadeScene extends Phaser.Scene {
    constructor() {
        super('ArcadeScene');
    }

    preload() {
        // Tilesets
        this.load.image('floors', '/assets/tilesets/arcadia_tileset_32x32.png');
        this.load.image('arcadeAssets', '/assets/tilesets/assetsArcadeV1.png');
        this.load.image('arcadeWalls', '/assets/tilesets/office_walls_tileset.png');
        this.load.image('wallsDetails', '/assets/tilesets/tileset_environment.png');
        this.load.image('props', '/assets/tilesets/tileset_props.png');

        // Mapa
        this.load.tilemapTiledJSON('mapa_arcade', '/assets/maps/mapa.json');

        // Personaje
        for(let i = 1; i <= 6; i++){
            this.load.spritesheet(
                `char-${i}`,
                `/assets/sprites/char-${i}/spritesheet.png`,
                {
                    frameWidth: 48,
                    frameHeight: 48
                }
            );
        }
    }

    create() {
        const map = this.make.tilemap({ key: 'mapa_arcade' });

        this.zones = [];
        this.zonaActual = null;
        this.jugadoresOtros = {};
        
        // Cargamos los tilesets
        const floors = map.addTilesetImage('arcadia_tileset_32x32', 'floors');
        const arcadeAssets = map.addTilesetImage('assetsArcadeV1', 'arcadeAssets');
        const walls = map.addTilesetImage('office_walls_tileset', 'arcadeWalls');
        const wallsDetails = map.addTilesetImage('tileset_environment', 'wallsDetails');
        const props = map.addTilesetImage('tileset_props', 'props');

        if (!floors || !arcadeAssets || !walls || !wallsDetails || !props) {
            console.error('Error: no se han encontrado todos los tilesets');
            return;
        }

        const tilesets = [
            floors,
            arcadeAssets,
            walls,
            wallsDetails,
            props
        ];

        // Creamos las capas del mapa
        const capaTerra = map.createLayer('floors', tilesets, 0, 0);
        const capaObj0 = map.createLayer('obj0', tilesets, 0, 0);
        const capaParets = map.createLayer('walls', tilesets, 0, 0);
        const capaWallsDetails = map.createLayer('walls_details', tilesets, 0, 0);
        const capaParets2 = map.createLayer('walls2', tilesets, 0, 0);
        const capaObj = map.createLayer('obj', tilesets, 0, 0);
        const capaObj1 = map.createLayer('obj1', tilesets, 0, 0);
        const capaObj2 = map.createLayer('obj2', tilesets, 0, 0);
        const capaLamps = map.createLayer('lamps', tilesets, 0 , 0);
        const capaObj3 = map.createLayer('obj3', tilesets, 0 , 0);
        capaLamps.setDepth(3); //para que las lamparas se vean por encima de george
        capaObj3.setDepth(3);

        // Colisiones
        capaParets?.setCollisionByProperty({ Collides: true });
        capaParets2?.setCollisionByProperty({ Collides: true });
        capaWallsDetails?.setCollisionByProperty({ Collides: true });

        capaObj0?.setCollisionByProperty({ Collides: true });
        capaObj?.setCollisionByProperty({ Collides: true });
        capaObj1?.setCollisionByProperty({ Collides: true });
        capaObj2?.setCollisionByProperty({ Collides: true });

        // Capas que tendrán colisiones con el jugador
        const capesCollisio = [
            capaParets,
            capaParets2,
            capaWallsDetails,
            capaObj0,
            capaObj,
            capaObj1,
            capaObj2
        ];

        // Límites para que la camara no se salga del mapa
        this.physics.world.setBounds(
            0,
            0,
            map.widthInPixels,
            map.heightInPixels
        );

        // Leemos la capa de objetos de Tiled
        const capaObjectes = map.getObjectLayer('Objectes');
        const capaSpawn = map.getObjectLayer('Spawn');
        const elementsDetectats = [];

        capaObjectes?.objects.forEach((obj) => {
            const propiedades = this.obtenirPropietats(obj);

            // Calculamos el centro del objeto
            const cx = obj.x + (obj.width || 0) / 2;
            const cy = obj.y + (obj.height || 0) / 2;

            // Zonas del mapa
            if (propiedades.tipus === 'zona') {
                const rect = new Phaser.Geom.Rectangle(
                    obj.x,
                    obj.y,
                    obj.width,
                    obj.height
                );

                this.zones.push({
                    nom: propiedades.nomSala || 'Sala',
                    rect
                });

                elementsDetectats.push({
                    tipus: 'Zona',
                    nom: propiedades.nomSala || 'Sense nom',
                    aforament: propiedades.aforament || 0
                });
            }

            // Pantallas
            if (propiedades.tipus === 'pantalla') {
            
                elementsDetectats.push({
                    tipus: 'pantalla',
                    nom: propiedades.titol || 'Pantalla'
                });
            }
        });

        // Spawn del jugador
        capaSpawn?.objects.forEach((obj) => {
            const cx = obj.x + (obj.width || 0) / 2;
            const cy = obj.y + (obj.height || 0) / 2;

            this.character = this.character || 'char-1';
            this.jugador = this.physics.add.sprite(
                cx, 
                cy, 
                this.character, 
                0
            );
            this.jugador.setDepth(2);

            this.jugador.body.setSize(16, 12);
            this.jugador.body.setOffset(16, 32);

            this.jugador.setCollideWorldBounds(true);

            // Colisiones
            capesCollisio.forEach((capa) => {
                if (capa) {
                    this.physics.add.collider(this.jugador, capa);
                }
            });

            // Camara
            this.cameras.main.setBounds(
                0,
                0,
                map.widthInPixels,
                map.heightInPixels
            );

            this.cameras.main.startFollow(this.jugador);
            this.cameras.main.setZoom(1.5);
        });

        // Comprobamos que exista el jugador
        if (!this.jugador) {
            console.error('Error: no se ha encontrado el spawn del jugador');
            return;
        }

        // Etiqueta encima del jugador
        this.etiqueta = this.add.text(
            this.jugador.x,
            this.jugador.y - 28,
            this.username || 'Jugador',
            {
                fontSize: '8px',
                fontFamily: '"Press Start 2P"',
                color: '#a8a7f3',
                backgroundColor: '#1e223b',
                padding: {
                    x: 6,
                    y: 5
                }
            }
        ).setOrigin(0.5);

        this.etiqueta.setDepth(4);
        // Dirección inicial
        this.direccio = 'avall';

        this.frameQuiets = {
            avall: 0,
            esquerra: 1,
            amunt: 2,
            dreta: 3
        };

        // Animaciones
        this.crearAnimacions();

        //crea los obj de los otros jugadores
        this.socketStore.jugadoresIniciales.forEach((jugador) => {
            this.crearJugadorOtro(jugador);
        });

        //escucha cuando llega una nueva lista de jugadores iniciales
        this.socketStore.socket.on('jugadoresIniciales', this.listenerJugadoresIniciales = (jugadores) => {
             if (!this.add) return; //evita que una escena destruida intente crear sprites
            //eliminamos los sprites de la sala anterior
            Object.keys(this.jugadoresOtros).forEach((id) => {
                this.eliminarJugadorOtro(id);
            });

            //creamos los sprites de los jugadores de la nueva sala
            jugadores.forEach((jugador) => {
                this.crearJugadorOtro(jugador);
            });
        });

        //escucha los movimientos de los demas jugadores
        this.socketStore.socket.on('jugadorMoviment', this.listenerMovimiento = (datos) => {
            if (!this.add) return;
            this.actualizarJugadorOtro(datos);
        });

        //escucha cuando un jugador abandona la sala
        this.socketStore.socket.on('jugadorSortit', this.listenerSalida = (id) => {
            this.eliminarJugadorOtro(id);
        });

        // Controles
        this.cursors = this.input.keyboard.createCursorKeys();
        this.teclesWASD = this.input.keyboard.addKeys('W,A,S,D', false);

        this.time.addEvent({
            delay:100,
            loop:true,
            callback: () => {
                if(!this.jugador) return;

                this.socketStore.enviarMovimiento({
                    x: this.jugador.x,
                    y: this.jugador.y,
                    direccio: this.direccio,
                    moviendose: this.jugador.body.velocity.x !== 0 ||
                    this.jugador.body.velocity.y !== 0
                });
            }
        });

        // Comunicamos los elementos detectados a Vue
        this.game.events.emit('mapa-carregat', elementsDetectats);
        crearMaquinas(this, capaObjectes);    
        
        const limpiarListeners = () => {
            this.socketStore.socket.off('jugadorMoviment', this.listenerMovimiento);
            this.socketStore.socket.off('jugadorSortit', this.listenerSalida);
            this.socketStore.socket.off('jugadoresIniciales', this.listenerJugadoresIniciales);
        };

        this.events.once('shutdown', limpiarListeners);//limpiamos los listeners
        this.events.once('destroy', limpiarListeners);
    }

    // Creamos las animaciones de George
    crearAnimacions() {
        const dirs = [
            { clau: 'caminar-avall', frames: [0, 4, 8, 12] },
            { clau: 'caminar-esquerra', frames: [1, 5, 9, 13] },
            { clau: 'caminar-amunt', frames: [2, 6, 10, 14] },
            { clau: 'caminar-dreta', frames: [3, 7, 11, 15] }
        ];

        //creem les animacions per cadascun dels 6 spritesheets
        for (let i = 1; i <= 6; i++) {
            const character = `char-${i}`;

            dirs.forEach((d) => {
                this.anims.create({
                    key: `${character}-${d.clau}`,
                    frames: this.anims.generateFrameNumbers(character, {
                        frames: d.frames
                    }),
                    frameRate: 8,
                    repeat: -1
                });
            });
        }
    }


    //creamos los sprites de los otros jugadores y su etiqueta
    crearJugadorOtro(datos){
        if(this.jugadoresOtros[datos.id]){
            this.actualizarJugadorOtro(datos);
            return;
        }

        const character = datos.character || 'char-1';
        const sprite = this.add.sprite(
            datos.x,
            datos.y,
            character,
            0
        );
        sprite.setDepth(1);

        const etiqueta = this.add.text(datos.x, datos.y - 28, datos.nombre, {
            fontSize: '8px',
            fontFamily: '"Press Start 2P"',
            color: '#a8a7f3',
            backgroundColor: '#1e223b',
            padding: { x: 6, y: 5 }
        }).setOrigin(0.5);

        etiqueta.setDepth(4);

        this.jugadoresOtros[datos.id] = {
            sprite,
            etiqueta
        };

        this.actualizarJugadorOtro(datos);
    }

    //actualizamos el sprite del otro jugador
    actualizarJugadorOtro(datos){
        let jugador = this.jugadoresOtros[datos.id];

        if(!jugador){
            this.crearJugadorOtro(datos);
            return;
        }

        //Actualizar la posición de forma suave
        this.tweens.killTweensOf(jugador.sprite);

        this.tweens.add({
            targets: jugador.sprite,
            x: datos.x,
            y: datos.y,
            duration: 100,
            ease: 'Linear'
        });

        jugador.etiqueta.setPosition(datos.x, datos.y - 28);

        const character = datos.character || 'char-1';

        if (datos.moviendose) {
            jugador.sprite.anims.play(
                `${character}-caminar-${datos.direccio}`,
                true
            );
        } else {
            jugador.sprite.anims.stop();
            jugador.sprite.setFrame(this.frameQuiets[datos.direccio]);
        }
    }

    //eliminar el sprite cuando abandonan la sala
    eliminarJugadorOtro(id){
        const jugador = this.jugadoresOtros[id];

        if(!jugador) return;

        jugador.sprite.destroy();
        jugador.etiqueta.destroy();

        delete this.jugadoresOtros[id];
    }

    // Movimiento del jugador
    update() {
        if (!this.jugador) return;

        //comprovacio per veure si estem escribint en un camp de text per a que funcionen les tecles wasd
        const elementoActivo = document.activeElement;
        const escribiendo =
            elementoActivo.tagName === 'INPUT' ||
            elementoActivo.tagName === 'TEXTAREA' ||
            elementoActivo.isContentEditable; 

        //PARA L'Animacio si detecta que l'usuari esta escribint en un camp e text
        if (escribiendo) {
            this.jugador.setVelocity(0, 0);
            this.jugador.anims.stop();
            return;
        }

        //para que la etiqueta siga al jugador tb de forma suave
        Object.values(this.jugadoresOtros).forEach((jugador) => {
            jugador.etiqueta.setPosition(
                jugador.sprite.x,
                jugador.sprite.y - 28
            );
        });

        // si hay un popup abierto, George se queda quieto
        if (this.registry.get('bloqueado')) {
            this.jugador.setVelocity(0, 0);
            this.jugador.anims.stop();
            return;
        }

        let vx = 0;
        let vy = 0;

        if (this.cursors.left.isDown || this.teclesWASD.A.isDown) vx = -1;
        if (this.cursors.right.isDown || this.teclesWASD.D.isDown) vx = 1;
        if (this.cursors.up.isDown || this.teclesWASD.W.isDown) vy = -1;
        if (this.cursors.down.isDown || this.teclesWASD.S.isDown) vy = 1;

        // Normalizamos para que la diagonal no sea más rápida
        const vel = new Phaser.Math.Vector2(vx, vy).normalize().scale(160);

        this.jugador.setVelocity(vel.x, vel.y);

        // Animaciones según la dirección
        if (vx !== 0 || vy !== 0) {
            if (Math.abs(vx) > Math.abs(vy)) {
                this.direccio = vx < 0 ? 'esquerra' : 'dreta';
            } else {
                this.direccio = vy < 0 ? 'amunt' : 'avall';
            }

            this.jugador.anims.play(
                `${this.character}-caminar-${this.direccio}`,
                true
            );
        } else {
            this.jugador.anims.stop();
            this.jugador.setFrame(this.frameQuiets[this.direccio]);
        }

        // Actualizamos la posición de la etiqueta
        this.etiqueta.setPosition(
            this.jugador.x,
            this.jugador.y - 28
        );

        // Comprobamos si el jugador está dentro de alguna zona
        this.comprovarZones();
        comprobarMaquinas(this);        
    }

    // Comprobamos las zonas
    comprovarZones() {
        const peuY = this.jugador.y + 14;

        const trobada = this.zones.find((z) =>
            Phaser.Geom.Rectangle.Contains(
                z.rect,
                this.jugador.x,
                peuY
            )
        ) || null;

        if (trobada?.nom !== this.zonaActual?.nom) {
            this.zonaActual = trobada;

            this.game.events.emit(
                'canvi-zona',
                trobada ? { nom: trobada.nom } : null
            );
        }
    }

    // Leemos las propiedades de los objetos de Tiled
    obtenirPropietats(obj) {
        const resultat = {};

        (obj.properties || []).forEach((p) => {
            resultat[p.name] = p.value;
        });

        return resultat;
    }
}