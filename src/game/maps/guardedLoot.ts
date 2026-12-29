import type { BiomeMapLayout, CaveEntranceLayout, ChestLayoutDef, EnemyType } from '../types';

export interface DangerRingRadii {
  safeEnd: number;
  frontierEnd: number;
  wildsEnd: number;
}

export interface GuardedLootRules {
  enemyMaxHp: (type: EnemyType) => number;
  dangerRings: DangerRingRadii;
  // Oro base del cofre por cada punto de vida base de sus guardianes.
  baseGoldPerGuardianHp: number;
  islandGuardianMult: number;
  mineralGoldMult: number;
}

export function distanceDangerMultiplier(
  x: number,
  z: number,
  locationKind: 'main' | 'cave' | 'island',
  rings: DangerRingRadii,
): number {
  if (locationKind !== 'main') return 1.0;
  const r = Math.hypot(x, z);
  if (r < rings.safeEnd) return 1.0;
  if (r < rings.frontierEnd) return 1.05;
  if (r < rings.wildsEnd) return 1.24;
  return 1.5;
}

function guardianHp(rules: GuardedLootRules, guardians: Array<{ type: EnemyType; scaleMult: number }>): number {
  return guardians.reduce((sum, g) => sum + rules.enemyMaxHp(g.type) * g.scaleMult, 0);
}

function goldFor(rules: GuardedLootRules, hp: number): number {
  return Math.max(1, Math.round(hp * rules.baseGoldPerGuardianHp));
}

// Reparte el oro del lugar entre sus cofres respetando la proporción que tenían en el mapa.
function splitAcrossChests(chests: ChestLayoutDef[], total: number): ChestLayoutDef[] {
  const authored = chests.reduce((sum, c) => sum + c.gold, 0);
  return chests.map((c) => ({
    ...c,
    gold: Math.max(1, Math.round(authored > 0 ? (total * c.gold) / authored : total / chests.length)),
  }));
}

function scaleMinerals<T extends { goldPerHit: number }>(rules: GuardedLootRules, nodes: T[]): T[] {
  return nodes.map((n) => ({ ...n, goldPerHit: Math.max(1, Math.round(n.goldPerHit * rules.mineralGoldMult)) }));
}

function applyToCave(rules: GuardedLootRules, cave: CaveEntranceLayout, guardianMult: number): CaveEntranceLayout {
  const monsters = cave.monsters.map((m) => ({ ...m, scaleMult: m.scaleMult * guardianMult }));
  return {
    ...cave,
    monsters,
    resourceNodes: scaleMinerals(rules, cave.resourceNodes),
    chests: splitAcrossChests(cave.chests, goldFor(rules, guardianHp(rules, monsters))),
  };
}

// El oro de cada cofre protegido sale de la fuerza de sus guardianes; las islas tienen guardianes más duros.
export function applyGuardedLootRules(layout: BiomeMapLayout, rules: GuardedLootRules): BiomeMapLayout {
  const outerZones = layout.outerZones.map((zone) => {
    const effective = zone.guardians.map((g) => ({
      type: g.type,
      scaleMult: g.scaleMult * distanceDangerMultiplier(g.pos.x, g.pos.z, 'main', rules.dangerRings),
    }));
    return { ...zone, resourceNodes: scaleMinerals(rules, zone.resourceNodes), chestGold: goldFor(rules, guardianHp(rules, effective)) };
  });
  const caves = layout.caves.map((cave) => applyToCave(rules, cave, 1));
  const boatIslands = layout.boatIslands.map((isl) => {
    const guardians = isl.guardians.map((g) => ({ ...g, scaleMult: g.scaleMult * rules.islandGuardianMult }));
    return {
      ...isl,
      guardians,
      resourceNodes: scaleMinerals(rules, isl.resourceNodes),
      chests: splitAcrossChests(isl.chests, goldFor(rules, guardianHp(rules, guardians))),
      caves: isl.caves.map((cave) => applyToCave(rules, cave, rules.islandGuardianMult)),
    };
  });
  return { ...layout, outerZones, caves, boatIslands };
}
