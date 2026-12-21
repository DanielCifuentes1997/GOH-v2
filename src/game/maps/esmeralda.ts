import type {
  BiomeMapLayout,
  CaveEntranceLayout,
  FortressLayout,
  OuterZoneLayout,
  PortalLayout,
  Vec2,
} from '../types';
import { buildCamaraDelSoberano, buildFosaProfunda, buildGrutaDelEco } from './esmeraldaCaves';
import { buildSharedIslandLayout } from './sharedIslandLayout';
import type { WorldShape } from './worldShape';

// Isla Esmeralda (boceto v3 aprobado el 21-dic-2026, DocumentosJuego/bocetos/fase3_esmeralda.png).
// Coordenadas con el castillo en el origen: x al este, z al sur. En el boceto el castillo está en (120, 120).

export const ESMERALDA_SHAPE: WorldShape = {
  coast: { x: -120, z: -120, radius: 256, wobble: 0.06, seed: 0.5 },
  playableInset: 10,
  // Los anillos conservan el multiplicador de peligro que ya tenía cada campamento.
  rings: { safeEnd: 64, frontierEnd: 150, wildsEnd: 360 },
  villageRadius: 40,
  plateau: { x: -210, z: -270, rx: 125, rz: 77, height: 5.2, topScale: 0.76 },
  swamp: { x: -260, z: -30, rx: 80, rz: 70 },
  forest: { x: 55, z: -180, rx: 60, rz: 85 },
  battlefield: { x: -120, z: -140, rx: 85, rz: 60 },
  ambushLake: { x: -235, z: -135, outerRadius: 18, triggerRadius: 11.5, waterY: 0.96 },
  regions: [
    { id: 'mountains', name: 'Meseta del Colmillo', x: -210, z: -270, rx: 125, rz: 77 },
    { id: 'battlefield', name: 'Campo de Batalla', x: -120, z: -140, rx: 85, rz: 60 },
    { id: 'swamp', name: 'Pantano del Oeste', x: -260, z: -30, rx: 80, rz: 70 },
    { id: 'forest', name: 'Bosque Antiguo', x: 55, z: -180, rx: 60, rz: 85 },
  ],
  ruinSpots: [
    { x: -286, z: -72, yaw: 0.4, arch: true },
    { x: -332, z: -104, yaw: 1.2, arch: true },
    { x: -296, z: -118, yaw: 2.0, arch: false },
    { x: -262, z: -92, yaw: 0.9, arch: false },
    { x: -40, z: 70, yaw: 2.1, arch: true },
    { x: 60, z: -50, yaw: 1.4, arch: true },
    { x: -175, z: -255, yaw: 0.2, arch: true },
  ],
  logSpots: [
    { x: 36, z: -140, yaw: 0.4 },
    { x: 74, z: -196, yaw: 1.5 },
    { x: 28, z: -214, yaw: 2.2 },
    { x: 84, z: -158, yaw: 0.9 },
    { x: 58, z: -232, yaw: 2.6 },
    { x: 46, z: -176, yaw: 1.1 },
  ],
};

export const ESMERALDA_FORTRESS: FortressLayout = {
  name: 'Fortaleza del Colmillo',
  pos: { x: -230, z: -320 },
  width: 48,
  depth: 36,
};

// Puerta de la fortaleza que mira hacia el primer punto de la ruta.
function gateToward(first: Vec2): Vec2 {
  const f = ESMERALDA_FORTRESS.pos;
  const dx = first.x - f.x;
  const dz = first.z - f.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x: Math.round(f.x + (dx / len) * 27), z: Math.round(f.z + (dz / len) * 27) };
}

function route(id: string, index: number, path: Vec2[]): PortalLayout {
  const gate = gateToward(path[0]);
  return { id, index, pos: gate, waypoints: [gate, ...path, { x: 0, z: 0 }] };
}

const ROUTES: PortalLayout[] = [
  route('r_center', 0, [
    { x: -160, z: -220 },
    { x: -120, z: -140 },
    { x: -60, z: -60 },
    { x: -24, z: -22 },
  ]),
  route('r_west', 1, [
    { x: -320, z: -180 },
    { x: -290, z: -60 },
    { x: -180, z: 50 },
    { x: -40, z: 24 },
  ]),
  route('r_east', 2, [
    { x: -120, z: -335 },
    { x: 30, z: -270 },
    { x: 90, z: -120 },
    { x: 34, z: -24 },
  ]),
];

