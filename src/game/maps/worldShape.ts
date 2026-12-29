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

// Volcán: cono que sube desde la llanura hasta la cresta de la caldera; adentro, un piso plano con un lago de lava.
export interface Volcano {
  x: number;
  z: number;
  baseRadius: number;
  rimRadius: number;
  floorRadius: number;
  // Altura de la cresta sobre la llanura y cuánto baja el piso de la caldera desde la cresta.
  height: number;
  floorDrop: number;
  lavaLake: { x: number; z: number; radius: number };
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
  plateau?: Ellipse & { height: number; topScale: number };
  volcano?: Volcano;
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
  // Ceniza del volcán: solo cambia el color del suelo.
  ashFields?: Ellipse[];
  // Ríos de lava: no se caminan; se cruzan solo por un puente.
  lavaRivers?: ShapeChannel[];
  // Zona donde la marcha de ataque va rápida (al salir de la fortaleza o bajando el volcán).
  fastMarch?: { x: number; z: number; radius: number };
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

// Metros hasta la lava (ríos y lago de la caldera): negativo dentro de la lava.
export function lavaDistance(shape: WorldShape, x: number, z: number): number {
  let best = Infinity;
  for (const rv of shape.lavaRivers ?? []) best = Math.min(best, nearestOnPolyline(rv.pts, x, z).d - rv.width / 2);
  const lake = shape.volcano?.lavaLake;
  if (lake) best = Math.min(best, Math.hypot(x - lake.x, z - lake.z) - lake.radius);
  return best;
}

// Altura de la superficie de la lava de los ríos y del lago (para dibujarla).
export const LAVA_SURFACE_ABOVE_BED = 0.45;
const LAVA_RIVER_DEPTH = 2;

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
  const plateauW = p ? weightInside(p, x, z, 0.76) * smooth(d, 1, 8) * regionBlend : 0;
  const topW = p ? weightInside({ ...p, rx: p.rx * p.topScale, rz: p.rz * p.topScale }, x, z, 0.8) : 0;
  const plateauY = p ? p.height + topW * 1.4 + Math.sin(x * 0.055) * 0.4 + Math.cos(z * 0.062 + 0.6) * 0.36 : 0;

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

  if (shape.volcano) y = volcanoHeight(shape, shape.volcano, x, z, y);

  const lake = shape.ambushLake;
  const lakeBowl = 1 - smooth(Math.hypot(x - lake.x, z - lake.z), 7, lake.outerRadius + 4);
  if (lakeBowl > 0.001) y = y * (1 - lakeBowl) + 0.42 * lakeBowl;

  // El suelo no baja del nivel del mar, salvo en el cauce de un río de lava.
  const inRiver = shape.lavaRivers ? lavaDistance(shape, x, z) < 5 : false;
  if (d >= 8) return inRiver ? y : Math.max(0.38, y);
  const t = Math.min(1, Math.max(0, (8 - d) / 14));
  const s = t * t * (3 - 2 * t);
  return (inRiver ? y : Math.max(0.9, y)) * (1 - s) + SEA_FLOOR_Y * s;
}

// Cono del volcán sobre el terreno, piso plano de la caldera, hueco del lago de lava y cauces de los ríos.
function volcanoHeight(shape: WorldShape, v: Volcano, x: number, z: number, y: number): number {
  const rv = Math.hypot(x - v.x, z - v.z);
  if (rv >= v.baseRadius + 2) return carveLavaRiver(shape, v, x, z, y);
  const slope = Math.min(1, Math.max(0, (v.baseRadius - rv) / (v.baseRadius - v.rimRadius)));
  let h = v.height * Math.pow(slope, 1.15);
  if (rv < v.rimRadius) h = v.height - v.floorDrop * smooth(rv, v.rimRadius, v.floorRadius);
  // Roca suelta en las laderas; el piso de la caldera queda parejo.
  const rock = (Math.sin(x * 0.11 + 0.4) * Math.cos(z * 0.13) * 0.35) * slope * smooth(rv, v.floorRadius, v.rimRadius + 6);
  const flatten = smooth(rv, v.rimRadius + 20, v.rimRadius);
  let out = y * (1 - flatten) + VILLAGE_GROUND_Y * flatten + h + rock;
  // Surcos que bajan por la ladera; se apagan en la cresta y en el pie.
  const flank = smooth(rv, v.rimRadius + 4, v.rimRadius + 26) * (1 - smooth(rv, v.baseRadius - 26, v.baseRadius));
  if (flank > 0) out += Math.sin(Math.atan2(x - v.x, z - v.z) * 19 + Math.sin(rv * 0.07) * 1.3) * 0.6 * flank;
  out = carveLavaRiver(shape, v, x, z, out);
  const lake = v.lavaLake;
  const inLake = 1 - smooth(Math.hypot(x - lake.x, z - lake.z), lake.radius - 1, lake.radius + 4);
  return inLake > 0 ? Math.min(out, out * (1 - inLake) + lavaLakeBed(v) * inLake) : out;
}

