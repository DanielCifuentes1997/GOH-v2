import type { CaveChamber, CaveEntranceLayout, CaveSystemLayout, GuardianSpawnDef, Vec2 } from '../types';
import { chamberPoint } from './caveSystem';

const GROUP_OFFSETS: Vec2[] = [
  { x: -3, z: 2 },
  { x: 3, z: 2 },
  { x: 0, z: -3 },
];
const BOSS_GROUP_OFFSETS: Vec2[] = [
  { x: 0, z: 0 },
  { x: -5, z: 3 },
  { x: 5, z: 3 },
  { x: 0, z: 6 },
];
// El cofre del jefe queda delante de su grupo, dentro del radio de guardia (16 m).
const BOSS_CHEST_OFFSET: Vec2 = { x: 0, z: -9 };
const GROUP_LEASH = 22;
const BOSS_LEASH = 26;

const add = (p: Vec2, o: Vec2): Vec2 => ({ x: p.x + o.x, z: p.z + o.z });

// Reparte los guardianes de siempre (grupo A, grupo B y el grupo del jefe) en sus salas.
// Mismos tipos y fuerza: el oro de la cueva no cambia.
function placeMonsters(source: GuardianSpawnDef[], groupA: Vec2, groupB: Vec2, boss: Vec2): GuardianSpawnDef[] {
  return source.map((m, i) => {
    if (i < 3) return { ...m, localPos: add(groupA, GROUP_OFFSETS[i]), leashRadius: GROUP_LEASH };
    if (i < 6) return { ...m, localPos: add(groupB, GROUP_OFFSETS[i - 3]), leashRadius: GROUP_LEASH };
    return { ...m, localPos: add(boss, BOSS_GROUP_OFFSETS[(i - 6) % BOSS_GROUP_OFFSETS.length]), leashRadius: BOSS_LEASH };
  });
}

function withSystem(
  cave: CaveEntranceLayout,
  system: CaveSystemLayout,
  monsters: GuardianSpawnDef[],
  chestPos: Vec2[],
  nodePos: Vec2[],
): CaveEntranceLayout {
  return {
    ...cave,
    system,
    monsters,
    chests: cave.chests.map((c, i) => ({ ...c, localPos: chestPos[i] ?? c.localPos })),
    resourceNodes: cave.resourceNodes.map((n, i) => ({ ...n, localPos: nodePos[i] ?? n.localPos })),
  };
}

// Noche 1 · tres salas · cenote: pozo con luz, túnel inundado, galería de estalactitas y lago del jefe.
export function buildFosaProfunda(cave: CaveEntranceLayout): CaveEntranceLayout {
  const cenote: CaveChamber = { name: 'Fondo del cenote', x: 0, z: 0, rx: 30, rz: 24, rot: 0.25, seed: 0.3 };
  const gallery: CaveChamber = { name: 'Galería de estalactitas', x: -62, z: -105, rx: 22, rz: 42, rot: 0.55, seed: 1.7 };
  const lake: CaveChamber = { name: 'Lago subterráneo', x: 8, z: -215, rx: 46, rz: 32, rot: -0.2, seed: 2.4, kind: 'boss' };
  const lakePos = chamberPoint(lake, -0.35, -0.2);
  const system: CaveSystemLayout = {
    theme: 'cenote',
    chambers: [cenote, gallery, lake],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: -14, z: -30 }, { x: -32, z: -58 }, { x: -62, z: -105 }], width: 8 },
      { pts: [{ x: -62, z: -105 }, { x: -48, z: -140 }, { x: -22, z: -168 }, { x: 8, z: -215 }], width: 7 },
    ],
    spawn: chamberPoint(cenote, 0, 0.42),
    entranceExit: chamberPoint(cenote, 0, 0.6),
    exit: chamberPoint(lake, 0.2, -0.6),
    pillars: [
      chamberPoint(gallery, -0.45, -0.5),
      chamberPoint(gallery, 0.45, -0.25),
      chamberPoint(gallery, -0.45, 0.05),
      chamberPoint(gallery, 0.45, 0.35),
      chamberPoint(gallery, -0.4, 0.55),
    ].map((p) => ({ ...p, r: 1.6 })),
    pools: [
      { ...chamberPoint(cenote, -0.3, -0.05), rx: 7, rz: 5, rot: 0.4 },
      { ...lakePos, rx: 15, rz: 10, rot: -0.2 },
    ],
    // Túnel inundado hasta la galería: agua a la rodilla, se camina.
    river: { pts: [{ x: -6, z: -14 }, { x: -14, z: -30 }, { x: -32, z: -58 }, { x: -50, z: -86 }], width: 5.5 },
  };
  const groupA = chamberPoint(cenote, 0.35, -0.3);
  const groupB = chamberPoint(gallery, 0, -0.1);
  const boss = chamberPoint(lake, 0.3, 0.05);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    [add(groupA, { x: 0, z: -8 }), add(groupB, { x: -2, z: -9 }), add(boss, BOSS_CHEST_OFFSET)],
    [chamberPoint(cenote, -0.5, 0.25), chamberPoint(gallery, 0.3, -0.6), chamberPoint(lake, -0.5, 0.35)],
  );
}

