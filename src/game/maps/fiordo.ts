import type { BiomeMapLayout, CaveEntranceLayout, FortressLayout, OuterZoneLayout, PortalLayout } from '../types';
import { buildCuevaDelAcantilado, buildCuevaDelGlaciar, buildGrietaAzul, buildMinaDeLaLegion } from './fiordoCaves';
import { fortressRoute, recastCave, relocateZone } from './shapedLayout';
import { buildSharedIslandLayout } from './sharedIslandLayout';
import type { WorldShape } from './worldShape';

// Fiordo Helado (boceto v3 aprobado el 21-dic-2026, DocumentosJuego/bocetos/fase3_fiordo.png).
// Coordenadas con el castillo en el origen: x al este, z al sur. En el boceto el castillo está en (40, 185).

export const FIORDO_SHAPE: WorldShape = {
  coast: { x: -40, z: -185, radius: 295, wobble: 0.06, seed: 2.1 },
  playableInset: 10,
  // Frontera hasta 160 m, tierras salvajes hasta 400 m y, más allá, los jefes junto a la fortaleza.
  rings: { safeEnd: 64, frontierEnd: 160, wildsEnd: 400 },
  villageRadius: 40,
  plateau: { x: -40, z: -420, rx: 150, rz: 70, height: 6.2, topScale: 0.7 },
  forest: { x: 165, z: -115, rx: 65, rz: 70 },
  battlefield: { x: -40, z: -205, rx: 95, rz: 60 },
  // En el centro del Lago Congelado el hielo está roto: ahí sale la emboscada.
  ambushLake: { x: -210, z: -125, outerRadius: 18, triggerRadius: 11.5, waterY: 0.96 },
  regions: [
    {
      id: 'mountains',
      name: 'Montes Nevados',
      x: -40,
      z: -420,
      rx: 150,
      rz: 70,
      description: 'Cordillera de donde bajan los glaciares; en su paso espera la Fortaleza de la Legión.',
    },
    {
      id: 'glacier',
      name: 'Glaciar del Oeste',
      x: -160,
      z: -370,
      rx: 55,
      rz: 38,
      description: 'Lengua de hielo que bajó de los montes y talló el fiordo del noroeste.',
    },
    {
      id: 'glacier',
      name: 'Glaciar del Este',
      x: 85,
      z: -370,
      rx: 55,
      rz: 38,
      description: 'Lengua de hielo que bajó de los montes y talló el fiordo del noreste.',
    },
    {
      id: 'battlefield',
      name: 'Llanura Helada',
      x: -40,
      z: -205,
      rx: 95,
      rz: 60,
      description: 'Llanura abierta entre los glaciares y el castillo: aquí se libran las grandes batallas.',
    },
    {
      id: 'glacier',
      name: 'Lago Congelado',
      x: -210,
      z: -125,
      rx: 55,
      rz: 45,
      description: 'Lago de agua dulce congelado: se camina encima. En el centro el hielo está roto.',
    },
    {
      id: 'forest',
      name: 'Bosque de Pinos',
      x: 165,
      z: -115,
      rx: 65,
      rz: 70,
      description: 'Tierra baja y protegida del viento, cubierta de pinos.',
    },
  ],
  openLand: { name: 'Tundra del Reino', description: 'Tierra fría y abierta entre el castillo, los glaciares y los montes.' },
  iceFields: [
    { x: -160, z: -370, rx: 55, rz: 38, rise: 1.2, flat: false },
    { x: 85, z: -370, rx: 55, rz: 38, rise: 1.2, flat: false },
    { x: -210, z: -125, rx: 55, rz: 45, rise: 0, flat: true },
  ],
  // Los dos fiordos que tallaron los glaciares y el Fiordo del Puerto, junto al castillo.
  channels: [
    {
      pts: [
        { x: -380, z: -395 },
        { x: -290, z: -345 },
        { x: -215, z: -335 },
        { x: -190, z: -345 },
      ],
      width: 30,
    },
    {
      pts: [
        { x: 300, z: -385 },
        { x: 210, z: -335 },
        { x: 140, z: -335 },
        { x: 115, z: -345 },
      ],
      width: 30,
    },
    {
      pts: [
        { x: -140, z: 155 },
        { x: -130, z: 75 },
        { x: -115, z: 20 },
      ],
      width: 30,
    },
  ],
  bridges: [
    { a: { x: -255, z: -372 }, b: { x: -255, z: -308 }, width: 7, deckY: 2.2 },
    { a: { x: 175, z: -367 }, b: { x: 175, z: -303 }, width: 7, deckY: 2.2 },
  ],
  ruinSpots: [
    { x: -150, z: -20, yaw: 0.6, arch: true },
    { x: -180, z: -50, yaw: 1.7, arch: false },
    { x: -95, z: -270, yaw: 0.3, arch: true },
    { x: 40, z: -285, yaw: 2.4, arch: false },
    { x: 60, z: 40, yaw: 1.1, arch: true },
  ],
  // Marcha rápida al salir de la Fortaleza de la Legión.
  fastMarch: { x: -70, z: -430, radius: 170 },
  logSpots: [
    { x: 110, z: -60, yaw: 0.4 },
    { x: 140, z: -95, yaw: 1.5 },
    { x: 180, z: -140, yaw: 2.2 },
    { x: 150, z: -70, yaw: 0.9 },
    { x: 200, z: -120, yaw: 2.6 },
  ],
};

export const FIORDO_FORTRESS: FortressLayout = {
  name: 'Fortaleza de la Legión',
  pos: { x: -70, z: -430 },
  width: 48,
  depth: 36,
};

