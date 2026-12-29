import type * as THREE from 'three';
import type { BuildingSystem, FoundationSlot } from './BuildingSystem';
import { BIOMES } from './config';
import {
  clampToCircleArea,
  clampToPlayableIsland,
  groundHeightAt,
  remoteIslandGroundHeight,
  resolveObstacleCollisions,
} from './rules';
import { clampToCaveSystem } from './maps/caveSystem';
import { SMITHY_INTERACT_RADIUS } from './Smithy';
import type { BiomeId, Vec2, WorldZoneLocation } from './types';
import { distancePointToSegment, type WallSegmentGeometry } from './WallPlan';
import type { WorldCave, WorldChest, WorldGenerator } from './WorldGenerator';

type LocationWorld = Pick<WorldGenerator, 'getCaveById' | 'getBoatIslandById' | 'solidObstaclesByLocation'>;

export function getLocationKey(location: WorldZoneLocation): string {
  if (location.kind === 'cave') return location.caveId;
  if (location.kind === 'island') return location.islandId;
  return 'main';
}

export function getLocationLabel(location: WorldZoneLocation, world: LocationWorld, biomeId: BiomeId): string {
  if (location.kind === 'cave') {
    return world.getCaveById(location.caveId)?.layout.name ?? 'Cueva Subterránea';
  }
  if (location.kind === 'island') {
    return world.getBoatIslandById(location.islandId)?.layout.name ?? 'Isla Remota';
  }
  return BIOMES[biomeId].name;
}

// Altura del suelo: plana en las cuevas, la de la isla remota o la del terreno del bioma.
export function getGroundYAt(
  location: WorldZoneLocation,
  world: LocationWorld,
  biomeId: BiomeId,
  x: number,
  z: number,
): number {
  if (location.kind === 'cave') return 0;
  if (location.kind === 'island') {
    const isl = world.getBoatIslandById(location.islandId);
    if (isl) {
      return remoteIslandGroundHeight(x - isl.layout.center.x, z - isl.layout.center.z, isl.layout.radius);
    }
  }
  return groundHeightAt(x, z, biomeId);
}

// Empuja fuera de árboles y rocas y mantiene dentro del área jugable. Un pad negativo ignora los obstáculos.
export function clampToLocation(
  location: WorldZoneLocation,
  world: LocationWorld,
  biomeId: BiomeId,
  x: number,
  z: number,
  pad: number,
): Vec2 {
  const skipSolidProps = pad < 0;
  const effectivePad = Math.abs(pad);
  let cx = x;
  let cz = z;

  if (!skipSolidProps) {
    const solids = world.solidObstaclesByLocation[getLocationKey(location)];
    if (solids && solids.length > 0) {
      const resolved = resolveObstacleCollisions(cx, cz, effectivePad, solids);
      cx = resolved.x;
      cz = resolved.z;
    }
  }

  if (location.kind === 'cave') {
    const cave = world.getCaveById(location.caveId);
    // Cueva de varias salas: se camina por salas y pasillos, con 1,2 m de holgura contra las rocas.
    if (cave?.layout.system) return clampToCaveSystem(cave.layout.system, cx, cz, effectivePad + 1.2);
    const r = cave ? cave.layout.roomRadius - 1.5 - effectivePad : 21;
    return clampToCircleArea(cx, cz, 0, 0, r);
  }
  if (location.kind === 'island') {
    const isl = world.getBoatIslandById(location.islandId);
    if (isl) {
      return clampToCircleArea(cx, cz, isl.layout.center.x, isl.layout.center.z, isl.layout.radius - 3.5 - effectivePad);
    }
  }
  return clampToPlayableIsland(cx, cz, biomeId, effectivePad);
}

export type InteractTarget =
  | { kind: 'chest'; chest: WorldChest }
  | { kind: 'caveExit'; cave: WorldCave }
  | { kind: 'caveEntrance'; cave: WorldCave }
  | { kind: 'islandDock' }
  | { kind: 'mainDock' }
  | { kind: 'smithy' }
  | { kind: 'castle' }
  | { kind: 'foundation'; slot: FoundationSlot }
  | { kind: 'wall' };

export interface InteractSearch {
  heroPos: THREE.Vector3;
  location: WorldZoneLocation;
  world: Pick<WorldGenerator, 'chests' | 'caves' | 'mainDockPos' | 'getCaveById' | 'getBoatIslandById'>;
  buildings: Pick<BuildingSystem, 'getNearestFoundation'>;
  foundationRadius: number;
  smithyPos?: Vec2 | null;
  wallSegments?: Array<WallSegmentGeometry & { hp: number }>;
}

// Distancia a la que el héroe puede abrir el menú de la muralla.
const WALL_INTERACT_RADIUS = 3.2;

// Lo que hay al alcance del héroe, en orden de prioridad: cofre, salida o entrada de cueva, muelle, herrería y
// por último el castillo o un cimiento. Dentro de una cueva o en una isla remota solo se buscan sus objetos.
export function findInteractTarget(search: InteractSearch): InteractTarget | null {
  const { heroPos, location, world } = search;
  const locKey = getLocationKey(location);
  const near = (p: { x: number; z: number }, radius: number) => Math.hypot(heroPos.x - p.x, heroPos.z - p.z) <= radius;

  for (const c of world.chests) {
    if (c.opened || c.locationKey !== locKey) continue;
    if (near(c.pos, c.tier === 'boss' ? 5.2 : 4.5)) return { kind: 'chest', chest: c };
  }

  if (location.kind === 'cave') {
    const cave = world.getCaveById(location.caveId);
    if (!cave) return null;
    const exits = [cave.exitPortalPos, ...(cave.extraExits ?? []).map((e) => e.pos)];
    return exits.some((p) => near(p, 5.5)) ? { kind: 'caveExit', cave } : null;
  }

  for (const cave of world.caves) {
    if (cave.parentLocation === locKey && near(cave.entrancePos, 6.2)) return { kind: 'caveEntrance', cave };
  }

  if (location.kind === 'island') {
    const isl = world.getBoatIslandById(location.islandId);
    return isl && near(isl.dockPos, 6.8) ? { kind: 'islandDock' } : null;
  }

  if (near(world.mainDockPos, 7.0)) return { kind: 'mainDock' };

  if (search.smithyPos && near(search.smithyPos, SMITHY_INTERACT_RADIUS)) return { kind: 'smithy' };

  const foundation = search.buildings.getNearestFoundation(heroPos, search.foundationRadius);
  if (foundation === 'castle') return { kind: 'castle' };
  if (foundation) return { kind: 'foundation', slot: foundation };

  if (search.wallSegments?.some((s) => distancePointToSegment(heroPos, s.a, s.b) <= WALL_INTERACT_RADIUS)) {
    return { kind: 'wall' };
  }
  return null;
}
