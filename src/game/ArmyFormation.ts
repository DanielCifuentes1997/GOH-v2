import type { EnemyType, Vec2 } from './types';
import { ENEMIES } from './config';

// Formación del ejército enemigo: se reúne en un punto de la ruta y avanza en bloque por filas.

export const ARMY = {
  maxCols: 7,
  colSpacing: 2.8,
  rowSpacing: 3.2,
  // Segundos sin que llegue nadie nuevo para salir aunque falte gente.
  gatherPatience: 25,
  // A esta distancia del castillo (por la ruta) se rompe la formación y cada uno ataca.
  breakDistance: 48,
  // Columna de marcha: carriles a los lados del camino mientras bajan de la fortaleza.
  laneOffset: 1.9,
  catchUpMult: 1.35,
  // Más lejos que esto de su puesto, alcanza al grupo por la ruta y ya no lo esperan.
  rejoinDistance: 14,
  // Tope de prisa de las rutas largas mientras bajan a su punto de reunión.
  maxHurry: 1.8,
};

// Lugar en la formación: metros a la derecha y hacia atrás del guía.
export interface FormationSlot {
  side: number;
  back: number;
}

// Adelante los escudos y el cuerpo a cuerpo; atrás los que disparan y los que curan.
const ROW_ORDER = ['vanguard', 'melee', 'boss', 'siege', 'assassin', 'skirmisher', 'ranged', 'support'];

export function buildFormation(units: Array<{ key: number; type: EnemyType }>): Map<number, FormationSlot> {
  const slots = new Map<number, FormationSlot>();
  const soldiers = units
    .filter((u) => !ENEMIES[u.type].isBoss)
    .sort((a, b) => ROW_ORDER.indexOf(ENEMIES[a.type].role) - ROW_ORDER.indexOf(ENEMIES[b.type].role) || a.key - b.key);
  const cols = Math.min(ARMY.maxCols, Math.max(3, Math.ceil(Math.sqrt(soldiers.length * 2))));

  // El jefe va solo, detrás de la primera fila.
  const bosses = units.filter((u) => ENEMIES[u.type].isBoss);
  let back = 0;
  const placeBosses = () => {
    for (const b of bosses) {
      slots.set(b.key, { side: 0, back: back + 1.5 });
      back += 6;
    }
  };
  if (soldiers.length === 0) placeBosses();
  for (let i = 0; i < soldiers.length; i += cols) {
    const row = soldiers.slice(i, i + cols);
    row.forEach((u, k) => slots.set(u.key, { side: (k - (row.length - 1) / 2) * ARMY.colSpacing, back }));
    back += ARMY.rowSpacing;
    if (i === 0) placeBosses();
  }
  return slots;
}

export function pathLength(path: Vec2[]): number {
  let len = 0;
  for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return len;
}

export interface PathPoint {
  x: number;
  z: number;
  // Dirección del tramo y número del siguiente punto de la ruta.
  dx: number;
  dz: number;
  next: number;
}

export function pointAlongPath(path: Vec2[], s: number): PathPoint {
  let left = Math.max(0, s);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    if (left <= len || i === path.length - 1) {
      const k = Math.min(1, left / len);
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len, next: i };
    }
    left -= len;
  }
  return { x: path[0].x, z: path[0].z, dx: 0, dz: 1, next: 0 };
}

// Metros recorridos de la ruta en el punto más cercano a (x, z).
export function progressAlongPath(path: Vec2[], x: number, z: number): number {
  let best = Infinity;
  let progress = 0;
  let walked = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const len = Math.hypot(abx, abz) || 1;
    const k = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (len * len)));
    const d = Math.hypot(x - a.x - abx * k, z - a.z - abz * k);
    if (d < best) {
      best = d;
      progress = walked + len * k;
    }
    walked += len;
  }
  return progress;
}

export function slotPosition(guide: PathPoint, slot: FormationSlot): Vec2 {
  return {
    x: guide.x - guide.dx * slot.back - guide.dz * slot.side,
    z: guide.z - guide.dz * slot.back + guide.dx * slot.side,
  };
}

export interface NightArmy {
  // Ruta completa y el punto donde se forma; `path` va de ahí al castillo.
  waypoints: Vec2[];
  musterIndex: number;
  path: Vec2[];
  state: 'gather' | 'march' | 'broken';
  // Paso común: el promedio de los suyos, para que nadie llegue antes.
  pace: number;
  // Multiplica el paso solo hasta el punto de reunión.
  hurry: number;
  progress: number;
  waiting: number;
  formedCount: number;
  // Ya formado; sale cuando `departIn` llega a cero.
  ready: boolean;
  departIn: number | null;
  slots: Map<number, FormationSlot>;
}

// Segundos que tarda desde el punto de reunión hasta romper filas.
export function marchSeconds(army: Pick<NightArmy, 'path' | 'pace'>): number {
  return Math.max(0, pathLength(army.path) - ARMY.breakDistance) / Math.max(0.1, army.pace);
}

// Las rutas largas aprietan el paso antes de formarse, para que la más corta no espere tanto.
export function hurryFactors(armies: Array<Pick<NightArmy, 'waypoints' | 'pace'>>): number[] {
  const times = armies.map((a) => pathLength(a.waypoints) / Math.max(0.1, a.pace));
  const shortest = Math.min(...times);
  return times.map((t) => Math.min(ARMY.maxHurry, t / Math.max(0.1, shortest)));
}

// Espera de cada ejército para que todos lleguen a la vez: el de la ruta más larga sale primero.
export function departureDelays(armies: Array<Pick<NightArmy, 'path' | 'pace'>>): number[] {
  const times = armies.map(marchSeconds);
  const longest = Math.max(0, ...times);
  return times.map((t) => longest - t);
}

export function createArmy(
  waypoints: Vec2[],
  musterIndex: number,
  units: Array<{ key: number; type: EnemyType }>,
  speedMult: number,
): NightArmy {
  const pace = units.reduce((sum, u) => sum + ENEMIES[u.type].speed, 0) / Math.max(1, units.length);
  return {
    waypoints,
    musterIndex,
    path: waypoints.slice(musterIndex),
    state: 'gather',
    pace: pace * speedMult,
    hurry: 1,
    progress: 0,
    waiting: 0,
    formedCount: 0,
    ready: false,
    departIn: null,
    slots: buildFormation(units),
  };
}
