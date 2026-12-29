import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { ARMY, buildFormation, pointAlongPath, progressAlongPath, slotPosition } from './ArmyFormation';
import { spreadWave, type AttackPlan } from './AttackPlan';
import { BuildingSystem } from './BuildingSystem';
import { BIOMES, ENEMIES, getBiomeMapLayout } from './config';
import { EnemyManager } from './EnemyManager';
import { clampOutsideFortress, distanceToFortress, fortressGateOnWall } from './FortressArchers';
import { getWorldShape } from './maps';
import { isOnLand, lavaDistance, bridgeAt, channelDistance } from './maps/worldShape';
import { clampToPlayableIsland, generateWaveDefinition, groundHeightAt } from './rules';
import { fakeAudio as audio, fakeCombat as combat, installCanvasStub } from './testing/browserStubs';
import type { BiomeId, EnemyType } from './types';
import type { WorldPortal } from './WorldGenerator';

installCanvasStub();
const BIOMES_TO_TEST: BiomeId[] = ['emerald', 'fjord', 'crater'];

test('Formación: los escudos adelante, los que disparan atrás, el jefe en el centro y nadie comparte puesto', () => {
  const types: EnemyType[] = ['mage', 'orc', 'shieldbearer', 'shaman', 'crossbowman', 'orc', 'shieldbearer', 'boss_golem', 'orc'];
  const units = types.map((type, key) => ({ key, type }));
  const slots = buildFormation(units);
  assert.equal(slots.size, units.length);
  const backOf = (t: EnemyType) => units.filter((u) => u.type === t).map((u) => slots.get(u.key)!.back);
  assert.ok(Math.max(...backOf('shieldbearer')) <= Math.min(...backOf('mage'), ...backOf('shaman'), ...backOf('crossbowman')));
  assert.equal(slots.get(7)!.side, 0);
  const all = [...slots.values()];
  all.forEach((a, i) => {
    for (const b of all.slice(i + 1)) assert.ok(Math.hypot(a.side - b.side, a.back - b.back) > 2.4, 'dos soldados en el mismo puesto');
  });
});

test('Ruta: avanzar y medir lo avanzado coinciden, y los puestos quedan detrás del guía', () => {
  const path = [{ x: 0, z: 0 }, { x: 0, z: 50 }, { x: 40, z: 50 }];
  for (const s of [0, 20, 49, 70]) {
    const p = pointAlongPath(path, s);
    assert.ok(Math.abs(progressAlongPath(path, p.x, p.z) - s) < 0.01);
  }
  const back = slotPosition(pointAlongPath(path, 30), { side: 0, back: 10 });
  assert.deepEqual([Math.round(back.x), Math.round(back.z)], [0, 20]);
});

test('Punto de reunión: fuera de la marcha rápida, en tierra firme y lejos de los campamentos, en los tres mapas', () => {
  for (const biome of BIOMES_TO_TEST) {
    const layout = getBiomeMapLayout(biome);
    const shape = getWorldShape(biome)!;
    for (const r of layout.portals) {
      const m = r.waypoints[r.musterIndex!];
      assert.ok(m, `${biome} ${r.id}: sin punto de reunión`);
      const zone = shape.fastMarch!;
      assert.ok(Math.hypot(m.x - zone.x, m.z - zone.z) > zone.radius, `${biome} ${r.id}: se forma dentro de la marcha rápida`);
      assert.ok(Math.hypot(m.x, m.z) > 130, `${biome} ${r.id}: se forma muy cerca del castillo`);
      const guide = pointAlongPath(r.waypoints.slice(r.musterIndex!), 0);
      for (let row = 0; row < 4; row++) {
        for (const side of [-3, 0, 3]) {
          const p = slotPosition(guide, { side: side * ARMY.colSpacing, back: row * ARMY.rowSpacing });
          assert.ok(isOnLand(shape, p.x, p.z, shape.playableInset), `${biome} ${r.id}: un puesto cae en el mar`);
          assert.ok(lavaDistance(shape, p.x, p.z) > 2 && channelDistance(shape, p.x, p.z) > 2, `${biome} ${r.id}: un puesto cae en agua o lava`);
          for (const c of layout.outerZones) assert.ok(Math.hypot(c.center.x - p.x, c.center.z - p.z) > 16, `${biome} ${r.id}: se forma encima de ${c.name}`);
        }
      }
    }
  }
});

