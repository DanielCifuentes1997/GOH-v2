import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rollAttackPlan, samePlan, spreadWave, type AttackPlan } from './AttackPlan';
import { generateWaveDefinition } from './rules';

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test('desde el tercer día salen todas las formas de atacar: una ruta, dos o las tres', () => {
  const rng = seeded(7);
  const seen = new Set<string>();
  for (let i = 0; i < 600; i++) {
    const plan = rollAttackPlan(3, 5, null, rng);
    assert.ok(Math.abs(plan.reduce((sum, p) => sum + p.share, 0) - 1) < 1e-9);
    assert.equal(new Set(plan.map((p) => p.route)).size, plan.length, 'no repite ruta');
    seen.add([...plan.map((p) => p.route)].sort().join(''));
  }
  assert.deepEqual([...seen].sort(), ['0', '01', '012', '02', '1', '12', '2']);
});

test('los primeros días no se divide en más frentes que días lleva la campaña', () => {
  const rng = seeded(3);
  for (let i = 0; i < 200; i++) {
    assert.equal(rollAttackPlan(3, 1, null, rng).length, 1);
    assert.ok(rollAttackPlan(3, 2, null, rng).length <= 2);
  }
});

test('no repite el plan del día anterior', () => {
  const rng = seeded(11);
  let previous: AttackPlan | null = null;
  for (let i = 0; i < 400; i++) {
    const plan: AttackPlan = rollAttackPlan(3, 6, previous, rng);
    if (previous) assert.ok(!samePlan(plan, previous));
    previous = plan;
  }
});

test('repartir el ataque no suma ni quita tropas y respeta la proporción de cada ruta', () => {
  const rng = seeded(5);
  for (const biome of ['emerald', 'fjord', 'crater'] as const) {
    for (let night = 1; night <= 10; night++) {
      const { groups } = generateWaveDefinition(biome, night, false);
      const total = groups.reduce((n, g) => n + g.count, 0);
      const plan = rollAttackPlan(3, night, null, rng);
      const spread = spreadWave(groups, plan);
      for (const type of new Set(groups.map((g) => g.type))) {
        const count = (list: typeof groups) => list.filter((g) => g.type === type).reduce((n, g) => n + g.count, 0);
        assert.equal(count(spread), count(groups), `${biome} día ${night}: ${type}`);
      }
      for (const p of plan) {
        const here = spread.filter((g) => g.portalIndex === p.route).reduce((n, g) => n + g.count, 0);
        assert.ok(Math.abs(here - total * p.share) <= 1.01, `${biome} día ${night}: ruta ${p.route} lleva ${here} de ${total}`);
      }
    }
  }
});

test('el jefe va con el grueso', () => {
  const plan: AttackPlan = [{ route: 2, share: 0.6 }, { route: 1, share: 0.4 }];
  const boss = spreadWave([{ type: 'boss_golem', count: 1, portalIndex: 0, delayBetween: 1 }], plan);
  assert.deepEqual(boss.map((g) => g.portalIndex), [2]);
});