// Mueve un campamento entero (cofre, recursos y guardianes) a su nuevo centro.
function relocateZone(zone: OuterZoneLayout, center: Vec2, overrides: Partial<OuterZoneLayout> = {}): OuterZoneLayout {
  const dx = center.x - zone.center.x;
  const dz = center.z - zone.center.z;
  const move = (p: Vec2): Vec2 => ({ x: p.x + dx, z: p.z + dz });
  return {
    ...zone,
    center,
    chestPos: move(zone.chestPos),
    resourceNodes: zone.resourceNodes.map((n) => ({ ...n, pos: move(n.pos) })),
    guardians: zone.guardians.map((g) => ({ ...g, pos: move(g.pos) })),
    ...overrides,
  };
}

// Una cueva toma la fuerza de otra (según la noche en que se abre) con su propio nombre e ids.
function recastCave(
  source: CaveEntranceLayout,
  id: string,
  name: string,
  unlockNight: number,
  entrancePos: Vec2,
  bossName: string,
  chestLabels: string[],
): CaveEntranceLayout {
  return {
    ...source,
    id,
    name,
    unlockNight,
    entrancePos,
    chests: source.chests.map((c, i) => ({
      ...c,
      id: c.id.replace(source.id, id),
      label: chestLabels[i] ?? c.label,
    })),
    monsters: source.monsters.map((m) => (m.customName ? { ...m, customName: bossName } : m)),
  };
}

export function buildEsmeraldaLayout(): BiomeMapLayout {
  const base = buildSharedIslandLayout('emerald');
  const zone = (id: string) => {
    const z = base.outerZones.find((o) => o.id === id);
    if (!z) throw new Error(`Falta el campamento ${id}`);
    return z;
  };
  const cave = (id: string) => {
    const c = base.caves.find((o) => o.id === id);
    if (!c) throw new Error(`Falta la cueva ${id}`);
    return c;
  };

  // El orden de los 7 primeros se conserva: las misiones apuntan a chest_0, chest_5 y chest_6.
  const outerZones: OuterZoneLayout[] = [
    relocateZone(zone('zone_forest'), { x: -100, z: 80 }),
    relocateZone(zone('zone_quarry'), { x: 95, z: -95 }),
    relocateZone(zone('zone_ravine'), { x: 10, z: -290 }),
    relocateZone(zone('zone_ruins'), { x: -310, z: -90 }),
    relocateZone(zone('zone_shadow_woods'), { x: -300, z: -165 }),
    relocateZone(zone('zone_colossus'), { x: -95, z: -362 }),
    relocateZone(zone('zone_dark_citadel'), { x: -300, z: -240 }),
    relocateZone(zone('zone_quarry'), { x: -175, z: 60 }, { id: 'zone_ford', name: 'Vado del Sur' }),
    relocateZone(zone('zone_quarry'), { x: 30, z: -165 }, { id: 'zone_east_hills', name: 'Colinas del Este' }),
    relocateZone(zone('zone_ravine'), { x: -90, z: -280 }, { id: 'zone_plateau_pass', name: 'Paso de la Meseta' }),
  ];

  // Noche 1 la Fosa (cerca del castillo), noche 3 la Cámara (pantano), noche 4 la Gruta (bajo la fortaleza).
  const easy = cave('cave_north');
  const mid = cave('cave_east');
  const hard = cave('cave_abyss');
  const caves: CaveEntranceLayout[] = [
    buildGrutaDelEco(
      recastCave(hard, 'cave_north', 'Gruta del Eco', 4, { x: -215, z: -235 }, 'Señor del Eco', [
        'Cofre de la Galería del Eco',
        'Cofre tras la Cascada',
        'Tesoro del Corazón de la Gruta',
      ]),
    ),
    buildFosaProfunda(
      recastCave(easy, 'cave_east', 'Fosa Profunda', 1, { x: -140, z: -15 }, 'Guardián del Cenote', [
        'Cofre del Fondo del Cenote',
        'Cofre de las Estalactitas',
        'Tesoro del Lago Subterráneo',
      ]),
    ),
    buildCamaraDelSoberano(
      recastCave(mid, 'cave_abyss', 'Cámara del Soberano', 3, { x: -325, z: -10 }, 'Soberano Oscuro', [
        'Cofre del Osario',
        'Cofre del Salón de los Guardianes',
        'Corona del Soberano Oscuro',
      ]),
    ),
  ];

  const [smuggler, relic] = base.boatIslands;
  const boatIslands = [
    {
      ...smuggler,
      center: { x: 275, z: 24 },
      seaRoute: [
        { x: 40, z: 130 },
        { x: 160, z: 95 },
      ],
    },
    {
      ...relic,
      center: { x: -492, z: 95 },
      seaRoute: [
        { x: 0, z: 170 },
        { x: -270, z: 165 },
      ],
    },
  ];

  return {
    dockPos: { x: 16, z: 79 },
    outerZones,
    caves,
    boatIslands,
    portals: ROUTES,
    fortress: ESMERALDA_FORTRESS,
  };
}
