import type { AllyUnitType, Vec2 } from './types';
import { WALL_HALF_THICKNESS, isPointInsideWall, segmentsCross, type WallSegmentGeometry } from './WallPlan';

// Orden "Defender muralla": arqueros y ballesteros suben al adarve; el resto espera dentro, detrás de la puerta.
export const WALL_RANGED_CAP = [8, 14, 20] as const;
export const WALL_POSTS_PER_SEGMENT = 2;
// Al caer su tramo, la tropa baja al suelo con la mitad de la vida que tenía.
export const WALL_FALL_HP_RATIO = 0.5;

export interface WallPost {
  segmentIndex: number;
  // Punto sobre el adarve donde se para la tropa.
  pos: Vec2;
  // Punto en el suelo, por dentro, desde donde sube.
  foot: Vec2;
}

export interface WallGarrisonSegment extends WallSegmentGeometry {
  hp: number;
}

export function canMountWall(type: AllyUnitType): boolean {
  return type === 'archer' || type === 'crossbowman';
}

export function wallRangedCap(level: number): number {
  return WALL_RANGED_CAP[Math.max(0, Math.min(2, level - 1))];
}

export function hpAfterWallFall(hp: number): number {
  return Math.max(1, Math.round(hp * WALL_FALL_HP_RATIO));
}

function midpoint(s: WallSegmentGeometry): Vec2 {
  return { x: (s.a.x + s.b.x) / 2, z: (s.a.z + s.b.z) / 2 };
}

export function wallCenter(segments: WallSegmentGeometry[]): Vec2 {
  if (segments.length === 0) return { x: 0, z: 0 };
  let x = 0;
  let z = 0;
  for (const s of segments) {
    const m = midpoint(s);
    x += m.x;
    z += m.z;
  }
  return { x: x / segments.length, z: z / segments.length };
}

function towardCenter(p: Vec2, center: Vec2, dist: number): Vec2 {
  const dx = center.x - p.x;
  const dz = center.z - p.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x: p.x + (dx / len) * dist, z: p.z + (dz / len) * dist };
}

// De dónde viene el peligro: el promedio de los enemigos vivos o, si no hay, de los portales.
export function threatPoint(enemies: Vec2[], portals: Vec2[]): Vec2 | null {
  const src = enemies.length > 0 ? enemies : portals;
  if (src.length === 0) return null;
  let x = 0;
  let z = 0;
  for (const p of src) {
    x += p.x;
    z += p.z;
  }
  return { x: x / src.length, z: z / src.length };
}

// Puestos en el adarve para `count` tropas: tramos en pie, sin puerta ni torreón, primero los del lado del peligro.
export function planWallPosts(
  segments: WallGarrisonSegment[],
  blockedSegments: ReadonlySet<number>,
  threat: Vec2 | null,
  count: number,
): WallPost[] {
  if (count <= 0) return [];
  const center = wallCenter(segments);
  const usable = segments
    .map((s, i) => ({ s, i }))
    .filter(({ s, i }) => s.hp > 0 && !s.isGate && !blockedSegments.has(i));
  if (usable.length === 0) return [];
  const needed = Math.min(usable.length, Math.ceil(count / WALL_POSTS_PER_SEGMENT));

  let chosen: typeof usable;
  if (threat) {
    const tx = threat.x - center.x;
    const tz = threat.z - center.z;
    const tl = Math.hypot(tx, tz) || 1;
    const facing = ({ s }: { s: WallSegmentGeometry }) => {
      const m = midpoint(s);
      const mx = m.x - center.x;
      const mz = m.z - center.z;
      return (mx * tx + mz * tz) / ((Math.hypot(mx, mz) || 1) * tl);
    };
    chosen = [...usable].sort((p, q) => facing(q) - facing(p) || p.i - q.i).slice(0, needed);
  } else {
    // Sin peligro a la vista: repartidos alrededor de la muralla.
    chosen = Array.from({ length: needed }, (_, k) => usable[Math.floor((k * usable.length) / needed)]);
  }

  const posts: WallPost[] = [];
  for (const { s, i } of chosen) {
    for (const t of [0.3, 0.7]) {
      if (posts.length >= count) break;
      const pos = { x: s.a.x + (s.b.x - s.a.x) * t, z: s.a.z + (s.b.z - s.a.z) * t };
      posts.push({ segmentIndex: i, pos, foot: towardCenter(pos, center, WALL_HALF_THICKNESS + 1.1) });
    }
  }
  return posts;
}

