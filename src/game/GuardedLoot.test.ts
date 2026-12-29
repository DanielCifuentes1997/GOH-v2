import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BIOME_ORDER,
  DIFFICULTIES,
  ENEMIES,
  GUARDED_CHEST_GOLD_PER_1000_HP,
  ISLAND_GUARDIAN_MULT,
  getBiomeMapLayout,
} from './config';
import { buildBiomeMapLayout } from './maps';
import { getDistanceDangerMultiplier } from './rules';
import type { EnemyType } from './types';

const normal = DIFFICULTIES.normal;

function receivedGoldPer1000Hp(baseGold: number, guardians: Array<{ type: EnemyType; scaleMult: number }>): number {
  const hp = guardians.reduce((sum, g) => sum + ENEMIES[g.type].maxHp * g.scaleMult * normal.enemyHpMult, 0);
  return (Math.round(baseGold * normal.killGoldMult) / hp) * 1000;
}

test('cada cofre protegido paga lo mismo por la vida de sus guardianes en todos los biomas', () => {
  for (const biome of BIOME_ORDER) {
    const layout = getBiomeMapLayout(biome);
    const rates: Array<[string, number]> = [];
    for (const z of layout.outerZones) {
      const effective = z.guardians.map((g) => ({
        type: g.type,
        scaleMult: g.scaleMult * getDistanceDangerMultiplier(g.pos.x, g.pos.z, 'main', biome),
      }));
      rates.push([z.name, receivedGoldPer1000Hp(z.chestGold, effective)]);
    }
    const sumChests = (chests: Array<{ gold: number }>) => chests.reduce((sum, c) => sum + c.gold, 0);
    for (const c of layout.caves) rates.push([c.name, receivedGoldPer1000Hp(sumChests(c.chests), c.monsters)]);
    for (const isl of layout.boatIslands) {
      rates.push([isl.name, receivedGoldPer1000Hp(sumChests(isl.chests), isl.guardians)]);
      for (const c of isl.caves) rates.push([c.name, receivedGoldPer1000Hp(sumChests(c.chests), c.monsters)]);
    }
    for (const [name, rate] of rates) {
      assert.ok(Math.abs(rate - GUARDED_CHEST_GOLD_PER_1000_HP) <= 2, `${biome} · ${name}: ${rate.toFixed(1)} por 1.000 de vida`);
    }
  }
});

test('los guardianes de las islas y de sus cuevas son más duros; los de la isla principal no cambian', () => {
  const raw = buildBiomeMapLayout('emerald');
  const layout = getBiomeMapLayout('emerald');
  layout.boatIslands.forEach((isl, i) => {
    isl.guardians.forEach((g, j) => assert.equal(g.scaleMult, raw.boatIslands[i].guardians[j].scaleMult * ISLAND_GUARDIAN_MULT));
    isl.caves.forEach((cave, k) =>
      cave.monsters.forEach((m, j) =>
        assert.equal(m.scaleMult, raw.boatIslands[i].caves[k].monsters[j].scaleMult * ISLAND_GUARDIAN_MULT),
      ),
    );
  });
  layout.caves.forEach((cave, k) => cave.monsters.forEach((m, j) => assert.equal(m.scaleMult, raw.caves[k].monsters[j].scaleMult)));
  layout.outerZones.forEach((z, k) => z.guardians.forEach((g, j) => assert.equal(g.scaleMult, raw.outerZones[k].guardians[j].scaleMult)));
});

test('un jefe paga más que una zona fácil y los cofres de un lugar conservan su proporción', () => {
  const layout = getBiomeMapLayout('emerald');
  const raw = buildBiomeMapLayout('emerald');
  const boss = layout.outerZones.filter((z) => z.tier === 'boss');
  const low = layout.outerZones.filter((z) => z.tier === 'low');
  assert.ok(Math.min(...boss.map((z) => z.chestGold)) > Math.max(...low.map((z) => z.chestGold)) * 5);
  const cave = layout.caves.find((c) => c.chests.length > 1)!;
  const rawCave = raw.caves.find((c) => c.id === cave.id)!;
  const ratio = cave.chests[0].gold / rawCave.chests[0].gold;
  cave.chests.forEach((c, i) => assert.ok(Math.abs(c.gold / rawCave.chests[i].gold - ratio) < 0.05));
});

test('el oro al alcance el primer día no compra un ejército completo', () => {
  for (const biome of BIOME_ORDER) {
    const layout = getBiomeMapLayout(biome);
    const minerals = layout.outerZones.flatMap((z) => z.resourceNodes).reduce((sum, n) => sum + n.hits * n.goldPerHit, 0);
    const chests = layout.outerZones.filter((z) => z.tier !== 'boss').reduce((sum, z) => sum + z.chestGold * normal.killGoldMult, 0);
    assert.ok(minerals < chests, `${biome}: minerales ${minerals}, cofres ${Math.round(chests)}`);
    assert.ok(layout.outerZones.every((z) => z.resourceNodes.every((n) => n.goldPerHit >= 1)));
  }
});
