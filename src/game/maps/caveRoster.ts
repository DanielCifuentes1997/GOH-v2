import type { CaveEntranceLayout, CaveSystemLayout, GuardianSpawnDef, Vec2 } from '../types';

// Reparto de guardianes, cofres y vetas en las salas de una cueva.

const GROUP_OFFSETS: Vec2[] = [
  { x: -3, z: 2 },
  { x: 3, z: 2 },
  { x: 0, z: -3 },
];
const BOSS_GROUP_OFFSETS: Vec2[] = [
  { x: 0, z: 0 },
  { x: -5, z: 3 },
  { x: 5, z: 3 },
  { x: 0, z: 6 },
];
// El cofre del jefe queda delante de su grupo, dentro del radio de guardia (16 m).
export const BOSS_CHEST_OFFSET: Vec2 = { x: 0, z: -9 };
const GROUP_LEASH = 22;
const BOSS_LEASH = 26;

export const add = (p: Vec2, o: Vec2): Vec2 => ({ x: p.x + o.x, z: p.z + o.z });

// Reparte los guardianes de siempre (grupo A, grupo B y el grupo del jefe) en sus salas.
// Mismos tipos y fuerza: el oro de la cueva no cambia.
export function placeMonsters(source: GuardianSpawnDef[], groupA: Vec2, groupB: Vec2, boss: Vec2): GuardianSpawnDef[] {
  return source.map((m, i) => {
    if (i < 3) return { ...m, localPos: add(groupA, GROUP_OFFSETS[i]), leashRadius: GROUP_LEASH };
    if (i < 6) return { ...m, localPos: add(groupB, GROUP_OFFSETS[i - 3]), leashRadius: GROUP_LEASH };
    return { ...m, localPos: add(boss, BOSS_GROUP_OFFSETS[(i - 6) % BOSS_GROUP_OFFSETS.length]), leashRadius: BOSS_LEASH };
  });
}

export function withSystem(
  cave: CaveEntranceLayout,
  system: CaveSystemLayout,
  monsters: GuardianSpawnDef[],
  chestPos: Vec2[],
  nodePos: Vec2[],
): CaveEntranceLayout {
  return {
    ...cave,
    system,
    monsters,
    chests: cave.chests.map((c, i) => ({ ...c, localPos: chestPos[i] ?? c.localPos })),
    resourceNodes: cave.resourceNodes.map((n, i) => ({ ...n, localPos: nodePos[i] ?? n.localPos })),
  };
}