// Lugares en el suelo, por dentro y detrás de la puerta, en filas de 4.
export function gateRallyPoints(segments: WallSegmentGeometry[], count: number): Vec2[] {
  const gate = segments.find((s) => s.isGate);
  if (!gate || count <= 0) return [];
  const center = wallCenter(segments);
  const mid = midpoint(gate);
  const along = { x: gate.b.x - gate.a.x, z: gate.b.z - gate.a.z };
  const al = Math.hypot(along.x, along.z) || 1;
  along.x /= al;
  along.z /= al;
  const points: Vec2[] = [];
  for (let k = 0; k < count; k++) {
    const row = Math.floor(k / 4);
    const col = (k % 4) - 1.5;
    const base = towardCenter(mid, center, 3.2 + row * 1.7);
    points.push({ x: base.x + along.x * col * 1.6, z: base.z + along.z * col * 1.6 });
  }
  return points;
}

// A una tropa sobre el adarve solo la alcanzan los enemigos que disparan o vuelan.
export function canEnemyReach(soldierOnWall: boolean, enemyFlies: boolean, enemyShoots: boolean): boolean {
  return !soldierOnWall || enemyFlies || enemyShoots;
}

function crossesStandingWall(a: Vec2, b: Vec2, segments: WallGarrisonSegment[]): boolean {
  return segments.some((s) => s.hp > 0 && !s.isGate && segmentsCross(a, b, s.a, s.b));
}

export interface WallOpening {
  mid: Vec2;
  inside: Vec2;
  outside: Vec2;
}

// Por dónde se puede cruzar la muralla: la puerta y los tramos caídos.
export function wallOpenings(segments: WallGarrisonSegment[]): WallOpening[] {
  const center = wallCenter(segments);
  return segments
    .filter((s) => s.isGate || s.hp <= 0)
    .map((s) => {
      const mid = midpoint(s);
      return { mid, inside: towardCenter(mid, center, 2.6), outside: towardCenter(mid, center, -2.6) };
    });
}

// Punto para avanzar rodeando la muralla por fuera, hacia el lado donde está `target`.
function orbitToward(from: Vec2, target: Vec2, segments: WallGarrisonSegment[]): Vec2 {
  const c = wallCenter(segments);
  let radius = 0;
  for (const s of segments) radius = Math.max(radius, Math.hypot(s.a.x - c.x, s.a.z - c.z), Math.hypot(s.b.x - c.x, s.b.z - c.z));
  const r = Math.max(radius + 3, Math.hypot(from.x - c.x, from.z - c.z));
  const a0 = Math.atan2(from.z - c.z, from.x - c.x);
  let diff = Math.atan2(target.z - c.z, target.x - c.x) - a0;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff <= -Math.PI) diff += Math.PI * 2;
  const a = a0 + Math.sign(diff) * Math.min(Math.abs(diff), 0.6);
  return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
}

// Siguiente punto hacia `goal` para una tropa en `from`. Si la muralla se interpone, la tropa cruza por la
// abertura (puerta o tramo caído) que le quede más a la mano; afuera, si la muralla le tapa el paso, la rodea.
export function nextStepAcrossWall(from: Vec2, goal: Vec2, segments: WallGarrisonSegment[]): Vec2 {
  if (!crossesStandingWall(from, goal, segments)) return goal;
  const fromIn = isPointInsideWall(from, segments);
  const goalIn = isPointInsideWall(goal, segments);
  if (fromIn && goalIn) return goal;
  if (!fromIn && !goalIn) return orbitToward(from, goal, segments);

  let best: WallOpening | null = null;
  let bestCost = Infinity;
  for (const o of wallOpenings(segments)) {
    const cost = Math.hypot(o.mid.x - from.x, o.mid.z - from.z) + Math.hypot(goal.x - o.mid.x, goal.z - o.mid.z);
    if (cost < bestCost) {
      bestCost = cost;
      best = o;
    }
  }
  if (!best) return goal;
  if (Math.hypot(from.x - best.mid.x, from.z - best.mid.z) < 3.3) return fromIn ? best.outside : best.inside;
  const entry = fromIn ? best.inside : best.outside;
  if (fromIn || !crossesStandingWall(from, entry, segments)) return entry;
  return orbitToward(from, entry, segments);
}
