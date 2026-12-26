import { BIOMES } from './config';
import { groundHeightAt } from './rules';
import type { BiomeId, BuildingType, ObstacleCircle, Vec2 } from './types';

export const WALL_SEGMENT_LENGTH = 4;
// Precio de un tramo según el nivel de la muralla (1, 2, 3): lo mismo cuesta construirlo que repararlo.
export const WALL_SEGMENT_PRICE = [4, 10, 15] as const;
// Precio de la puerta según el nivel: la primera vez se construye a nivel 1.
export const WALL_GATE_PRICE = [30, 75, 110] as const;
export const WALL_SEGMENT_COST = WALL_SEGMENT_PRICE[0];
export const WALL_GATE_COST = WALL_GATE_PRICE[0];
export const WALL_HALF_THICKNESS = 0.9;
// Tramos máximos según el nivel del castillo (1, 2, 3).
export const WALL_SEGMENT_CAP = [35, 55, 80] as const;
// Costo fijo para subir toda la muralla al nivel 2 y al nivel 3; cada nivel pide el castillo al mismo nivel.
export const WALL_LEVEL_UPGRADE_COST = { 2: 90, 3: 160 } as const;
// Vida de cada tramo por nivel. Ajustada por Daniel jugando (14-dic-2026): con 2.000/4.000/6.000 el juego quedaba mucho más fácil que sin muralla.
export const WALL_SEGMENT_HP = [1000, 2000, 3000] as const;
export const WALL_GATE_HP_MULT = 2;
// Torreones: precio de cada uno, tope según el nivel de la muralla y alcance extra por estar en alto.
export const WALL_TURRET_COST = 40;
export const WALL_TURRET_CAP = [4, 6, 8] as const;
export const WALL_TURRET_RANGE_BONUS = 1.15;
// Cuántas defensas "vale" la muralla para la reacción de la facción enemiga, según su nivel.
export const WALL_ADAPTATION_WEIGHT = [3, 4, 5] as const;

// Lo que la facción enemiga ve de la muralla: la muralla cuenta como varias defensas según su nivel y cada
// torreón colocado y armado cuenta como la torre que lleva.
export function wallDefenseCounts(
  hasWall: boolean,
  level: number,
  armedTurretWeapons: BuildingType[],
): Partial<Record<BuildingType, number>> {
  if (!hasWall) return {};
  const counts: Partial<Record<BuildingType, number>> = {
    wall: WALL_ADAPTATION_WEIGHT[Math.max(0, Math.min(2, level - 1))],
  };
  for (const weapon of armedTurretWeapons) counts[weapon] = (counts[weapon] ?? 0) + 1;
  return counts;
}

const CASTLE_CLEAR_RADIUS = 8.4;
const FOUNDATION_CLEAR_RADIUS = 2.55;
const MIN_GROUND_HEIGHT = 0.55;
const WALL_VIEW_MARGIN = 7;
const WALL_VIEW_MIN_RADIUS = 24;

// Círculo que la cámara debe mostrar al trazar la muralla: el castillo, la muralla actual y los edificios
// que caben dentro de una muralla con los tramos permitidos. Los más lejanos no se pueden encerrar.
export function wallViewCircle(
  castleLevel: number,
  buildings: Vec2[],
  segments: WallSegmentGeometry[],
): { x: number; z: number; radius: number } {
  const cap = WALL_SEGMENT_CAP[Math.max(0, Math.min(2, castleLevel - 1))];
  const reach = (cap * WALL_SEGMENT_LENGTH - Math.PI * 2 * CASTLE_CLEAR_RADIUS) / 2;
  const points: Vec2[] = [
    { x: 0, z: 0 },
    ...buildings.filter((b) => Math.hypot(b.x, b.z) <= reach),
    ...segments.flatMap((s) => [s.a, s.b]),
  ];
  const xs = points.map((p) => p.x);
  const zs = points.map((p) => p.z);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const z = (Math.min(...zs) + Math.max(...zs)) / 2;
  const far = Math.max(...points.map((p) => Math.hypot(p.x - x, p.z - z)));
  return { x, z, radius: Math.max(WALL_VIEW_MIN_RADIUS, far + WALL_VIEW_MARGIN) };
}

