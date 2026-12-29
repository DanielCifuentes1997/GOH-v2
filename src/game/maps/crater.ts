import type { BiomeMapLayout, BoatIslandLayout, CaveEntranceLayout, FortressLayout, OuterZoneLayout, PortalLayout, Vec2 } from '../types';
import { buildCamaraDeMagma, buildGrietaDeAzufre, buildTuboDeLavaEste, buildTuboDeLavaOeste } from './craterCaves';
import { fortressRoute, recastCave, relocateZone } from './shapedLayout';
import { buildSharedIslandLayout } from './sharedIslandLayout';
import { lavaDistance, lavaRiverLevelAt, shapeTerrainHeight, type ShapeBridge, type Volcano, type WorldShape } from './worldShape';

// Cráter (boceto aprobado, DocumentosJuego/bocetos/fase3_crater.png).
// Coordenadas con el castillo en el origen: x al este, z al sur. En el boceto el castillo está en (0, 215).

const VOLCANO: Volcano = {
  x: 0,
  z: -410,
  baseRadius: 135,
  rimRadius: 60,
  floorRadius: 50,
  height: 26,
  floorDrop: 2.5,
  lavaLake: { x: 0, z: -446, radius: 11 },
};

// Los dos ríos de lava salen del lago de la caldera por el norte y bajan al mar.
const LAVA_RIVERS = [
  {
    pts: [
      { x: -8, z: -450 },
      { x: -30, z: -470 },
      { x: -60, z: -490 },
      { x: -95, z: -520 },
      { x: -120, z: -590 },
    ],
    width: 18,
  },
  {
    pts: [
      { x: 8, z: -450 },
      { x: 30, z: -470 },
      { x: 60, z: -490 },
      { x: 95, z: -520 },
      { x: 120, z: -590 },
    ],
    width: 18,
  },
];

// Camino en espiral: una vuelta completa desde el pie sur del volcán hasta la cresta, donde entra a la caldera por el sur.
const SPIRAL_FOOT_RADIUS = 125;
const SPIRAL_TOP_RADIUS = 60;
const SPIRAL_STEPS = 48;

function spiralPoint(t: number): Vec2 {
  const r = SPIRAL_FOOT_RADIUS - (SPIRAL_FOOT_RADIUS - SPIRAL_TOP_RADIUS) * (t / (Math.PI * 2));
  return { x: VOLCANO.x + Math.sin(t) * r, z: VOLCANO.z + Math.cos(t) * r };
}

// Puntos de la espiral, de la entrada de la caldera hacia el pie (el sentido en que baja el ejército).
const SPIRAL_DOWN: Vec2[] = Array.from({ length: SPIRAL_STEPS + 1 }, (_, i) => {
  const p = spiralPoint(Math.PI * 2 * (1 - i / SPIRAL_STEPS));
  return { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 };
});

// Puente de piedra donde la espiral cruza un río de lava: de orilla a orilla, con 5 m de tierra a cada lado.
function spiralLavaBridges(): ShapeBridge[] {
  const probe = { lavaRivers: LAVA_RIVERS } as WorldShape;
  const fine = 600;
  const bridges: ShapeBridge[] = [];
  let start: number | null = null;
  for (let i = 0; i <= fine; i++) {
    const t = (Math.PI * 2 * i) / fine;
    const p = spiralPoint(t);
    const inLava = lavaDistance(probe, p.x, p.z) < 5;
    if (inLava && start === null) start = t;
    if (!inLava && start !== null) {
      const a = spiralPoint(start - (Math.PI * 2) / fine);
      const b = spiralPoint(t);
      const round = (v: Vec2): Vec2 => ({ x: Math.round(v.x * 10) / 10, z: Math.round(v.z * 10) / 10 });
      bridges.push({ a: round(a), b: round(b), width: 7, deckY: 0 });
      start = null;
    }
  }
  return bridges;
}

const SPIRAL_BRIDGES = spiralLavaBridges();

