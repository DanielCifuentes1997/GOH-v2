import * as THREE from 'three';
import { BIOMES } from './config';
import { groundHeightAt, remoteIslandGroundHeight } from './rules';
import type { BiomeId, Vec2 } from './types';
import type { WorldCave, WorldGenerator } from './WorldGenerator';

export interface VoyagePlan {
  endPos: THREE.Vector3;
  disembarkPos: THREE.Vector3;
  destinationLabel: string;
  // Puntos de mar intermedios para rodear la costa (vacío = línea recta).
  via: Vec2[];
}

// Duración del viaje: la clásica en línea recta; con ruta marítima, según su largo.
export const BASE_VOYAGE_SECONDS = 2.35;
export function getVoyageDuration(points: readonly Vec2[]): number {
  if (points.length <= 2) return BASE_VOYAGE_SECONDS;
  return THREE.MathUtils.clamp(pathLength(points) / 150, BASE_VOYAGE_SECONDS, 4.5);
}

function pathLength(points: readonly Vec2[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return len;
}

function seaRouteOf(world: Pick<WorldGenerator, 'getBoatIslandById'>, islandId: string | null): Vec2[] {
  if (!islandId) return [];
  return world.getBoatIslandById(islandId)?.layout.seaRoute ?? [];
}

// Punto donde ancla el barco, punto de desembarco y nombre del destino (la isla principal o una isla remota).
// La ruta marítima de cada isla va de la isla principal hacia ella; al volver se recorre al revés.
export function planVoyage(
  destId: 'main' | string,
  world: Pick<WorldGenerator, 'mainBoatAnchorPos' | 'mainDockPos' | 'getBoatIslandById'>,
  biomeId: BiomeId,
  fromIslandId: string | null = null,
): VoyagePlan | null {
  const outbound = [...seaRouteOf(world, fromIslandId)].reverse();
  if (destId === 'main') {
    const disembarkPos = world.mainDockPos.clone().add(new THREE.Vector3(-2.5, 0, -4.5));
    disembarkPos.y = groundHeightAt(disembarkPos.x, disembarkPos.z, biomeId);
    return {
      endPos: world.mainBoatAnchorPos.clone(),
      disembarkPos,
      destinationLabel: BIOMES[biomeId].name,
      via: outbound,
    };
  }

  const targetIsl = world.getBoatIslandById(destId);
  if (!targetIsl) return null;
  const towardCenter = new THREE.Vector2(
    targetIsl.layout.center.x - targetIsl.dockPos.x,
    targetIsl.layout.center.z - targetIsl.dockPos.z,
  ).normalize();
  const dx = targetIsl.dockPos.x + towardCenter.x * 5.2;
  const dz = targetIsl.dockPos.z + towardCenter.y * 5.2;
  const disembarkPos = new THREE.Vector3(
    dx,
    remoteIslandGroundHeight(dx - targetIsl.layout.center.x, dz - targetIsl.layout.center.z, targetIsl.layout.radius),
    dz,
  );
  return {
    endPos: targetIsl.boatAnchorPos.clone(),
    disembarkPos,
    destinationLabel: targetIsl.layout.name,
    via: [...outbound, ...(targetIsl.layout.seaRoute ?? [])],
  };
}

export interface SailingPose {
  boatX: number;
  boatY: number;
  boatZ: number;
  yaw: number;
  roll: number;
  heroX: number;
  heroZ: number;
}

// Posición del barco en el trayecto (aceleración suave al salir y al llegar) con su balanceo, y el héroe a bordo.
export function getSailingPose(
  startPos: THREE.Vector3,
  endPos: THREE.Vector3,
  progress: number,
  elapsed: number,
): SailingPose {
  return getSailingPoseOnPath([startPos, endPos], progress, elapsed);
}

function pointAtDistance(points: readonly Vec2[], dist: number): Vec2 {
  let left = dist;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= seg && seg > 0) {
      const k = left / seg;
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
    }
    left -= seg;
  }
  const last = points[points.length - 1];
  return { x: last.x, z: last.z };
}

// Igual que getSailingPose pero siguiendo una línea quebrada; la proa mira un poco adelante para girar suave.
export function getSailingPoseOnPath(points: readonly Vec2[], progress: number, elapsed: number): SailingPose {
  const t = progress;
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const total = pathLength(points);
  const here = pointAtDistance(points, total * eased);
  const first = points[0];
  const last = points[points.length - 1];
  let yaw = Math.atan2(last.x - first.x, last.z - first.z);
  if (points.length > 2) {
    const ahead = pointAtDistance(points, Math.min(total, total * eased + 12));
    const behind = pointAtDistance(points, Math.max(0, total * eased - 12));
    yaw = Math.atan2(ahead.x - behind.x, ahead.z - behind.z);
  }
  const boatX = here.x;
  const boatZ = here.z;
  const boatY = -0.2 + Math.sin(elapsed * 5.0) * 0.14;
  return {
    boatX,
    boatY,
    boatZ,
    yaw,
    roll: Math.sin(elapsed * 4.2) * 0.06,
    heroX: boatX + Math.sin(yaw) * 1.4,
    heroZ: boatZ + Math.cos(yaw) * 1.4,
  };
}

// Planeo: línea recta del saliente a la isla con un arco de altura; dura según la distancia.
export const GLIDE_ARC_HEIGHT = 20;
export function getGlideDuration(start: Vec2, end: Vec2): number {
  return THREE.MathUtils.clamp(Math.hypot(end.x - start.x, end.z - start.z) / 95, 3, 5.5);
}

export function getGlidePose(start: THREE.Vector3, end: THREE.Vector3, progress: number, elapsed: number): SailingPose {
  const t = progress;
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const boatX = start.x + (end.x - start.x) * eased;
  const boatZ = start.z + (end.z - start.z) * eased;
  // Gana altura rápido al despegar y la pierde rápido al aterrizar, para no rozar la ladera.
  const boatY = start.y + (end.y - start.y) * eased + GLIDE_ARC_HEIGHT * Math.sqrt(Math.sin(Math.PI * eased));
  const yaw = Math.atan2(end.x - start.x, end.z - start.z);
  return {
    boatX,
    boatY,
    boatZ,
    yaw,
    roll: Math.sin(elapsed * 1.3) * 0.08,
    heroX: boatX + Math.sin(yaw) * 1.4,
    heroZ: boatZ + Math.cos(yaw) * 1.4,
  };
}

// Al salir de una cueva el héroe aparece 6,5 m frente a la entrada, mirando hacia el centro de la isla.
export function getCaveExitSpawn(
  cave: WorldCave,
  world: Pick<WorldGenerator, 'getBoatIslandById'>,
): { x: number; z: number; yaw: number } {
  let targetX = 0;
  let targetZ = 0;
  if (cave.parentLocation !== 'main') {
    const isl = world.getBoatIslandById(cave.parentLocation);
    if (isl) {
      targetX = isl.layout.center.x;
      targetZ = isl.layout.center.z;
    }
  }
  const inwardDir = new THREE.Vector2(targetX - cave.entrancePos.x, targetZ - cave.entrancePos.z).normalize();
  return {
    x: cave.entrancePos.x + inwardDir.x * 6.5,
    z: cave.entrancePos.z + inwardDir.y * 6.5,
    yaw: Math.atan2(inwardDir.x, inwardDir.y),
  };
}
