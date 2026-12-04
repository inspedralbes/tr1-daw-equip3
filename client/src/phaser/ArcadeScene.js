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
        this.load.spritesheet('george', '/assets/sprites/george.png', {
            frameWidth: 48,
            frameHeight: 48
        });
    }

    create() {
        const map = this.make.tilemap({ key: 'mapa_arcade' });

        this.zones = [];
        this.zonaActual = null;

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
        capaLamps.setDepth(2); //para que las lamparas se vean por encima de george
        capaObj3.setDepth(2);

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

            this.jugador = this.physics.add.sprite(cx, cy, 'george', 0);
            this.jugador.setDepth(1);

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

        // Controles
        this.cursors = this.input.keyboard.createCursorKeys();
        this.teclesWASD = this.input.keyboard.addKeys('W,A,S,D');

        // Comunicamos los elementos detectados a Vue
        this.game.events.emit('mapa-carregat', elementsDetectats);
        crearMaquinas(this, capaObjectes);        
    }

    // Creamos las animaciones de George
    crearAnimacions() {
        const dirs = [
            { clau: 'caminar-avall', frames: [0, 4, 8, 12] },
            { clau: 'caminar-esquerra', frames: [1, 5, 9, 13] },
            { clau: 'caminar-amunt', frames: [2, 6, 10, 14] },
            { clau: 'caminar-dreta', frames: [3, 7, 11, 15] }
        ];

        dirs.forEach((d) => {
            this.anims.create({
                key: d.clau,
                frames: this.anims.generateFrameNumbers('george', {
                    frames: d.frames
                }),
                frameRate: 8,
                repeat: -1
            });
        });
    }

    // Movimiento del jugador
    update() {
        if (!this.jugador) return;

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

            this.jugador.anims.play(`caminar-${this.direccio}`, true);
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