export const CRATER_SHAPE: WorldShape = {
  coast: { x: 0, z: -215, radius: 333, wobble: 0.06, seed: 4.0 },
  playableInset: 10,
  // Frontera hasta 160 m, tierras salvajes hasta 420 m y, más allá, los jefes junto al volcán.
  rings: { safeEnd: 64, frontierEnd: 160, wildsEnd: 420 },
  villageRadius: 40,
  volcano: VOLCANO,
  forest: { x: 200, z: -165, rx: 75, rz: 85 },
  battlefield: { x: 0, z: -205, rx: 95, rz: 55 },
  // En los Campos de Ceniza hay una charca de lodo hirviente: ahí sale la emboscada.
  ambushLake: { x: -215, z: -130, outerRadius: 18, triggerRadius: 11.5, waterY: 0.96 },
  regions: [
    {
      id: 'mountains',
      name: 'Volcán del Culto',
      x: VOLCANO.x,
      z: VOLCANO.z,
      rx: VOLCANO.baseRadius,
      rz: VOLCANO.baseRadius,
      description: 'Volcán activo; un camino en espiral sube hasta la caldera, donde espera la Fortaleza del Culto.',
    },
    {
      id: 'battlefield',
      name: 'Campo de Ceniza',
      x: 0,
      z: -205,
      rx: 95,
      rz: 55,
      description: 'Llanura de ceniza entre el volcán y el castillo: aquí se libran las grandes batallas.',
    },
    {
      id: 'ash',
      name: 'Campos de Ceniza',
      x: -200,
      z: -155,
      rx: 80,
      rz: 85,
      description: 'Tierra gris cubierta por la ceniza del volcán; en el centro hierve una charca de lodo.',
    },
    {
      id: 'forest',
      name: 'Bosque Calcinado',
      x: 200,
      z: -165,
      rx: 75,
      rz: 85,
      description: 'Árboles negros que quemó la lava; todavía echan humo.',
    },
  ],
  openLand: { name: 'Costa de Obsidiana', description: 'Tierra oscura y caliente entre el castillo, la ceniza y el volcán.' },
  ashFields: [{ x: -200, z: -155, rx: 80, rz: 85 }],
  lavaRivers: LAVA_RIVERS,
  bridges: SPIRAL_BRIDGES,
  fastMarch: { x: VOLCANO.x, z: VOLCANO.z, radius: VOLCANO.baseRadius },
  ruinSpots: [
    { x: -130, z: -10, yaw: 0.6, arch: true },
    { x: 60, z: 45, yaw: 1.1, arch: false },
    { x: -95, z: -150, yaw: 2.2, arch: true },
    { x: 100, z: -160, yaw: 0.3, arch: false },
    { x: -40, z: -300, yaw: 1.4, arch: true },
  ],
  logSpots: [
    { x: 165, z: -120, yaw: 0.4 },
    { x: 215, z: -150, yaw: 1.5 },
    { x: 240, z: -200, yaw: 2.2 },
    { x: 180, z: -215, yaw: 0.9 },
    { x: 150, z: -175, yaw: 2.6 },
  ],
};

// La tabla de cada puente queda 0,6 m sobre la orilla más alta y sobre la lava que pasa por debajo.
for (const br of SPIRAL_BRIDGES) {
  let top = Math.max(shapeTerrainHeight(CRATER_SHAPE, br.a.x, br.a.z), shapeTerrainHeight(CRATER_SHAPE, br.b.x, br.b.z));
  const len = Math.hypot(br.b.x - br.a.x, br.b.z - br.a.z);
  const ux = (br.b.x - br.a.x) / len;
  const uz = (br.b.z - br.a.z) / len;
  for (let along = 0; along <= len; along += 2) {
    for (const side of [-br.width / 2, 0, br.width / 2]) {
      top = Math.max(top, lavaRiverLevelAt(CRATER_SHAPE, br.a.x + ux * along - uz * side, br.a.z + uz * along + ux * side) ?? -Infinity);
    }
  }
  br.deckY = top + 0.6;
}

export const CRATER_FORTRESS: FortressLayout = {
  name: 'Fortaleza del Culto',
  pos: { x: 0, z: -400 },
  width: 48,
  depth: 36,
};

// Saliente desde donde se planea a las islas: en la ladera norte, entre los dos ríos de lava,
// lejos de las murallas. Solo se llega cruzando uno de los puentes del camino en espiral.
export const CRATER_GLIDE_LAUNCH: Vec2 = { x: 0, z: -478 };
// Portal del Culto en cada isla: lleva de vuelta junto al castillo.
export const CRATER_RETURN_POINT: Vec2 = { x: 0, z: 46 };