export interface WallSegmentGeometry {
  a: Vec2;
  b: Vec2;
  isGate: boolean;
}

export type WallSegmentIssue = 'castle' | 'outside' | 'water' | 'obstacle' | 'foundation' | 'crossing';

export interface WallLayoutCheck {
  segments: WallSegmentGeometry[];
  issues: Array<WallSegmentIssue | null>;
  closed: boolean;
  enclosesCastle: boolean;
  withinCap: boolean;
  cap: number;
  valid: boolean;
  reason: string | null;
}

export interface WallSiteContext {
  biomeId: BiomeId;
  castleLevel: number;
  obstacles: ObstacleCircle[];
  foundations: Vec2[];
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function distancePointToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const lenSq = abx * abx + abz * abz;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / lenSq));
  return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
}

function cross(o: Vec2, a: Vec2, b: Vec2): number {
  return (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
}

// Cruce estricto entre dos segmentos (tocarse en un extremo no cuenta).
export function segmentsCross(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean {
  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

// Cruce que también cuenta tocar un extremo: sirve para que una línea que pasa justo por la unión de dos tramos quede bloqueada.
function segmentsTouch(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean {
  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);
  return d1 * d2 <= 0 && d3 * d4 <= 0 && !(d1 === 0 && d2 === 0 && d3 === 0 && d4 === 0);
}

export function isPointInsideWall(p: Vec2, segments: WallSegmentGeometry[]): boolean {
  let inside = false;
  for (const s of segments) {
    const { a, b } = s;
    if (a.z > p.z !== b.z > p.z) {
      const xAt = a.x + ((p.z - a.z) / (b.z - a.z)) * (b.x - a.x);
      if (p.x < xAt) inside = !inside;
    }
  }
  return inside;
}

// Convierte el trazo dibujado desde la puerta en tramos de 4 m. Se cierra si, después de alejarse más de dos
// tramos, el final vuelve a menos de un tramo de la puerta. El primer tramo, el que sale de la puerta, es la puerta.
export function buildWallSegments(gate: Vec2, path: Vec2[]): { segments: WallSegmentGeometry[]; closed: boolean } {
  const points = [gate, ...path];
  const last = points[points.length - 1];
  const wentAway = path.some((p) => dist(p, gate) > WALL_SEGMENT_LENGTH * 2);
  const closed = wentAway && dist(last, gate) <= WALL_SEGMENT_LENGTH;
  if (closed) points[points.length - 1] = gate;

  const vertices: Vec2[] = [{ ...gate }];
  let carried = 0;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1];
    const to = points[i];
    const len = dist(from, to);
    if (len === 0) continue;
    let along = WALL_SEGMENT_LENGTH - carried;
    while (along <= len) {
      const t = along / len;
      vertices.push({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t });
      along += WALL_SEGMENT_LENGTH;
    }
    carried = len - (along - WALL_SEGMENT_LENGTH);
  }

  const end = closed ? gate : last;
  const tail = vertices[vertices.length - 1];
  if (dist(tail, end) > 0.5) vertices.push({ ...end });
  else vertices[vertices.length - 1] = { ...end };

  const segments: WallSegmentGeometry[] = [];
  for (let i = 1; i < vertices.length; i++) {
    segments.push({ a: vertices[i - 1], b: vertices[i], isGate: i === 1 });
  }
  return { segments, closed };
}

function segmentIssue(seg: WallSegmentGeometry, ctx: WallSiteContext): WallSegmentIssue | null {
  const origin = { x: 0, z: 0 };
  if (distancePointToSegment(origin, seg.a, seg.b) < CASTLE_CLEAR_RADIUS) return 'castle';

  const maxBuildR = Math.min(60, BIOMES[ctx.biomeId].playableRadius - 12);
  const length = dist(seg.a, seg.b);
  const samples = Math.max(2, Math.ceil(length));
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = seg.a.x + (seg.b.x - seg.a.x) * t;
    const z = seg.a.z + (seg.b.z - seg.a.z) * t;
    if (Math.hypot(x, z) > maxBuildR) return 'outside';
    if (groundHeightAt(x, z, ctx.biomeId) < MIN_GROUND_HEIGHT) return 'water';
  }

  for (const obs of ctx.obstacles) {
    if (distancePointToSegment(obs, seg.a, seg.b) < obs.radius + WALL_HALF_THICKNESS) return 'obstacle';
  }
  for (const f of ctx.foundations) {
    if (distancePointToSegment(f, seg.a, seg.b) < FOUNDATION_CLEAR_RADIUS + WALL_HALF_THICKNESS) return 'foundation';
  }
  return null;
}

