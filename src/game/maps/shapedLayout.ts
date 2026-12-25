import type { CaveEntranceLayout, FortressLayout, OuterZoneLayout, PortalLayout, Vec2 } from '../types';

// Utilidades para armar un mapa propio a partir de los campamentos y cuevas compartidos.

// Rutas de ataque: salen por la puerta de la fortaleza que mira al primer punto y terminan en el castillo.
// `muster` es el punto de la ruta donde el ejército se forma.
export function fortressRoute(fortress: FortressLayout) {
  const gateToward = (first: Vec2): Vec2 => {
    const f = fortress.pos;
    const dx = first.x - f.x;
    const dz = first.z - f.z;
    const len = Math.hypot(dx, dz) || 1;
    return { x: Math.round(f.x + (dx / len) * 27), z: Math.round(f.z + (dz / len) * 27) };
  };
  return (id: string, index: number, path: Vec2[], muster: Vec2): PortalLayout => {
    const gate = gateToward(path[0]);
    const waypoints = [gate, ...path, { x: 0, z: 0 }];
    const musterIndex = waypoints.findIndex((p) => p.x === muster.x && p.z === muster.z);
    if (musterIndex < 0) throw new Error(`La ruta ${id} no pasa por su punto de reunión`);
    return { id, index, pos: gate, waypoints, musterIndex };
  };
}

// Mueve un campamento entero (cofre, recursos y guardianes) a su nuevo centro.
export function relocateZone(zone: OuterZoneLayout, center: Vec2, overrides: Partial<OuterZoneLayout> = {}): OuterZoneLayout {
  const dx = center.x - zone.center.x;
  const dz = center.z - zone.center.z;
  const move = (p: Vec2): Vec2 => ({ x: p.x + dx, z: p.z + dz });
  return {
    ...zone,
    center,
    chestPos: move(zone.chestPos),
    resourceNodes: zone.resourceNodes.map((n) => ({ ...n, pos: move(n.pos) })),
    guardians: zone.guardians.map((g) => ({ ...g, pos: move(g.pos) })),
    ...overrides,
  };
}

// Una cueva toma la fuerza de otra (según la noche en que se abre) con su propio nombre e ids.
export function recastCave(
  source: CaveEntranceLayout,
  id: string,
  name: string,
  unlockNight: number,
  entrancePos: Vec2,
  bossName: string,
  chestLabels: string[],
): CaveEntranceLayout {
  return {
    ...source,
    id,
    name,
    unlockNight,
    entrancePos,
    chests: source.chests.map((c, i) => ({
      ...c,
      id: c.id.replace(source.id, id),
      label: chestLabels[i] ?? c.label,
    })),
    monsters: source.monsters.map((m) => (m.customName ? { ...m, customName: bossName } : m)),
  };
}