// Noche 3 · cuatro salas (una lateral) · cripta entre raíces: osario, salón de estatuas y tumba del rey.
export function buildCamaraDelSoberano(cave: CaveEntranceLayout): CaveEntranceLayout {
  const roots: CaveChamber = { name: 'Raíces del árbol', x: 0, z: 0, rx: 28, rz: 24, rot: 0.2, seed: 0.9 };
  const ossuary: CaveChamber = { name: 'Osario', x: -88, z: -60, rx: 22, rz: 16, rot: 0.7, seed: 2.1, kind: 'side' };
  const hall: CaveChamber = { name: 'Salón de los Guardianes', x: 12, z: -110, rx: 26, rz: 48, rot: 0.08, seed: 1.4 };
  const throne: CaveChamber = { name: 'Cámara del Soberano', x: 0, z: -230, rx: 48, rz: 34, rot: -0.15, seed: 0.2, kind: 'boss' };
  const statues: Array<{ x: number; z: number; r: number }> = [];
  for (const u of [-0.5, 0.5]) {
    for (const v of [-0.55, -0.2, 0.15, 0.5]) statues.push({ ...chamberPoint(hall, u, v), r: 1.8 });
  }
  const system: CaveSystemLayout = {
    theme: 'crypt',
    chambers: [roots, ossuary, hall, throne],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: -30, z: -20 }, { x: -60, z: -44 }, { x: -88, z: -60 }], width: 6 },
      { pts: [{ x: 0, z: 0 }, { x: 6, z: -36 }, { x: 2, z: -64 }, { x: 12, z: -110 }], width: 7 },
      { pts: [{ x: 12, z: -110 }, { x: 6, z: -165 }, { x: -4, z: -190 }, { x: 0, z: -230 }], width: 9 },
    ],
    spawn: chamberPoint(roots, 0, 0.42),
    entranceExit: chamberPoint(roots, 0, 0.6),
    exit: chamberPoint(throne, 0.35, -0.55),
    // La tumba del rey antiguo es el obstáculo grande del centro.
    pillars: [...statues, { ...chamberPoint(throne, -0.05, -0.05), r: 3.4 }],
    pools: [],
  };
  const groupA = chamberPoint(ossuary, 0.1, 0);
  const groupB = chamberPoint(hall, 0, 0);
  const boss = chamberPoint(throne, 0.3, 0.2);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    [add(groupA, { x: -6, z: -4 }), add(groupB, { x: 0, z: -9 }), add(boss, BOSS_CHEST_OFFSET)],
    [chamberPoint(roots, 0.45, 0.1), chamberPoint(ossuary, -0.4, 0.3), chamberPoint(throne, -0.5, 0.25)],
  );
}