// Noche completa sin héroe ni defensas: se sigue a cada ejército desde la puerta hasta el castillo.
function simulateNight(biome: BiomeId, night: number, options: { hurtAt?: number; limit?: number; plan?: AttackPlan } = {}) {
  const layout = getBiomeMapLayout(biome);
  const f = layout.fortress!;
  const shape = getWorldShape(biome)!;
  const portals = layout.portals.map((p) => {
    const g = fortressGateOnWall(f, p.pos);
    const len = Math.hypot(g.x, g.z);
    return { ...p, spawnPos: { x: f.pos.x + g.x - (g.x / len) * 4, z: f.pos.z + g.z - (g.z / len) * 4 } };
  }) as unknown as WorldPortal[];
  const enemies = new EnemyManager(biome, portals, 'normal');
  const buildings = new BuildingSystem(biome);
  const wave = generateWaveDefinition(biome, night, false);
  enemies.startWave(options.plan ? { ...wave, groups: spreadWave(wave.groups, options.plan) } : wave, false);
  const total = enemies.getRemainingNightEnemies();
  const advances: number[] = [];
  let now = 0;
  enemies.onArmyAdvance = () => advances.push(now);
  const hero = { pos: new THREE.Vector3(0, 0, 500), isAlive: () => false, takeDamage: () => {} };
  const camera = new THREE.PerspectiveCamera();
  const groundY = (x: number, z: number) => groundHeightAt(x, z, biome);
  const clamp = (x: number, z: number, pad: number) => clampToPlayableIsland(x, z, biome, Math.abs(pad));
  const arrivals = new Map<number, number>();
  // Segundo en que asoma el primero de cada frente a 60 m del castillo.
  const fronts = new Map<number, number>();
  const spreads: number[] = [];
  let hurt = false;
  let minLava = Infinity;
  const dt = 0.05;
  for (; now < (options.limit ?? 260) && arrivals.size < total; now += dt) {
    enemies.update(dt, now, true, 'main', camera, buildings, hero, combat, audio, groundY, clamp, () => {});
    for (const e of enemies.enemies) {
      if (!arrivals.has(e.id) && Math.hypot(e.pos.x, e.pos.z) < 40) arrivals.set(e.id, now);
      const front = portals.findIndex((p) => p.waypoints === e.waypoints);
      if (front >= 0 && !fronts.has(front) && Math.hypot(e.pos.x, e.pos.z) < 60) fronts.set(front, now);
      if (!bridgeAt(shape, e.pos.x, e.pos.z, 1)) minLava = Math.min(minLava, lavaDistance(shape, e.pos.x, e.pos.z));
    }
    if (options.hurtAt !== undefined && !hurt) {
      const e = enemies.enemies.find((x) => x.formed);
      if (e) {
        hurt = true;
        enemies.applyDamage(e, 1, false, null, 0, combat, audio, camera, 1, 1, () => {});
      }
    }
    const marching = enemies.enemies.filter((e) => e.army?.state === 'march');
    if (marching.length > 3 && Math.round(now / dt) % 20 === 0) {
      const byArmy = new Map<object, typeof marching>();
      for (const e of marching) byArmy.set(e.army!, [...(byArmy.get(e.army!) ?? []), e]);
      for (const group of byArmy.values()) {
        const cx = group.reduce((s, e) => s + e.pos.x, 0) / group.length;
        const cz = group.reduce((s, e) => s + e.pos.z, 0) / group.length;
        spreads.push(Math.max(...group.map((e) => Math.hypot(e.pos.x - cx, e.pos.z - cz))));
      }
    }
  }
  return { total, arrivals, fronts, advances, spreads, minLava, duration: now, enemies };
}

for (const biome of BIOMES_TO_TEST) {
  test(`${BIOMES[biome].name}: la noche 3 llega completa y en bloque al castillo`, () => {
    const r = simulateNight(biome, 3);
    assert.equal(r.arrivals.size, r.total, `llegaron ${r.arrivals.size} de ${r.total} en ${r.duration.toFixed(0)} s`);
    assert.ok(r.advances.length >= 2, `solo ${r.advances.length} ejércitos`);
    assert.ok(Math.max(...r.spreads) < 26, `el ejército se estira hasta ${Math.max(...r.spreads).toFixed(0)} m del centro`);
    assert.ok(r.minLava > 0, 'un enemigo pisa la lava');
  });
}

for (const biome of BIOMES_TO_TEST) {
  for (const night of [3, 8]) {
    test(`${BIOMES[biome].name}: el día ${night} los tres frentes llegan a la vez`, () => {
      const r = simulateNight(biome, night, { limit: 330 });
      const times = [...r.fronts.values()];
      const text = [...r.fronts].map(([i, t]) => `frente ${i}: ${t.toFixed(1)} s`).join(', ');
      if (process.env.MEDIR) console.log(biome, night, text);
      assert.equal(times.length, 3, text);
      assert.ok(Math.max(...times) - Math.min(...times) < 5, text);
    });
  }
}