const route = fortressRoute(CRATER_FORTRESS);

// Todos bajan por el camino en espiral completo y cruzan los ríos por sus puentes. Al pie del volcán
// cada ejército se forma en el campo de batalla y ataca por su lado.
const ROUTES: PortalLayout[] = [
  route('r_center', 0, [...SPIRAL_DOWN, { x: 0, z: -225 }, { x: 0, z: -100 }, { x: -4, z: -24 }], { x: 0, z: -225 }),
  route(
    'r_west',
    1,
    [...SPIRAL_DOWN, { x: -55, z: -225 }, { x: -150, z: -150 }, { x: -95, z: -60 }, { x: -30, z: -14 }],
    { x: -55, z: -225 },
  ),
  route(
    'r_east',
    2,
    [...SPIRAL_DOWN, { x: 55, z: -225 }, { x: 150, z: -150 }, { x: 95, z: -60 }, { x: 26, z: -14 }],
    { x: 55, z: -225 },
  ),
];

// Una isla copia a otra con sus propios ids y nombres; la rotación lleva su muelle hacia el volcán.
function recastIsland(
  src: BoatIslandLayout,
  key: string,
  overrides: Pick<BoatIslandLayout, 'id' | 'name' | 'unlockNight' | 'difficultyLabel' | 'description' | 'center'>,
  turn: (p: Vec2) => Vec2,
  chestLabels: string[],
  caveNames: Array<{ name: string; boss: string; labels: string[] }>,
): BoatIslandLayout {
  const srcKey = src.id.replace('island_', '');
  return {
    ...src,
    ...overrides,
    dockPos: turn(src.dockPos),
    chests: src.chests.map((c, i) => ({
      ...c,
      id: c.id.replace(`isl_${srcKey.slice(0, 3)}_`, `isl_${key}_`),
      localPos: turn(c.localPos),
      label: chestLabels[i] ?? c.label,
    })),
    resourceNodes: src.resourceNodes.map((n) => ({ ...n, localPos: turn(n.localPos) })),
    guardians: src.guardians.map((g) => ({ ...g, localPos: turn(g.localPos) })),
    caves: src.caves.map((cv, i) => {
      const n = i + 1;
      const id = `cave_${key}_${n}`;
      const names = caveNames[i];
      return {
        ...cv,
        id,
        name: names?.name ?? cv.name,
        parentLocation: overrides.id,
        entrancePos: turn(cv.entrancePos),
        chests: cv.chests.map((c, k) => ({
          ...c,
          id: c.id.replace(/^cave_[a-z]+\d_/, `cave_${key}${n}_`),
          label: names?.labels[k] ?? c.label,
        })),
        monsters: cv.monsters.map((m) => (m.customName && names ? { ...m, customName: names.boss } : m)),
      };
    }),
  };
}

