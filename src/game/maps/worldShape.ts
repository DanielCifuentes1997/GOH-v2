import type { TerrainRegionId, Vec2 } from '../types';
import type { DangerRingRadii } from './guardedLoot';

// Forma de un mapa con el castillo en el origen y la isla corrida hacia un lado.
// Funciones puras: las usan las reglas, el generador del mundo y el minimapa.

export interface Ellipse {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

export interface ShapeRegion extends Ellipse {
  id: TerrainRegionId;
  name: string;
  // Texto propio de la región; si falta se usa el del tipo de región.
  description?: string;
}

// Brazo de mar que entra a la isla (un fiordo): no se camina, salvo por un puente.
export interface ShapeChannel {
  pts: Vec2[];
  width: number;
}

export interface ShapeBridge {
  a: Vec2;
  b: Vec2;
  width: number;
  deckY: number;
}

// Hielo: un glaciar se levanta un poco; un lago helado queda plano.
export interface IceField extends Ellipse {
  rise: number;
  flat: boolean;
}

export interface AmbushLake {
  x: number;
  z: number;
  outerRadius: number;
  triggerRadius: number;
  waterY: number;
}

export interface PropSpot {
  x: number;
  z: number;
  yaw: number;
}

export interface WorldShape {
  coast: { x: number; z: number; radius: number; wobble: number; seed: number };
  // Distancia desde la costa hasta donde se puede caminar.
  playableInset: number;
  rings: DangerRingRadii;
  villageRadius: number;
  plateau: Ellipse & { height: number; topScale: number };
  swamp?: Ellipse;
  forest: Ellipse;
  battlefield: Ellipse;
  ambushLake: AmbushLake;
  // Nombres de las regiones; la primera que contiene el punto gana.
  regions: ShapeRegion[];
  // Objetos de ambiente puestos a mano (hoy formas simples, mañana modelos 3D).
  ruinSpots: Array<PropSpot & { arch: boolean }>;
  logSpots: PropSpot[];
  channels?: ShapeChannel[];
  bridges?: ShapeBridge[];
  iceFields?: IceField[];
  // Nombre y texto de la tierra que no cae en ninguna región.
  openLand?: { name: string; description: string };
}

export const VILLAGE_GROUND_Y = 1.6;
const SEA_FLOOR_Y = -1.95;

function smooth(val: number, edge0: number, edge1: number): number {
  const t = Math.max(0, Math.min(1, (val - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

// Distancia normalizada al centro de la elipse: 1 en el borde.
export function ellipseNorm(e: Ellipse, x: number, z: number): number {
  return Math.hypot((x - e.x) / e.rx, (z - e.z) / e.rz);
}

// Radio de la costa medido desde el centro de la isla; es la misma fórmula del boceto.
export function coastRadiusAt(shape: WorldShape, angle: number): number {
  const { radius, wobble, seed } = shape.coast;
  return (
    radius *
    (1 +
      wobble * Math.sin(angle * 3 + seed) +
      wobble * 0.6 * Math.cos(angle * 5 - seed * 1.7) +
      wobble * 0.3 * Math.sin(angle * 9 + seed))
  );
}

// Punto más cercano de la línea, con la normal del tramo (para salir del agua aunque se esté justo en el centro).
function nearestOnPolyline(pts: Vec2[], x: number, z: number): { x: number; z: number; d: number; nx: number; nz: number } {
  let best = { x: pts[0].x, z: pts[0].z, d: Infinity, nx: 1, nz: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const lenSq = abx * abx + abz * abz || 1;
    const k = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / lenSq));
    const px = a.x + abx * k;
    const pz = a.z + abz * k;
    const d = Math.hypot(x - px, z - pz);
    const len = Math.sqrt(lenSq);
    if (d < best.d) best = { x: px, z: pz, d, nx: -abz / len, nz: abx / len };
  }
  return best;
}

// Metros hasta el borde de un fiordo: negativo dentro del agua.
export function channelDistance(shape: WorldShape, x: number, z: number): number {
  let best = Infinity;
  for (const ch of shape.channels ?? []) best = Math.min(best, nearestOnPolyline(ch.pts, x, z).d - ch.width / 2);
  return best;
}

// Metros desde el punto hasta el agua (costa o fiordo): positivo en tierra, negativo en el agua.
export function coastDistance(shape: WorldShape, x: number, z: number): number {
  const dx = x - shape.coast.x;
  const dz = z - shape.coast.z;
  const sea = coastRadiusAt(shape, Math.atan2(dz, dx)) - Math.hypot(dx, dz);
  return shape.channels ? Math.min(sea, channelDistance(shape, x, z)) : sea;
}

// Posición sobre un puente: avance a lo largo (0..1) y desvío lateral en metros.
function bridgeFrame(br: ShapeBridge, x: number, z: number): { along: number; lateral: number; len: number; nx: number; nz: number } {
  const dx = br.b.x - br.a.x;
  const dz = br.b.z - br.a.z;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  const px = x - br.a.x;
  const pz = z - br.a.z;
  return { along: (px * ux + pz * uz) / len, lateral: -px * uz + pz * ux, len, nx: -uz, nz: ux };
}

export function bridgeAt(shape: WorldShape, x: number, z: number, margin = 0): ShapeBridge | null {
  for (const br of shape.bridges ?? []) {
    const f = bridgeFrame(br, x, z);
    if (f.along >= 0 && f.along <= 1 && Math.abs(f.lateral) <= br.width / 2 + margin) return br;
  }
  return null;
}

export function isOnLand(shape: WorldShape, x: number, z: number, margin = 0): boolean {
  return coastDistance(shape, x, z) >= margin;
}

function weightInside(e: Ellipse, x: number, z: number, inner: number): number {
  return 1 - smooth(ellipseNorm(e, x, z), inner, 1);
}

// Metros de rampa en cada extremo del puente, desde el suelo de la orilla hasta la tabla.
export const BRIDGE_RAMP = 9;

// Altura de la tabla del puente en un punto de su largo (0..1).
export function bridgeDeckY(shape: WorldShape, br: ShapeBridge, along: number): number {
  const len = Math.hypot(br.b.x - br.a.x, br.b.z - br.a.z);
  const m = Math.max(0, Math.min(1, along)) * len;
  const end = m < len / 2 ? br.a : br.b;
  const endY = shapeTerrainHeight(shape, end.x, end.z);
  const k = smooth(Math.min(m, len - m), 0, BRIDGE_RAMP);
  return endY + (br.deckY - endY) * k;
}

// Suelo para los personajes: el terreno, o la tabla del puente cuando se cruza un fiordo.
export function shapeGroundHeight(shape: WorldShape, x: number, z: number): number {
  const y = shapeTerrainHeight(shape, x, z);
  if (!shape.bridges) return y;
  const br = bridgeAt(shape, x, z, 0.5);
  return br ? Math.max(y, bridgeDeckY(shape, br, bridgeFrame(br, x, z).along)) : y;
}

// Altura del terreno (la malla); los puentes van encima como modelos aparte.
export function shapeTerrainHeight(shape: WorldShape, x: number, z: number): number {
  const r = Math.hypot(x, z);
  const d = coastDistance(shape, x, z);
  if (d < -6) return SEA_FLOOR_Y;
  if (r <= 36 && d > 30) return VILLAGE_GROUND_Y;

  const regionBlend = smooth(r, 36, 52);
  const coastTaper = smooth(d, 9, 22);

  const baseHills = Math.sin(x * 0.048 + z * 0.036) * 0.46 + Math.cos(x * 0.038 - z * 0.058) * 0.33;

  // Meseta de caliza: rampa suave en el borde, un escalón más alto en el centro y acantilado hacia el mar.
  const p = shape.plateau;
  const plateauW = weightInside(p, x, z, 0.76) * smooth(d, 1, 8) * regionBlend;
  const topW = weightInside({ ...p, rx: p.rx * p.topScale, rz: p.rz * p.topScale }, x, z, 0.8);
  const plateauY = p.height + topW * 1.4 + Math.sin(x * 0.055) * 0.4 + Math.cos(z * 0.062 + 0.6) * 0.36;

  const swampW = shape.swamp ? weightInside(shape.swamp, x, z, 0.55) * regionBlend * coastTaper : 0;
  const swampDip = -0.82 + Math.sin(x * 0.09) * Math.cos(z * 0.09) * 0.14;

  const forestW = weightInside(shape.forest, x, z, 0.55) * regionBlend * coastTaper;
  const forestHills = 0.78 + Math.sin(x * 0.062 - z * 0.05) * 0.58 + Math.cos(z * 0.07) * 0.34;

  let y =
    VILLAGE_GROUND_Y -
    regionBlend * 0.12 +
    regionBlend * baseHills * (1 - plateauW) +
    plateauW * plateauY +
    swampW * swampDip +
    forestW * forestHills;

  // Campo de batalla: pradera casi plana.
  const fieldW = weightInside(shape.battlefield, x, z, 0.7) * (1 - plateauW);
  y = y * (1 - fieldW) + (VILLAGE_GROUND_Y + 0.1 + baseHills * 0.2) * fieldW;

  // Glaciares un poco más altos que la llanura; lagos helados planos.
  for (const ice of shape.iceFields ?? []) {
    const w = weightInside(ice, x, z, ice.flat ? 0.8 : 0.5) * regionBlend * (1 - plateauW);
    if (w <= 0.001) continue;
    const target = ice.flat ? VILLAGE_GROUND_Y + ice.rise : Math.max(y, VILLAGE_GROUND_Y) + ice.rise;
    y = y * (1 - w) + target * w;
  }

  const lake = shape.ambushLake;
  const lakeBowl = 1 - smooth(Math.hypot(x - lake.x, z - lake.z), 7, lake.outerRadius + 4);
  if (lakeBowl > 0.001) y = y * (1 - lakeBowl) + 0.42 * lakeBowl;

  if (d >= 8) return Math.max(0.38, y);
  const t = Math.min(1, Math.max(0, (8 - d) / 14));
  const s = t * t * (3 - 2 * t);
  return Math.max(0.9, y) * (1 - s) + SEA_FLOOR_Y * s;
}

// Mantiene al actor en tierra caminable y fuera del núcleo del castillo.
export function clampToShape(shape: WorldShape, x: number, z: number, actorRadius: number): Vec2 {
  let cx = x;
  let cz = z;
  const fromCastle = Math.hypot(cx, cz);
  const minCastleDist = 5.0 + actorRadius;
  if (fromCastle < minCastleDist) {
    if (fromCastle < 0.001) {
      cz = minCastleDist;
    } else {
      cx *= minCastleDist / fromCastle;
      cz *= minCastleDist / fromCastle;
    }
  }
  const dx = cx - shape.coast.x;
  const dz = cz - shape.coast.z;
  const dist = Math.hypot(dx, dz);
  const maxR = coastRadiusAt(shape, Math.atan2(dz, dx)) - shape.playableInset - actorRadius;
  if (dist > maxR && dist > 0.001) {
    cx = shape.coast.x + (dx * maxR) / dist;
    cz = shape.coast.z + (dz * maxR) / dist;
  }
  return shape.channels ? keepOutOfChannels(shape, cx, cz, actorRadius) : { x: cx, z: cz };
}

// Fuera del agua de los fiordos; sobre un puente se camina entre sus barandas.
function keepOutOfChannels(shape: WorldShape, x: number, z: number, actorRadius: number): Vec2 {
  const keep = shape.playableInset * 0.5 + actorRadius;
  for (const ch of shape.channels ?? []) {
    const n = nearestOnPolyline(ch.pts, x, z);
    const edge = ch.width / 2 + keep;
    if (n.d >= edge) continue;
    // Sobre el puente: solo se limita el desvío lateral.
    for (const br of shape.bridges ?? []) {
      const f = bridgeFrame(br, x, z);
      if (f.along < 0 || f.along > 1) continue;
      const half = br.width / 2 - actorRadius;
      if (Math.abs(f.lateral) <= half) return { x, z };
      if (Math.abs(f.lateral) <= br.width / 2 + 1.5) {
        const push = Math.sign(f.lateral) * half - f.lateral;
        return { x: x + f.nx * push, z: z + f.nz * push };
      }
    }
    const ux = n.d > 0.001 ? (x - n.x) / n.d : n.nx;
    const uz = n.d > 0.001 ? (z - n.z) / n.d : n.nz;
    return { x: n.x + ux * edge, z: n.z + uz * edge };
  }
  return { x, z };
}

export function shapeRegionAt(shape: WorldShape, x: number, z: number): ShapeRegion | null {
  if (Math.hypot(x, z) <= shape.villageRadius) return null;
  for (const reg of shape.regions) {
    if (ellipseNorm(reg, x, z) <= 1) return reg;
  }
  return null;
}

// Contorno de la costa (en coordenadas del mundo) para dibujarlo en el minimapa.
export function coastOutline(shape: WorldShape, steps = 72): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = coastRadiusAt(shape, a);
    pts.push({ x: shape.coast.x + Math.cos(a) * r, z: shape.coast.z + Math.sin(a) * r });
  }
  return pts;
}

// Caja que contiene toda la isla, para dimensionar la malla del terreno.
export function shapeBounds(shape: WorldShape, margin: number): { cx: number; cz: number; size: number } {
  const maxR = shape.coast.radius * (1 + shape.coast.wobble * 1.9);
  return { cx: shape.coast.x, cz: shape.coast.z, size: (maxR + margin) * 2 };
}
