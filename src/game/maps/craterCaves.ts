import type { CaveChamber, CaveEntranceLayout, CaveSystemLayout } from '../types';
import { add, BOSS_CHEST_OFFSET, placeMonsters, withSystem } from './caveRoster';
import { chamberPoint } from './caveSystem';

// Noche 1 · tres salas · grieta de vapores en la costa, con cristales y aguas de azufre.
export function buildGrietaDeAzufre(cave: CaveEntranceLayout): CaveEntranceLayout {
  const vents: CaveChamber = { name: 'Boca de los vapores', x: 0, z: 0, rx: 27, rz: 20, rot: 0.25, seed: 1.4 };
  const crystals: CaveChamber = { name: 'Galería de cristales', x: -50, z: -92, rx: 24, rz: 41, rot: 0.42, seed: 2.7 };
  const steam: CaveChamber = { name: 'Caldera de vapor', x: -8, z: -200, rx: 45, rz: 30, rot: -0.12, seed: 0.6, kind: 'boss' };
  const system: CaveSystemLayout = {
    theme: 'sulfur',
    chambers: [vents, crystals, steam],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: -14, z: -32 }, { x: -34, z: -60 }, { x: -50, z: -92 }], width: 8 },
      { pts: [{ x: -50, z: -92 }, { x: -46, z: -138 }, { x: -26, z: -165 }, { x: -8, z: -200 }], width: 7 },
    ],
    spawn: chamberPoint(vents, 0, 0.42),
    entranceExit: chamberPoint(vents, 0, 0.6),
    exit: chamberPoint(steam, -0.35, -0.55),
    pillars: [
      chamberPoint(crystals, 0.5, -0.45),
      chamberPoint(crystals, -0.45, -0.2),
      chamberPoint(crystals, 0.45, 0.15),
      chamberPoint(crystals, -0.45, 0.45),
    ].map((p) => ({ ...p, r: 1.7 })),
    // Charcas de agua de azufre.
    pools: [
      { ...chamberPoint(vents, 0.45, -0.1), rx: 6, rz: 4, rot: -0.3 },
      { ...chamberPoint(steam, 0.45, -0.15), rx: 13, rz: 9, rot: -0.15 },
    ],
  };
  const groupA = chamberPoint(vents, -0.35, -0.3);
  const groupB = chamberPoint(crystals, 0, -0.05);
  const boss = chamberPoint(steam, -0.3, 0.1);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    [add(groupA, { x: 0, z: -8 }), add(groupB, { x: -2, z: -9 }), add(boss, BOSS_CHEST_OFFSET)],
    [chamberPoint(vents, 0.5, 0.3), chamberPoint(crystals, 0.3, -0.65), chamberPoint(steam, 0.5, 0.35)],
  );
}

