import Phaser from 'phaser';

// Busca en la capa de objetos de Tiled las máquinas y guarda su zona de cercanía
export function crearMaquinas(escena, capaObjetos) {
    escena.maquinas = [];
    escena.maquinaActual = null;

    const margen = 40; // píxeles de distancia a los que se "acerca" George

    capaObjetos?.objects.forEach((obj) => {
        // por ahora las máquinas son los objetos de tipo 'pantalla'
        const esPantalla = (obj.properties || []).some(
            (p) => p.name === 'tipus' && p.value === 'pantalla'
        );
        if (!esPantalla) return;

        // 'menu' abre el menú de minijuegos, si no es el nombre del juego
        const joc = (obj.properties || []).find((p) => p.name === 'joc')?.value || 'menu';

        // un rectángulo más grande que la máquina
        const rect = new Phaser.Geom.Rectangle(
            obj.x - margen,
            obj.y - margen,
            (obj.width || 0) + margen * 2,
            (obj.height || 0) + margen * 2
        );
        // Creamos el aviso de jugar encima de la maquina
        const aviso = escena.add.text(
            obj.x + (obj.width || 0) / 2, //calculamos el centro de la maquina
            obj.y - 10, //lo colocamos un poco por encima 
            'Pulsa E para jugar',
            {
                fontSize: '10px',
                fontFamily: '"Press Start 2P"',
                color: '#ffffff',
                backgroundColor: '#392078',
                padding: {
                    x: 8,
                    y: 6
                }
            }
        ).setOrigin(0.5, 1);

        aviso.setDepth(10);
        aviso.setVisible(false);//de primeras no se ve el aviso hasta que se acerca

        // Guardamos el aviso junto con la máquina
        escena.maquinas.push({
            id: 'maquina-' + obj.id,
            joc,
            rect,
            aviso
        });
    });
}

// Se llama en cada fotograma: avisa solo cuando George entra o sale de una máquina
export function comprobarMaquinas(escena) {
    if (!escena.maquinas) return;

    const peuY = escena.jugador.y + 14; // los pies de George

    // hay máquinas pegadas y sus zonas se solapan: nos quedamos con la más cercana
    let cerca = null;
    let distanciaCerca = Infinity;

    escena.maquinas.forEach((m) => {
        if (!Phaser.Geom.Rectangle.Contains(m.rect, escena.jugador.x, peuY)) return;

        const distancia = Phaser.Math.Distance.Between(escena.jugador.x, peuY, m.rect.centerX, m.rect.centerY);
        if (distancia < distanciaCerca) {
            distanciaCerca = distancia;
            cerca = m;
        }
    });

    if (cerca?.id !== escena.maquinaActual?.id) {
        // Ocultamos el aviso de la máquina anterior
        if (escena.maquinaActual) {
            escena.maquinaActual.aviso.setVisible(false);
        }

        escena.maquinaActual = cerca;

        // Mostramos el aviso de la nueva máquina
        if (cerca) {
            cerca.aviso.setVisible(true);
        }
        
        escena.game.events.emit('canvi-maquina', cerca ? { id: cerca.id, joc: cerca.joc } : null);
    }
}