const route = fortressRoute(FIORDO_FORTRESS);

// La Legión baja por el paso del centro o cruza los fiordos por los puentes del oeste y del este.
// Las rutas rodean los campamentos y el hueco del lago congelado.
const ROUTES: PortalLayout[] = [
  route('r_center', 0, [
    { x: -40, z: -325 },
    { x: -40, z: -205 },
    { x: -10, z: -85 },
    { x: -4, z: -24 },
  ], { x: -40, z: -205 }),
  route('r_west', 1, [
    { x: -150, z: -400 },
    { x: -255, z: -372 },
    { x: -255, z: -308 },
    { x: -235, z: -230 },
    { x: -175, z: -170 },
    { x: -130, z: -70 },
    { x: -30, z: -14 },
  ], { x: -235, z: -230 }),
  route('r_east', 2, [
    { x: 40, z: -385 },
    { x: 100, z: -375 },
    { x: 175, z: -367 },
    { x: 175, z: -303 },
    { x: 170, z: -185 },
    { x: 170, z: -70 },
    { x: 80, z: -30 },
    { x: 26, z: -14 },
  ], { x: 170, z: -185 }),
];

export function buildFiordoLayout(): BiomeMapLayout {
  const base = buildSharedIslandLayout('fjord');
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
  // Los dos jefes quedan más allá de los 400 m (en el boceto caían al mar): la Ciudadela entre el Glaciar del Oeste
  // y la costa; la Legión al este de la fortaleza, porque al norte del fiordo del este solo cabe la ruta al puente.
  const outerZones: OuterZoneLayout[] = [
    relocateZone(zone('zone_forest'), { x: 60, z: 45 }, { name: 'Puerto Viejo' }),
    relocateZone(zone('zone_quarry'), { x: 125, z: -80 }, { name: 'Aserradero' }),
    relocateZone(zone('zone_ravine'), { x: -165, z: -35 }, { name: 'Puesto de Vigía' }),
    relocateZone(zone('zone_ruins'), { x: -110, z: -295 }, { name: 'Paso Nevado' }),
    relocateZone(zone('zone_shadow_woods'), { x: -240, z: -185 }, { name: 'Campamento del Lago' }),
    relocateZone(zone('zone_colossus'), { x: 35, z: -417 }, { name: 'Legión del Glaciar' }),
    relocateZone(zone('zone_dark_citadel'), { x: -205, z: -415 }, { name: 'Ciudadela de Hierro' }),
    relocateZone(zone('zone_quarry'), { x: 210, z: -100 }, { id: 'zone_pine_barracks', name: 'Cuartel del Pinar' }),
    relocateZone(zone('zone_ravine'), { x: 70, z: -300 }, { id: 'zone_mining_camp', name: 'Campamento Minero' }),
    relocateZone(zone('zone_shadow_woods'), { x: -290, z: -260 }, { id: 'zone_west_bridge', name: 'Fuerte del Puente Oeste' }),
    relocateZone(zone('zone_shadow_woods'), { x: 215, z: -245 }, { id: 'zone_east_bridge', name: 'Fuerte del Puente Este' }),
  ];

  // Cada cueva conserva su fuerza y la noche de su misión; la mina (noche 5) es nueva y toma la fuerza de la más dura.
  const easy = cave('cave_north');
  const mid = cave('cave_east');
  const hard = cave('cave_abyss');
  const caves: CaveEntranceLayout[] = [
    buildCuevaDelAcantilado(
      recastCave(easy, 'cave_north', 'Cueva del Acantilado', 1, { x: 130, z: 10 }, 'Señor de la Marea', [
        'Cofre de la Boca del Acantilado',
        'Cofre de las Columnas de Hielo',
        'Tesoro de la Gruta de la Marea',
      ]),
    ),
    buildGrietaAzul(
      recastCave(mid, 'cave_east', 'Grieta Azul', 3, { x: 105, z: -375 }, 'Guardián de la Grieta', [
        'Cofre de la Cámara de Escarcha',
        'Cofre de los Puentes de Hielo',
        'Tesoro del Fondo Azul',
      ]),
    ),
    buildCuevaDelGlaciar(
      recastCave(hard, 'cave_abyss', 'Cueva del Glaciar', 4, { x: -150, z: -355 }, 'Corazón de Hielo', [
        'Cofre del Túnel Azul',
        'Cofre de los Cristales',
        'Tesoro del Corazón del Hielo',
      ]),
    ),
    buildMinaDeLaLegion(
      recastCave(hard, 'cave_mine', 'Mina de la Legión', 5, { x: 10, z: -370 }, 'Capataz de la Legión', [
        'Cofre de las Forjas',
        'Cofre del Depósito de Hierro',
        'Tesoro del Capataz',
      ]),
    ),
  ];

  const [smuggler, relic] = base.boatIslands;
  const boatIslands = [
    {
      ...smuggler,
      center: { x: -239, z: 255 },
      seaRoute: [
        { x: -125, z: 50 },
        { x: -136, z: 120 },
        { x: -150, z: 175 },
      ],
    },
    {
      ...relic,
      center: { x: 165, z: 260 },
      seaRoute: [
        { x: -125, z: 50 },
        { x: -136, z: 120 },
        { x: -110, z: 200 },
        { x: 20, z: 230 },
      ],
    },
  ];

  return {
    // El puerto está al fondo del Fiordo del Puerto; el rompehielos sale hacia el sur por el fiordo.
    dockPos: { x: -113, z: 2.5 },
    dockYaw: 0,
    outerZones,
    caves,
    boatIslands,
    portals: ROUTES,
    fortress: FIORDO_FORTRESS,
  };
}