// Noche 3 · cuatro salas (una lateral) · tubo que dejó la lava al enfriarse en la ladera oeste.
export function buildTuboDeLavaOeste(cave: CaveEntranceLayout): CaveEntranceLayout {
  const mouth: CaveChamber = { name: 'Boca del tubo', x: 0, z: 0, rx: 23, rz: 30, rot: -0.3, seed: 2.1 };
  const bubble: CaveChamber = { name: 'Burbuja de basalto', x: -82, z: -48, rx: 21, rz: 16, rot: 0.6, seed: 0.9, kind: 'side' };
  const tube: CaveChamber = { name: 'Tubo largo', x: 20, z: -120, rx: 22, rz: 50, rot: 0.15, seed: 1.8 };
  const chamber: CaveChamber = { name: 'Cámara del tubo', x: -12, z: -236, rx: 46, rz: 32, rot: -0.2, seed: 2.5, kind: 'boss' };
  const system: CaveSystemLayout = {
    theme: 'lavatube',
    chambers: [mouth, bubble, tube, chamber],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: -30, z: -18 }, { x: -56, z: -36 }, { x: -82, z: -48 }], width: 6 },
      { pts: [{ x: 0, z: 0 }, { x: 6, z: -36 }, { x: 18, z: -66 }, { x: 20, z: -120 }], width: 7 },
      { pts: [{ x: 20, z: -120 }, { x: 14, z: -175 }, { x: -4, z: -200 }, { x: -12, z: -236 }], width: 8 },
    ],
    spawn: chamberPoint(mouth, 0, 0.42),
    entranceExit: chamberPoint(mouth, 0, 0.6),
    exit: chamberPoint(chamber, -0.35, -0.55),
    pillars: [
      chamberPoint(tube, 0.38, -0.55),
      chamberPoint(tube, -0.38, -0.3),
      chamberPoint(tube, 0.38, 0.3),
      chamberPoint(tube, -0.3, 0.42),
    ].map((p) => ({ ...p, r: 1.8 })),
    // Lava que quedó encharcada al fondo.
    pools: [{ ...chamberPoint(chamber, 0.4, 0.2), rx: 10, rz: 6, rot: -0.2 }],
  };
  const groupA = chamberPoint(bubble, -0.1, 0);
  const groupB = chamberPoint(tube, 0, 0);
  const boss = chamberPoint(chamber, -0.3, 0.15);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    [add(groupA, { x: 6, z: -4 }), add(groupB, { x: 0, z: -9 }), add(boss, BOSS_CHEST_OFFSET)],
    [chamberPoint(mouth, -0.45, 0.1), chamberPoint(bubble, 0.4, 0.3), chamberPoint(chamber, 0.5, -0.25)],
  );
}

// Noche 4 · cuatro salas (una lateral) · tubo de la ladera este, con un río de lava todavía activo.
export function buildTuboDeLavaEste(cave: CaveEntranceLayout): CaveEntranceLayout {
  const mouth: CaveChamber = { name: 'Boca ardiente', x: 0, z: 0, rx: 28, rz: 22, rot: 0.15, seed: 3.2 };
  const tube: CaveChamber = { name: 'Tubo del río', x: 55, z: -90, rx: 24, rz: 44, rot: -0.5, seed: 1.1 };
  const obsidian: CaveChamber = { name: 'Galería de obsidiana', x: 140, z: -110, rx: 22, rz: 17, rot: -0.3, seed: 2.4, kind: 'side' };
  const fire: CaveChamber = { name: 'Río de fuego', x: 20, z: -215, rx: 48, rz: 34, rot: 0.25, seed: 0.7, kind: 'boss' };
  const system: CaveSystemLayout = {
    theme: 'lavatube',
    chambers: [mouth, tube, obsidian, fire],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: 14, z: -34 }, { x: 36, z: -60 }, { x: 55, z: -90 }], width: 8 },
      { pts: [{ x: 55, z: -90 }, { x: 85, z: -100 }, { x: 115, z: -106 }, { x: 140, z: -110 }], width: 6 },
      { pts: [{ x: 55, z: -90 }, { x: 50, z: -140 }, { x: 34, z: -175 }, { x: 20, z: -215 }], width: 9 },
    ],
    spawn: chamberPoint(mouth, 0, 0.42),
    entranceExit: chamberPoint(mouth, 0, 0.6),
    exit: chamberPoint(fire, -0.35, -0.55),
    pillars: [
      chamberPoint(tube, 0.5, -0.45),
      chamberPoint(tube, -0.5, -0.15),
      chamberPoint(tube, 0.45, 0.4),
      chamberPoint(fire, 0.55, 0.3),
      chamberPoint(fire, -0.6, -0.1),
    ].map((p) => ({ ...p, r: 1.8 })),
    pools: [{ ...chamberPoint(fire, 0.25, -0.35), rx: 10, rz: 7, rot: 0.25 }],
    // El río de lava cruza la sala del jefe de lado a lado.
    river: {
      pts: [chamberPoint(fire, -0.85, 0.55), chamberPoint(fire, -0.2, 0.62), chamberPoint(fire, 0.5, 0.6), chamberPoint(fire, 0.85, 0.5)],
      width: 4,
    },
  };
  const groupA = chamberPoint(tube, 0, 0.05);
  const groupB = chamberPoint(obsidian, -0.1, 0);
  const boss = chamberPoint(fire, -0.15, 0.1);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    [add(groupA, { x: 0, z: -9 }), add(groupB, { x: 6, z: -4 }), add(boss, BOSS_CHEST_OFFSET)],
    [
      chamberPoint(mouth, -0.5, 0.1),
      chamberPoint(obsidian, 0.4, 0.35),
      chamberPoint(tube, -0.4, 0.55),
      chamberPoint(fire, -0.5, -0.3),
    ],
  );
}