export function buildCraterLayout(): BiomeMapLayout {
  const base = buildSharedIslandLayout('crater');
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
    relocateZone(zone('zone_forest'), { x: -100, z: 20 }, { name: 'Aldea Quemada' }),
    relocateZone(zone('zone_quarry'), { x: 105, z: 35 }, { name: 'Pozo de Azufre' }),
    relocateZone(zone('zone_ravine'), { x: -160, z: -60 }, { name: 'Campamento de Cenizas' }),
    relocateZone(zone('zone_ruins'), { x: 175, z: -65 }, { name: 'Cantera de Basalto' }),
    relocateZone(zone('zone_shadow_woods'), { x: -275, z: -205 }, { name: 'Hogueras del Culto' }),
    relocateZone(zone('zone_colossus'), { x: 195, z: -455 }, { name: 'Fortín del Culto' }),
    relocateZone(zone('zone_dark_citadel'), { x: -180, z: -455 }, { name: 'Altar de la Ceniza' }),
    relocateZone(zone('zone_quarry'), { x: 270, z: -250 }, { id: 'zone_flame_temple', name: 'Templo de la Llama' }),
    relocateZone(zone('zone_ravine'), { x: 205, z: -335 }, { id: 'zone_foundry', name: 'Fundición' }),
    relocateZone(zone('zone_shadow_woods'), { x: -235, z: -320 }, { id: 'zone_black_sanctuary', name: 'Santuario Negro' }),
    relocateZone(zone('zone_ravine'), { x: -125, z: -255 }, { id: 'zone_volcano_slopes', name: 'Laderas del Volcán' }),
    relocateZone(zone('zone_ruins'), { x: 120, z: -255 }, { id: 'zone_cult_post', name: 'Puesto del Culto' }),
    // Guardias de la entrada de la caldera: en la ladera sur, entre las dos vueltas del camino.
    relocateZone(zone('zone_shadow_woods'), { x: 0, z: -318 }, { id: 'zone_caldera_guard', name: 'Guardia de la Caldera' }),
  ];

  const easy = cave('cave_north');
  const mid = cave('cave_east');
  const hard = cave('cave_abyss');
  const caves: CaveEntranceLayout[] = [
    buildGrietaDeAzufre(
      recastCave(easy, 'cave_north', 'Grieta de Azufre', 1, { x: -160, z: 20 }, 'Señor del Azufre', [
        'Cofre de los Vapores',
        'Cofre de los Cristales de Azufre',
        'Tesoro de la Caldera de Vapor',
      ]),
    ),
    buildTuboDeLavaOeste(
      recastCave(mid, 'cave_east', 'Tubo de Lava del Oeste', 3, { x: -150, z: -400 }, 'Gólem de Basalto', [
        'Cofre de la Burbuja de Basalto',
        'Cofre del Tubo Largo',
        'Tesoro de la Cámara del Tubo',
      ]),
    ),
    buildTuboDeLavaEste(
      recastCave(hard, 'cave_abyss', 'Tubo de Lava del Este', 4, { x: 150, z: -385 }, 'Serpiente de Fuego', [
        'Cofre del Tubo del Río',
        'Cofre de la Obsidiana',
        'Tesoro del Río de Fuego',
      ]),
    ),
    buildCamaraDeMagma(
      recastCave(hard, 'cave_magma', 'Cámara de Magma', 5, { x: 45, z: -338 }, 'Corazón del Volcán', [
        'Cofre de las Brasas',
        'Cofre de la Bolsa de Azufre',
        'Tesoro del Corazón del Volcán',
      ]),
    ),
  ];

  const [smuggler, relic] = base.boatIslands;
  // Un cuarto de vuelta: el muelle de la Reliquia, que mira al este, queda mirando al sur (hacia el volcán).
  const quarterTurn = (p: Vec2): Vec2 => ({ x: -p.z, z: p.x });
  const boatIslands: BoatIslandLayout[] = [
    { ...smuggler, center: { x: 490, z: -355 } },
    { ...relic, center: { x: -502, z: -335 } },
    recastIsland(
      relic,
      'ash',
      {
        id: 'island_ash',
        name: 'Isla de la Ceniza Negra',
        unlockNight: 5,
        difficultyLabel: 'Gran Isla · Riesgo Extremo (Ejército 10+)',
        description: 'Isla de roca negra al norte del volcán, en medio del mar de lava. El Culto guarda ahí sus reliquias y dos cavernas.',
        center: { x: 0, z: -731 },
      },
      quarterTurn,
      ['Cofre del Peregrino', 'Cámara de las Cenizas', 'Altar del Culto', 'Pabellón de Obsidiana', 'Cofre del Sumo Sacerdote'],
      [
        { name: 'Cripta del Culto', boss: 'Guardián de la Cripta', labels: ['Urna de Ceniza', 'Trono del Culto'] },
        {
          name: 'Abismo de la Ceniza',
          boss: 'Sumo Sacerdote del Culto',
          labels: ['Cámara del Fuego Negro', 'Altar de la Brasa', 'Tesoro del Sumo Sacerdote'],
        },
      ],
    ),
  ];

  return {
    // Sin barco: el saliente del planeador hace de muelle (el barco no navega en el mar de lava).
    dockPos: CRATER_GLIDE_LAUNCH,
    dockYaw: Math.PI,
    outerZones,
    caves,
    boatIslands,
    portals: ROUTES,
    fortress: CRATER_FORTRESS,
    glide: { launch: CRATER_GLIDE_LAUNCH, returnPoint: CRATER_RETURN_POINT },
  };
}
