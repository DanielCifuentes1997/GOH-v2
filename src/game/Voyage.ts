import * as THREE from 'three';
import { BIOMES } from './config';
import { groundHeightAt, remoteIslandGroundHeight } from './rules';
import type { BiomeId } from './types';
import type { WorldCave, WorldGenerator } from './WorldGenerator';

export interface VoyagePlan {
  endPos: THREE.Vector3;
  disembarkPos: THREE.Vector3;
  destinationLabel: string;
}

// Punto donde ancla el barco, punto de desembarco y nombre del destino (la isla principal o una isla remota).
export function planVoyage(
  destId: 'main' | string,
  world: Pick<WorldGenerator, 'mainBoatAnchorPos' | 'mainDockPos' | 'getBoatIslandById'>,
  biomeId: BiomeId,
): VoyagePlan | null {
  if (destId === 'main') {
    const disembarkPos = world.mainDockPos.clone().add(new THREE.Vector3(-2.5, 0, -4.5));
    disembarkPos.y = groundHeightAt(disembarkPos.x, disembarkPos.z, biomeId);
    return { endPos: world.mainBoatAnchorPos.clone(), disembarkPos, destinationLabel: BIOMES[biomeId].name };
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
  return { endPos: targetIsl.boatAnchorPos.clone(), disembarkPos, destinationLabel: targetIsl.layout.name };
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
  const t = progress;
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const boatX = THREE.MathUtils.lerp(startPos.x, endPos.x, eased);
  const boatZ = THREE.MathUtils.lerp(startPos.z, endPos.z, eased);
  const boatY = -0.2 + Math.sin(elapsed * 5.0) * 0.14;
  const yaw = Math.atan2(endPos.x - startPos.x, endPos.z - startPos.z);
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