const ISSUE_REASONS: Record<WallSegmentIssue, string> = {
  castle: 'La muralla pasa demasiado cerca del castillo',
  outside: 'La muralla sale de la zona edificable',
  water: 'La muralla pasa sobre agua o terreno inclinado',
  obstacle: 'La muralla choca con un árbol, roca u otro objeto',
  foundation: 'La muralla pasa encima de un edificio',
  crossing: 'La muralla se cruza consigo misma',
};

// Revisa si el trazo se puede construir: cerrado, con el castillo adentro, sin pasar el tope y sin tramos inválidos.
export function checkWallLayout(gate: Vec2, path: Vec2[], ctx: WallSiteContext): WallLayoutCheck {
  const { segments, closed } = buildWallSegments(gate, path);
  const issues: Array<WallSegmentIssue | null> = segments.map((s) => segmentIssue(s, ctx));

  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 2; j < segments.length; j++) {
      if (closed && i === 0 && j === segments.length - 1) continue;
      if (segmentsCross(segments[i].a, segments[i].b, segments[j].a, segments[j].b)) {
        issues[i] = issues[i] ?? 'crossing';
        issues[j] = issues[j] ?? 'crossing';
      }
    }
  }

  const cap = WALL_SEGMENT_CAP[Math.max(0, Math.min(2, ctx.castleLevel - 1))];
  const withinCap = segments.length <= cap;
  const enclosesCastle = closed && isPointInsideWall({ x: 0, z: 0 }, segments);
  const firstIssue = issues.find((x) => x !== null) ?? null;

  let reason: string | null = null;
  if (firstIssue) reason = ISSUE_REASONS[firstIssue];
  else if (!closed) reason = 'La muralla debe volver a la puerta para cerrarse';
  else if (!enclosesCastle) reason = 'La muralla debe rodear el castillo';
  else if (!withinCap) reason = `Tu castillo permite hasta ${cap} tramos; sube el castillo para una muralla más grande`;

  return { segments, issues, closed, enclosesCastle, withinCap, cap, valid: reason === null, reason };
}

function levelIndex(level: number): number {
  return Math.max(0, Math.min(2, Math.floor(level) - 1));
}

// Oro a pagar por un trazo: los tramos que pasen del saldo ya comprado al precio del nivel, más la puerta la primera vez.
export function wallBuildCost(segmentCount: number, ownedSegments: number, gateOwned: boolean, level = 1): number {
  const nonGate = Math.max(0, segmentCount - 1);
  const extra = Math.max(0, nonGate - ownedSegments);
  return extra * WALL_SEGMENT_PRICE[levelIndex(level)] + (gateOwned ? 0 : WALL_GATE_COST);
}

export function wallSegmentMaxHp(level: number, isGate: boolean): number {
  const base = WALL_SEGMENT_HP[Math.max(0, Math.min(2, level - 1))];
  return isGate ? base * WALL_GATE_HP_MULT : base;
}

