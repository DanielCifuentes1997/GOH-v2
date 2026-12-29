import { clampOutsideFortress } from './FortressArchers';
import { isInsideCave } from './maps/caveSystem';
import type { CaveSystemLayout, FortressLayout, Vec2 } from './types';
import { distancePointToSegment, type WallSegmentGeometry } from './WallPlan';

const FLOOR_GAP = 0.35;
const CASTLE = { radius: 5.9, height: 16 };
const BUILDING = { radius: 2.3, height: 6 };
const WALL = { halfWidth: 1.1, height: 4.4 };
const FORTRESS_HEIGHT = 7.5;
// Los troncos no cuentan: el árbol que estorba se deshace en puntos.
const ROCK_MIN_RADIUS = 0.7;

export interface CameraSpace {
  groundY: (x: number, z: number) => number;
  cave: { system?: CaveSystemLayout; radius: number } | null;
  // Con la isla principal a la vista: castillo, edificios, muralla y fortaleza.
  buildings: Vec2[] | null;
  walls: Array<WallSegmentGeometry & { hp: number }>;
  fortress: FortressLayout | null;
  rocks: Array<Vec2 & { radius: number }>;
}

// Dice si en ese punto la cámara cercana quedaría metida en algo.
export function isCameraBlocked(space: CameraSpace, x: number, y: number, z: number): boolean {
  const ground = space.groundY(x, z);
  if (y < ground + FLOOR_GAP) return true;
  if (space.cave) {
    const { system, radius } = space.cave;
    if (system ? !isInsideCave(system, x, z, 0.5) : Math.hypot(x, z) > radius - 0.9) return true;
  }
  const over = y - ground;
  if (space.buildings) {
    if (over < CASTLE.height && Math.hypot(x, z) < CASTLE.radius) return true;
    if (over < BUILDING.height && space.buildings.some((b) => Math.hypot(b.x - x, b.z - z) < BUILDING.radius)) return true;
    if (over < WALL.height && space.walls.some((s) => s.hp > 0 && !s.isGate && distancePointToSegment({ x, z }, s.a, s.b) < WALL.halfWidth)) return true;
    if (over < FORTRESS_HEIGHT && space.fortress) {
      const out = clampOutsideFortress(space.fortress, x, z, 0.2);
      if (out.x !== x || out.z !== z) return true;
    }
  }
  return space.rocks.some((r) => r.radius >= ROCK_MIN_RADIUS && over < r.radius * 1.5 && Math.hypot(r.x - x, r.z - z) < r.radius);
}