// Fondo del lago de lava: hundido bajo el piso de la caldera.
function lavaLakeBed(v: Volcano): number {
  return VILLAGE_GROUND_Y + v.height - v.floorDrop - 2.2;
}

// Fondo de los ríos de lava: plano a lo ancho, bajo la más baja de las dos orillas y sin las irregularidades del cono,
// así la lava siempre baja y no se sale (y rompe la cresta al salir de la caldera).
function lavaRiverBed(v: Volcano, river: { pts: Vec2[]; width: number }, x: number, z: number): number {
  const n = nearestOnPolyline(river.pts, x, z);
  const half = river.width / 2 + 2;
  const rv = Math.max(
    Math.hypot(n.x + n.nx * half - v.x, n.z + n.nz * half - v.z),
    Math.hypot(n.x - n.nx * half - v.x, n.z - n.nz * half - v.z),
  );
  const slope = Math.min(1, Math.max(0, (v.baseRadius - rv) / (v.baseRadius - v.rimRadius)));
  return Math.min(lavaLakeBed(v), VILLAGE_GROUND_Y + v.height * Math.pow(slope, 1.15) - LAVA_RIVER_DEPTH);
}

function carveLavaRiver(shape: WorldShape, v: Volcano, x: number, z: number, y: number): number {
  let out = y;
  for (const river of shape.lavaRivers ?? []) {
    const n = nearestOnPolyline(river.pts, x, z);
    const half = river.width / 2;
    if (n.d > half + 5) continue;
    const w = 1 - smooth(n.d, half - 1, half + 5);
    out = Math.min(out, y * (1 - w) + lavaRiverBed(v, river, x, z) * w);
  }
  return out;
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
  const blocked = shape.channels || shape.lavaRivers;
  const out = blocked ? keepOutOfChannels(shape, cx, cz, actorRadius) : { x: cx, z: cz };
  return shape.volcano ? keepOutOfLavaLake(shape.volcano, out.x, out.z, actorRadius) : out;
}

function keepOutOfLavaLake(v: Volcano, x: number, z: number, actorRadius: number): Vec2 {
  const lake = v.lavaLake;
  const dx = x - lake.x;
  const dz = z - lake.z;
  const d = Math.hypot(dx, dz);
  const edge = lake.radius + 1.5 + actorRadius;
  if (d >= edge) return { x, z };
  if (d < 0.001) return { x: lake.x, z: lake.z + edge };
  return { x: lake.x + (dx / d) * edge, z: lake.z + (dz / d) * edge };
}

// Fuera del agua de los fiordos y de la lava; sobre un puente se camina entre sus barandas.
function keepOutOfChannels(shape: WorldShape, x: number, z: number, actorRadius: number): Vec2 {
  const keep = shape.playableInset * 0.5 + actorRadius;
  const lavaKeep = 1.5 + actorRadius;
  const blocked = [
    ...(shape.channels ?? []).map((ch) => ({ ch, keep })),
    ...(shape.lavaRivers ?? []).map((ch) => ({ ch, keep: lavaKeep })),
  ];
  for (const { ch, keep } of blocked) {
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

// Línea del río con puntos cada ~3 m y la altura de su superficie; la lava nunca sube.
export function lavaRiverSurface(shape: WorldShape, river: { pts: Vec2[]; width: number }): Array<{ x: number; z: number; y: number; along: number }> {
  const out: Array<{ x: number; z: number; y: number; along: number }> = [];
  const pts = river.pts;
  let along = 0;
  let level = Infinity;
  const push = (x: number, z: number) => {
    const last = out[out.length - 1];
    if (last) along += Math.hypot(x - last.x, z - last.z);
    const bed = shape.volcano ? lavaRiverBed(shape.volcano, river, x, z) : shapeTerrainHeight(shape, x, z);
    level = Math.max(-0.32, Math.min(level, bed + LAVA_SURFACE_ABOVE_BED));
    out.push({ x, z, y: level, along });
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3));
    for (let k = 0; k < n; k++) push(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n);
  }
  const end = pts[pts.length - 1];
  push(end.x, end.z);
  return out;
}

// Altura de la lava en un punto de un río (la del punto más cercano de su línea); null si ahí no hay lava.
export function lavaRiverLevelAt(shape: WorldShape, x: number, z: number): number | null {
  let level: number | null = null;
  for (const river of shape.lavaRivers ?? []) {
    let best = river.width / 2 + 1.5;
    for (const p of lavaRiverSurface(shape, river)) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d >= best) continue;
      best = d;
      level = p.y;
    }
  }
  return level;
}