// Todo por un solo lado, o repartido solo por los flancos.
const ONE_SIDED: AttackPlan[] = [
  [{ route: 1, share: 1 }],
  [{ route: 2, share: 1 }],
  [{ route: 2, share: 0.6 }, { route: 1, share: 0.4 }],
];
for (const biome of BIOMES_TO_TEST) {
  for (const plan of ONE_SIDED) {
    const routes = plan.map((p) => p.route);
    test(`${BIOMES[biome].name}: el ataque del día 6 por ${routes.join(' y ')} llega completo y solo por ahí`, () => {
      const r = simulateNight(biome, 6, { limit: 330, plan });
      assert.equal(r.arrivals.size, r.total, `llegaron ${r.arrivals.size} de ${r.total}`);
      assert.deepEqual([...r.fronts.keys()].sort(), [...routes].sort());
      const times = [...r.fronts.values()];
      if (process.env.MEDIR) console.log(biome, routes, times.map((t) => t.toFixed(1)), 'último', Math.max(...r.arrivals.values()).toFixed(1));
      assert.ok(Math.max(...times) - Math.min(...times) < 5);
      assert.ok(r.minLava > 0, 'un enemigo pisa la lava');
    });
  }
}

test('Si atacan a un frente, los demás dejan de esperar y también salen', () => {
  const calm = simulateNight('emerald', 8);
  const hurt = simulateNight('emerald', 8, { hurtAt: 0 });
  assert.equal(hurt.advances.length, 3);
  assert.ok(Math.max(...hurt.advances) < Math.max(...calm.advances), `${hurt.advances} contra ${calm.advances}`);
});

test('Si atacan al ejército mientras se forma, sale de una vez', () => {
  const calm = simulateNight('crater', 1);
  const hurt = simulateNight('crater', 1, { hurtAt: 0 });
  assert.ok(hurt.advances[0] < calm.advances[0] - 2, `salió a los ${hurt.advances[0]} s y en calma a los ${calm.advances[0]} s`);
  assert.equal(hurt.arrivals.size, hurt.total, 'los que venían atrás también llegan');
});

test('Los refuerzos del jefe siguen desde donde va el jefe y no vuelven a la fortaleza', () => {
  const layout = getBiomeMapLayout('emerald');
  const enemies = new EnemyManager('emerald', layout.portals as unknown as WorldPortal[], 'normal');
  const type = BIOMES.emerald.bossType;
  assert.ok(ENEMIES[type].isBoss);
  const wave = generateWaveDefinition('emerald', BIOMES.emerald.nights, false);
  enemies.startWave({ ...wave, groups: [{ type, count: 1, portalIndex: 0, delayBetween: 1 }] }, false);
  const hero = { pos: new THREE.Vector3(0, 0, 500), isAlive: () => false, takeDamage: () => {} };
  const camera = new THREE.PerspectiveCamera();
  const step = (t: number) =>
    enemies.update(0.05, t, true, 'main', camera, new BuildingSystem('emerald'), hero, combat, audio, () => 0, (x, z) => ({ x, z }), () => {});
  for (let t = 0; t < 1; t += 0.05) step(t);
  const boss = enemies.enemies[0];
  boss.army = null;
  boss.waypointIndex = 4;
  boss.pos.set(-60, 0, -60);
  boss.hp = boss.maxHp * 0.5;
  step(2);
  const minions = enemies.enemies.filter((e) => !e.isBoss);
  assert.ok(minions.length > 0);
  for (const m of minions) assert.equal(m.waypointIndex, 4);
});

test('Fortaleza cerrada: el héroe no entra por ningún lado, ni por las puertas', () => {
  for (const biome of BIOMES_TO_TEST) {
    const f = getBiomeMapLayout(biome).fortress!;
    for (let x = -30; x <= 30; x += 1.5) {
      for (let z = -24; z <= 24; z += 1.5) {
        const p = clampOutsideFortress(f, f.pos.x + x, f.pos.z + z, 0.7);
        assert.ok(distanceToFortress(f, p.x, p.z) > 1, `${biome}: se puede estar dentro en ${x}, ${z}`);
      }
    }
    const far = clampOutsideFortress(f, f.pos.x + 60, f.pos.z, 0.7);
    assert.deepEqual(far, { x: f.pos.x + 60, z: f.pos.z });
  }
});
