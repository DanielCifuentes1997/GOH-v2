import type { CaveChamber, CaveEntranceLayout, CaveSystemLayout } from '../types';
import { add, BOSS_CHEST_OFFSET, placeMonsters, withSystem } from './caveRoster';
import { chamberPoint } from './caveSystem';

// Noche 1 · tres salas · cueva marina en el acantilado, con columnas de hielo.
export function buildCuevaDelAcantilado(cave: CaveEntranceLayout): CaveEntranceLayout {
  const mouth: CaveChamber = { name: 'Boca del acantilado', x: 0, z: 0, rx: 26, rz: 20, rot: -0.2, seed: 0.8 };
  const columns: CaveChamber = { name: 'Galería de las columnas', x: 48, z: -95, rx: 24, rz: 40, rot: -0.45, seed: 2.0 };
  const tide: CaveChamber = { name: 'Gruta de la marea', x: 10, z: -200, rx: 44, rz: 30, rot: 0.15, seed: 1.1, kind: 'boss' };
  const system: CaveSystemLayout = {
    theme: 'seacave',
    chambers: [mouth, columns, tide],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: 14, z: -32 }, { x: 34, z: -60 }, { x: 48, z: -95 }], width: 8 },
      { pts: [{ x: 48, z: -95 }, { x: 44, z: -140 }, { x: 26, z: -165 }, { x: 10, z: -200 }], width: 7 },
    ],
    spawn: chamberPoint(mouth, 0, 0.42),
    entranceExit: chamberPoint(mouth, 0, 0.6),
    exit: chamberPoint(tide, 0.35, -0.55),
    pillars: [
      chamberPoint(columns, -0.5, -0.45),
      chamberPoint(columns, 0.45, -0.2),
      chamberPoint(columns, -0.45, 0.15),
      chamberPoint(columns, 0.45, 0.45),
    ].map((p) => ({ ...p, r: 1.7 })),
    // Pozas que deja la marea.
    pools: [
      { ...chamberPoint(mouth, -0.45, -0.1), rx: 6, rz: 4, rot: 0.3 },
      { ...chamberPoint(tide, -0.45, -0.15), rx: 14, rz: 9, rot: 0.15 },
    ],
  };
  const groupA = chamberPoint(mouth, 0.35, -0.3);
  const groupB = chamberPoint(columns, 0, -0.05);
  const boss = chamberPoint(tide, 0.3, 0.1);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    [add(groupA, { x: 0, z: -8 }), add(groupB, { x: 2, z: -9 }), add(boss, BOSS_CHEST_OFFSET)],
    [chamberPoint(mouth, -0.5, 0.3), chamberPoint(columns, -0.3, -0.65), chamberPoint(tide, -0.5, 0.35)],
  );
}

// Noche 3 · cuatro salas (una lateral) · grieta profunda en el Glaciar del Este, con puentes de hielo.
export function buildGrietaAzul(cave: CaveEntranceLayout): CaveEntranceLayout {
  const rim: CaveChamber = { name: 'Borde de la grieta', x: 0, z: 0, rx: 22, rz: 30, rot: 0.3, seed: 1.5 };
  const frost: CaveChamber = { name: 'Cámara de escarcha', x: 80, z: -50, rx: 20, rz: 16, rot: -0.6, seed: 2.6, kind: 'side' };
  const bridges: CaveChamber = { name: 'Puentes de hielo', x: -20, z: -120, rx: 22, rz: 50, rot: -0.15, seed: 0.7 };
  const bottom: CaveChamber = { name: 'Fondo azul', x: 15, z: -235, rx: 46, rz: 32, rot: 0.2, seed: 3.0, kind: 'boss' };
  const system: CaveSystemLayout = {
    theme: 'crevasse',
    chambers: [rim, frost, bridges, bottom],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: 30, z: -18 }, { x: 56, z: -36 }, { x: 80, z: -50 }], width: 6 },
      { pts: [{ x: 0, z: 0 }, { x: -6, z: -36 }, { x: -18, z: -66 }, { x: -20, z: -120 }], width: 7 },
      { pts: [{ x: -20, z: -120 }, { x: -14, z: -175 }, { x: 4, z: -200 }, { x: 15, z: -235 }], width: 8 },
    ],
    spawn: chamberPoint(rim, 0, 0.42),
    entranceExit: chamberPoint(rim, 0, 0.6),
    exit: chamberPoint(bottom, 0.35, -0.55),
    pillars: [
      chamberPoint(bridges, -0.38, -0.55),
      chamberPoint(bridges, 0.38, -0.3),
      chamberPoint(bridges, -0.38, 0.3),
      chamberPoint(bridges, 0.3, 0.42),
    ].map((p) => ({ ...p, r: 1.8 })),
    pools: [{ ...chamberPoint(bottom, -0.4, 0.2), rx: 11, rz: 7, rot: 0.2 }],
  };
  const groupA = chamberPoint(frost, 0.1, 0);
  const groupB = chamberPoint(bridges, 0, 0);
  const boss = chamberPoint(bottom, 0.3, 0.15);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    [add(groupA, { x: -6, z: -4 }), add(groupB, { x: 0, z: -9 }), add(boss, BOSS_CHEST_OFFSET)],
    [chamberPoint(rim, 0.45, 0.1), chamberPoint(frost, -0.4, 0.3), chamberPoint(bottom, -0.5, -0.25)],
  );
}