// Noche 4 · cinco salas (una lateral) · caliza con río: boca, río, galería del eco, cascada y corazón.
export function buildGrutaDelEco(cave: CaveEntranceLayout): CaveEntranceLayout {
  const mouth: CaveChamber = { name: 'Boca de la gruta', x: 0, z: 0, rx: 22, rz: 30, rot: -0.3, seed: 0.6 };
  const river: CaveChamber = { name: 'Río subterráneo', x: -30, z: -105, rx: 36, rz: 30, rot: 0.4, seed: 1.2 };
  const echo: CaveChamber = { name: 'Galería del Eco', x: 75, z: -170, rx: 42, rz: 32, rot: -0.5, seed: 2.7 };
  const falls: CaveChamber = { name: 'Sala de la Cascada', x: -95, z: -200, rx: 22, rz: 18, rot: 0.2, seed: 3.3, kind: 'side' };
  const heart: CaveChamber = { name: 'Corazón de la gruta', x: 30, z: -300, rx: 48, rz: 36, rot: 0.25, seed: 0.4, kind: 'boss' };
  const system: CaveSystemLayout = {
    theme: 'limestone',
    chambers: [mouth, river, echo, falls, heart],
    tunnels: [
      { pts: [{ x: 0, z: 0 }, { x: -6, z: -40 }, { x: -20, z: -66 }, { x: -30, z: -105 }], width: 8 },
      { pts: [{ x: -30, z: -105 }, { x: 5, z: -125 }, { x: 40, z: -140 }, { x: 75, z: -170 }], width: 8 },
      { pts: [{ x: -30, z: -105 }, { x: -55, z: -135 }, { x: -78, z: -165 }, { x: -95, z: -200 }], width: 6 },
      { pts: [{ x: 75, z: -170 }, { x: 66, z: -212 }, { x: 50, z: -250 }, { x: 30, z: -300 }], width: 9 },
    ],
    spawn: chamberPoint(mouth, 0, 0.42),
    entranceExit: chamberPoint(mouth, 0, 0.6),
    exit: chamberPoint(heart, 0.35, -0.55),
    pillars: [
      chamberPoint(echo, -0.5, -0.3),
      chamberPoint(echo, -0.2, 0.45),
      chamberPoint(echo, 0.35, -0.45),
      chamberPoint(echo, 0.55, 0.2),
      chamberPoint(echo, 0.1, -0.05),
    ].map((p) => ({ ...p, r: 1.7 })),
    pools: [
      { ...chamberPoint(heart, -0.4, -0.3), rx: 12, rz: 8, rot: 0.25 },
      { ...chamberPoint(falls, -0.2, -0.2), rx: 6, rz: 5, rot: 0.2 },
    ],
    // El río nace en la cascada y sale por la boca: se puede vadear.
    river: {
      pts: [
        chamberPoint(falls, -0.2, -0.2),
        { x: -78, z: -165 },
        { x: -55, z: -135 },
        { x: -30, z: -105 },
        { x: -20, z: -66 },
        { x: -6, z: -40 },
        { x: 2, z: 0 },
        chamberPoint(mouth, 0.15, 0.6),
      ],
      width: 4,
    },
  };
  // El primer grupo embosca en el río; el segundo cuida el cofre de la galería; el de la cascada no tiene guardia.
  const groupA = chamberPoint(river, 0.3, 0.1);
  const groupB = chamberPoint(echo, -0.1, 0.15);
  const boss = chamberPoint(heart, 0.15, 0.1);
  return withSystem(
    cave,
    system,
    placeMonsters(cave.monsters, groupA, groupB, boss),
    [add(groupB, { x: 0, z: -9 }), chamberPoint(falls, 0.3, 0.1), add(boss, BOSS_CHEST_OFFSET)],
    [
      chamberPoint(river, -0.5, 0.3),
      chamberPoint(echo, 0.5, -0.1),
      chamberPoint(falls, 0.3, 0.45),
      chamberPoint(heart, 0.5, 0.3),
    ],
  );
}