// Costo fijo para subir la muralla un nivel; null si ya está al máximo o el castillo no tiene el nivel pedido.
export function wallUpgradeCost(wallLevel: number, castleLevel: number): number | null {
  const next = wallLevel + 1;
  if (next > 3 || castleLevel < next) return null;
  return WALL_LEVEL_UPGRADE_COST[next as 2 | 3];
}

export interface WallSegmentHealth {
  hp: number;
  maxHp: number;
  isGate: boolean;
}

// Reparar un tramo dañado cuesta lo mismo que el tramo en ese nivel, sin importar cuánto daño tenga.
export function segmentRepairPrice(s: WallSegmentHealth, level: number): number {
  if (s.hp >= s.maxHp) return 0;
  return s.isGate ? WALL_GATE_PRICE[levelIndex(level)] : WALL_SEGMENT_PRICE[levelIndex(level)];
}

// Reparar cobra solo los tramos dañados, cada uno al precio del tramo; nunca cuesta más que construirlos.
export function wallRepairCost(segments: WallSegmentHealth[], level: number): number {
  let total = 0;
  for (const s of segments) total += segmentRepairPrice(s, level);
  return total;
}

// Primer tramo en pie que corta la línea entre dos puntos (el más cercano al origen); null si el paso está libre.
export function findBlockingSegment<T extends WallSegmentGeometry & { hp: number }>(
  from: Vec2,
  to: Vec2,
  segments: T[],
): T | null {
  let best: T | null = null;
  let bestDist = Infinity;
  for (const s of segments) {
    if (s.hp <= 0) continue;
    if (!segmentsTouch(from, to, s.a, s.b)) continue;
    const mid = { x: (s.a.x + s.b.x) / 2, z: (s.a.z + s.b.z) / 2 };
    const d = dist(from, mid);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

// Centro del hueco (tramo destruido) más cercano dentro de maxDist; null si no hay ninguno.
export function nearestWallGap<T extends WallSegmentGeometry & { hp: number }>(
  from: Vec2,
  segments: T[],
  maxDist: number,
): Vec2 | null {
  let best: Vec2 | null = null;
  let bestDist = maxDist;
  for (const s of segments) {
    if (s.hp > 0) continue;
    const mid = { x: (s.a.x + s.b.x) / 2, z: (s.a.z + s.b.z) / 2 };
    const d = dist(from, mid);
    if (d <= bestDist) {
      bestDist = d;
      best = mid;
    }
  }
  return best;
}

// Punto del tramo más cercano a una posición.
export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const lenSq = abx * abx + abz * abz;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / lenSq));
  return { x: a.x + abx * t, z: a.z + abz * t };
}

// Empuja un punto fuera de los tramos en pie (con su grosor). Si allowGate es true, la puerta no bloquea.
export function resolveWallCollision<T extends WallSegmentGeometry & { hp: number }>(
  x: number,
  z: number,
  radius: number,
  segments: T[],
  allowGate: boolean,
): Vec2 {
  let px = x;
  let pz = z;
  const minDist = radius + WALL_HALF_THICKNESS;
  for (const s of segments) {
    if (s.hp <= 0 || (allowGate && s.isGate)) continue;
    const abx = s.b.x - s.a.x;
    const abz = s.b.z - s.a.z;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - s.a.x) * abx + (pz - s.a.z) * abz) / lenSq));
    const cx = s.a.x + abx * t;
    const cz = s.a.z + abz * t;
    const dx = px - cx;
    const dz = pz - cz;
    const d = Math.hypot(dx, dz);
    if (d < minDist) {
      if (d > 1e-6) {
        px = cx + (dx / d) * minDist;
        pz = cz + (dz / d) * minDist;
      } else {
        const len = Math.sqrt(lenSq) || 1;
        px = cx - (abz / len) * minDist;
        pz = cz + (abx / len) * minDist;
      }
    }
  }
  return { x: px, z: pz };
}