// Noche 4 · cuatro salas (una lateral) · túneles azules dentro del Glaciar del Oeste.
export function buildCuevaDelGlaciar(cave: CaveEntranceLayout): CaveEntranceLayout {
  const entry: CaveChamber = { name: 'Entrada del glaciar', x: 0, z: 0, rx: 28, rz: 22, rot: -0.15, seed: 2.2 };
  const tunnel: CaveChamber = { name: 'Túnel azul', x: -55, z: -90, rx: 24, rz: 44, rot: 0.5, seed: 0.4 };
  const crystals: CaveChamber = { name: 'Cueva de los cristales', x: -140, z: -110, rx: 22, rz: 17, rot: 0.3, seed: 1.9, kind: 'side' };
  const heart: CaveChamber = { name: 'Corazón del hielo', x: -20, z: -215, rx: 48, rz: 34, rot: -0.25, seed: 2.8, kind: 'boss' };
  const system: CaveSystemLayout = {
    theme: 'glacier',
    chambers: [entry, tunnel, crystals, heart],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: -14, z: -34 }, { x: -36, z: -60 }, { x: -55, z: -90 }], width: 8 },
      { pts: [{ x: -55, z: -90 }, { x: -85, z: -100 }, { x: -115, z: -106 }, { x: -140, z: -110 }], width: 6 },
      { pts: [{ x: -55, z: -90 }, { x: -50, z: -140 }, { x: -34, z: -175 }, { x: -20, z: -215 }], width: 9 },
    ],
    spawn: chamberPoint(entry, 0, 0.42),
    entranceExit: chamberPoint(entry, 0, 0.6),
    exit: chamberPoint(heart, 0.35, -0.55),
    pillars: [
      chamberPoint(tunnel, -0.5, -0.45),
      chamberPoint(tunnel, 0.5, -0.15),
      chamberPoint(tunnel, -0.45, 0.4),
      chamberPoint(heart, -0.55, 0.3),
      chamberPoint(heart, 0.6, -0.1),
    ].map((p) => ({ ...p, r: 1.8 })),
    pools: [{ ...chamberPoint(heart, -0.25, -0.35), rx: 10, rz: 7, rot: -0.25 }],
  };
  const groupA = chamberPoint(tunnel, 0, 0.05);
  const groupB = chamberPoint(crystals, 0.1, 0);
  const boss = chamberPoint(heart, 0.15, 0.15);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    [add(groupA, { x: 0, z: -9 }), add(groupB, { x: -6, z: -4 }), add(boss, BOSS_CHEST_OFFSET)],
    [
      chamberPoint(entry, 0.5, 0.1),
      chamberPoint(crystals, -0.4, 0.35),
      chamberPoint(tunnel, 0.4, 0.55),
      chamberPoint(heart, 0.5, 0.35),
    ],
  );
}

// Noche 5 · cinco salas (una lateral) · mina de hierro de la Legión, con rieles y forjas.
export function buildMinaDeLaLegion(cave: CaveEntranceLayout): CaveEntranceLayout {
  const adit: CaveChamber = { name: 'Bocamina', x: 0, z: 0, rx: 28, rz: 22, rot: 0.1, seed: 2.2 };
  const rails: CaveChamber = { name: 'Galería de rieles', x: 70, z: -80, rx: 40, rz: 22, rot: -0.6, seed: 1.3 };
  const forges: CaveChamber = { name: 'Forjas', x: -40, z: -150, rx: 36, rz: 28, rot: 0.3, seed: 2.4 };
  const depot: CaveChamber = { name: 'Depósito de hierro', x: 110, z: -170, rx: 22, rz: 18, rot: 0, seed: 3.1, kind: 'side' };
  const pit: CaveChamber = { name: 'Pozo del capataz', x: 20, z: -270, rx: 48, rz: 34, rot: -0.2, seed: 0.9, kind: 'boss' };
  const system: CaveSystemLayout = {
    theme: 'mine',
    chambers: [adit, rails, forges, depot, pit],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: 24, z: -26 }, { x: 46, z: -52 }, { x: 70, z: -80 }], width: 7 },
      { pts: [{ x: 70, z: -80 }, { x: 36, z: -104 }, { x: 0, z: -126 }, { x: -40, z: -150 }], width: 8 },
      { pts: [{ x: 70, z: -80 }, { x: 90, z: -110 }, { x: 104, z: -140 }, { x: 110, z: -170 }], width: 6 },
      { pts: [{ x: -40, z: -150 }, { x: -30, z: -195 }, { x: 0, z: -235 }, { x: 20, z: -270 }], width: 9 },
    ],
    spawn: chamberPoint(adit, 0, 0.42),
    entranceExit: chamberPoint(adit, 0, 0.6),
    exit: chamberPoint(pit, 0.35, -0.55),
    // Puntales de madera que sostienen el techo.
    pillars: [
      chamberPoint(rails, -0.55, -0.3),
      chamberPoint(rails, -0.2, 0.45),
      chamberPoint(rails, 0.25, -0.45),
      chamberPoint(rails, 0.6, 0.3),
      chamberPoint(forges, -0.5, -0.4),
      chamberPoint(forges, 0.5, 0.45),
    ].map((p) => ({ ...p, r: 1.4 })),
    pools: [],
  };
  const groupA = chamberPoint(rails, 0, 0);
  const groupB = chamberPoint(forges, 0, 0);
  const boss = chamberPoint(pit, 0.15, 0.15);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    // El cofre del depósito no tiene guardia: premio por explorar.
    [add(groupB, { x: 0, z: -9 }), chamberPoint(depot, 0.25, 0.1), add(boss, BOSS_CHEST_OFFSET)],
    [
      chamberPoint(adit, 0.5, 0.1),
      chamberPoint(depot, -0.35, 0.35),
      chamberPoint(forges, 0.35, -0.5),
      chamberPoint(pit, 0.5, 0.35),
    ],
  );
}
