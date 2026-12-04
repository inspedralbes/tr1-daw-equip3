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

        // un rectángulo más grande que la máquina
        const rect = new Phaser.Geom.Rectangle(
            obj.x - margen,
            obj.y - margen,
            (obj.width || 0) + margen * 2,
            (obj.height || 0) + margen * 2
        );

        escena.maquinas.push({ id: 'pantalla-' + obj.id, rect });
    });
}

// Se llama en cada fotograma: avisa solo cuando George entra o sale de una máquina
export function comprobarMaquinas(escena) {
    if (!escena.maquinas) return;

    const peuY = escena.jugador.y + 14; // los pies de George

    const cerca = escena.maquinas.find((m) =>
        Phaser.Geom.Rectangle.Contains(m.rect, escena.jugador.x, peuY)
    ) || null;

    if (cerca?.id !== escena.maquinaActual?.id) {
        escena.maquinaActual = cerca;
        escena.game.events.emit('canvi-maquina', cerca ? { id: cerca.id } : null);
    }
}