// Noche 5 · cinco salas (una lateral) · el corazón del volcán, bajo la fortaleza, con pozas de magma.
export function buildCamaraDeMagma(cave: CaveEntranceLayout): CaveEntranceLayout {
  const throat: CaveChamber = { name: 'Garganta del volcán', x: 0, z: 0, rx: 28, rz: 22, rot: -0.1, seed: 1.2 };
  const vents: CaveChamber = { name: 'Galería de las fumarolas', x: -70, z: -80, rx: 40, rz: 22, rot: 0.6, seed: 2.9 };
  const embers: CaveChamber = { name: 'Cámara de las brasas', x: 40, z: -150, rx: 36, rz: 28, rot: -0.3, seed: 0.4 };
  const pocket: CaveChamber = { name: 'Bolsa de azufre', x: -110, z: -170, rx: 22, rz: 18, rot: 0.2, seed: 1.7, kind: 'side' };
  const heart: CaveChamber = { name: 'Corazón del volcán', x: -20, z: -270, rx: 48, rz: 34, rot: 0.2, seed: 3.4, kind: 'boss' };
  const system: CaveSystemLayout = {
    theme: 'magma',
    chambers: [throat, vents, embers, pocket, heart],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: -24, z: -26 }, { x: -46, z: -52 }, { x: -70, z: -80 }], width: 7 },
      { pts: [{ x: -70, z: -80 }, { x: -36, z: -104 }, { x: 0, z: -126 }, { x: 40, z: -150 }], width: 8 },
      { pts: [{ x: -70, z: -80 }, { x: -90, z: -110 }, { x: -104, z: -140 }, { x: -110, z: -170 }], width: 6 },
      { pts: [{ x: 40, z: -150 }, { x: 30, z: -195 }, { x: 0, z: -235 }, { x: -20, z: -270 }], width: 9 },
    ],
    spawn: chamberPoint(throat, 0, 0.42),
    entranceExit: chamberPoint(throat, 0, 0.6),
    exit: chamberPoint(heart, -0.35, -0.55),
    pillars: [
      chamberPoint(vents, 0.55, -0.3),
      chamberPoint(vents, 0.2, 0.45),
      chamberPoint(vents, -0.25, -0.45),
      chamberPoint(vents, -0.6, 0.3),
      chamberPoint(embers, 0.5, -0.4),
      chamberPoint(embers, -0.5, 0.45),
    ].map((p) => ({ ...p, r: 1.6 })),
    // Pozas de magma alrededor del corazón.
    pools: [
      { ...chamberPoint(heart, 0.45, 0.25), rx: 9, rz: 6, rot: 0.2 },
      { ...chamberPoint(heart, -0.5, -0.2), rx: 8, rz: 5, rot: -0.4 },
      { ...chamberPoint(embers, 0.1, 0.5), rx: 6, rz: 4, rot: 0 },
    ],
  };
  const groupA = chamberPoint(vents, 0, 0);
  const groupB = chamberPoint(embers, 0, 0);
  const boss = chamberPoint(heart, -0.15, 0.15);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    // El cofre de la bolsa de azufre no tiene guardia: premio por explorar.
    [add(groupB, { x: 0, z: -9 }), chamberPoint(pocket, -0.25, 0.1), add(boss, BOSS_CHEST_OFFSET)],
    [
      chamberPoint(throat, -0.5, 0.1),
      chamberPoint(pocket, 0.35, 0.35),
      chamberPoint(embers, -0.35, -0.5),
      chamberPoint(heart, -0.5, 0.35),
    ],
  );
}
