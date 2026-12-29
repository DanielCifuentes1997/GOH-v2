import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BuildingSystem } from './BuildingSystem';
import { BIOMES, DEFAULT_SAVE_DATA, ENEMIES, getBiomeMapLayout } from './config';
import { createForge } from './Forge';
import { EnemyManager, troopsInBlast, type ActiveEnemy } from './EnemyManager';
import {
  finalStage,
  gapToBox,
  generateFinalWave,
  getEnemyLord,
  isAssaultOpen,
  shouldRetreat,
  structureDamage,
  structureMaxHp,
} from './FinalBattle';
import { WALL_TOP, battlementPost, blockClosedGates, clampOutsideFortress, courtyardPost, fortressGateOnWall, fortressGates, fortressStep, gateNormal, isInsideFortress, wallBetween } from './FortressArchers';
import { clampToPlayableIsland, generateWaveDefinition, getCampaignEnemyScale, groundHeightAt, sanitizeSavedActiveRun } from './rules';
import { resolveWallCollision } from './WallPlan';
import type { CombatAndFX } from './CombatAndFX';
import { fakeAudio as audio, fakeCombat, installCanvasStub } from './testing/browserStubs';
import type { BiomeId, Vec2, WaveDefinition } from './types';
import type { WorldPortal } from './WorldGenerator';

installCanvasStub();

// Los avisos en el suelo terminan de una vez, para que el pisotón del señor no quede a medias.
const combat = new Proxy(fakeCombat, {
  get: (target, key) => {
    if (key === 'spawnGroundRing') return (...args: unknown[]) => (args[6] as (() => void) | undefined)?.();
    // Los tiros llegan de una vez a donde apuntan.
    if (key === 'spawnProjectile') return (p: { targetPos: THREE.Vector3; onImpact?: (at: THREE.Vector3) => void }) => p.onImpact?.(p.targetPos);
    return Reflect.get(target, key);
  },
}) as CombatAndFX;

const BIOMES_TO_TEST: BiomeId[] = ['emerald', 'fjord', 'crater'];

const size = (w: WaveDefinition) => w.groups.reduce((n, g) => n + g.count, 0);

test('La fortaleza se puede atacar desde su día en adelante, y nunca en infinito', () => {
  for (const b of BIOMES_TO_TEST) {
    const day = BIOMES[b].nights;
    assert.equal(isAssaultOpen(b, day - 1, false), false);
    assert.equal(isAssaultOpen(b, day, false), true);
    assert.equal(isAssaultOpen(b, day + 30, false), true);
    assert.equal(isAssaultOpen(b, day + 30, true), false);
  }
});

test('El señor enemigo solo sale en la batalla final; el jefe del infinito sigue igual', () => {
  for (const b of BIOMES_TO_TEST) {
    const lord = getEnemyLord(b);
    for (let n = 1; n <= BIOMES[b].nights + 3; n++) {
      const w = generateWaveDefinition(b, n, false, 'normal');
      assert.equal(w.isBossNight, false);
      assert.ok(!w.groups.some((g) => g.type.startsWith('boss_')), `${b}: jefe suelto el día ${n}`);
    }
    const day = BIOMES[b].nights;
    const normal = generateWaveDefinition(b, day, false, 'normal');
    const final = generateFinalWave(b, day, 'normal');
    assert.equal(size(final), size(normal) + 1, `${b}: la batalla final es el ejército del día más su señor`);
    assert.deepEqual(final.groups.filter((g) => g.type === lord.type).map((g) => [g.count, g.portalIndex]), [[1, 0]]);
    const at = (p: number) => final.groups.filter((g) => g.portalIndex === p).reduce((s, g) => s + g.count, 0);
    assert.ok(at(0) >= size(final) * 0.65, `${b}: por el centro solo van ${at(0)} de ${size(final)}`);
    assert.ok(at(1) > 0 && at(2) > 0 && Math.abs(at(1) - at(2)) <= 1, `${b}: lados ${at(1)} y ${at(2)}`);
  }
  assert.ok(generateWaveDefinition('emerald', 5, true, 'normal').isBossNight);
});

test('Esperar para atacar endurece las batallas, pero con tope', () => {
  for (const b of BIOMES_TO_TEST) {
    const day = BIOMES[b].nights;
    assert.equal(size(generateWaveDefinition(b, day + 2, false, 'normal')), size(generateWaveDefinition(b, day + 40, false, 'normal')));
    assert.ok(size(generateWaveDefinition(b, day + 2, false, 'normal')) >= size(generateWaveDefinition(b, day, false, 'normal')));
    const onTime = getCampaignEnemyScale(b, day);
    assert.equal(getCampaignEnemyScale(b, day + 2), onTime);
    assert.ok(getCampaignEnemyScale(b, day + 3) > onTime);
    assert.equal(getCampaignEnemyScale(b, day + 40), onTime * 1.3);
  }
});

test('Etapas, retirada y daño a la piedra', () => {
  const lord = getEnemyLord('emerald');
  assert.equal(shouldRetreat(lord, 20, 8), false);
  assert.equal(shouldRetreat(lord, 20, 7), true);
  assert.equal(shouldRetreat(lord, 0, 0), false);
  assert.equal(finalStage({ castleDown: false, gateDown: false, retreated: false }), 'field');
  assert.equal(finalStage({ castleDown: false, gateDown: false, retreated: true }), 'siege');
  assert.equal(finalStage({ castleDown: false, gateDown: true, retreated: false }), 'breach');
  assert.equal(finalStage({ castleDown: true, gateDown: true, retreated: true }), 'won');
  assert.ok(structureDamage('gate', 100, 'ranged') < structureDamage('gate', 100, 'magic'));
  assert.ok(structureDamage('gate', 100, 'magic') < structureDamage('gate', 100, 'melee'));
  assert.ok(structureDamage('gate', 100, 'melee') < structureDamage('gate', 100, 'siege'));
  assert.equal(structureDamage('archer', 100, 'ranged'), 100);
  const g = gapToBox({ hx: 3, hz: 1 }, { x: 10, z: 10 }, 10, 15);
  assert.deepEqual([g.gap, g.x, g.z], [4, 10, 11]);
  assert.equal(gapToBox({ hx: 3, hz: 1 }, { x: 10, z: 10 }, 11, 10.5).gap, 0);
});

test('Fortaleza: con la puerta caída se entra y se sale por ella, y las otras siguen cerradas', () => {
  for (const b of BIOMES_TO_TEST) {
    const layout = getBiomeMapLayout(b);
    const f = layout.fortress!;
    const gates = fortressGates(layout);
    gates.forEach((g, i) => {
      const n = gateNormal(f, g);
      const at = (k: number): Vec2 => ({ x: f.pos.x + g.x + n.x * k, z: f.pos.z + g.z + n.z * k });
      const keep = { x: f.pos.x, z: f.pos.z };
      assert.ok(!isInsideFortress(f, at(3).x, at(3).z) && isInsideFortress(f, at(-3).x, at(-3).z));

      const closed = clampOutsideFortress(f, at(-3).x, at(-3).z, 0.5);
      assert.ok(!isInsideFortress(f, closed.x, closed.z), `${b}: la puerta ${i} cerrada deja pasar`);
      const others = gates.filter((_, j) => j !== i);
      assert.deepEqual(blockClosedGates(f, others, at(0).x, at(0).z, 0.5), at(0));
      const shut = blockClosedGates(f, [g], at(0.2).x, at(0.2).z, 0.5);
      assert.ok(Math.hypot(shut.x - at(0).x, shut.z - at(0).z) > 1.5, `${b}: la puerta ${i} en pie no frena`);

      // Desde el lado opuesto se rodea hasta la brecha; caminando paso a paso se llega adentro y se vuelve a salir.
      const walk = (from: Vec2, to: Vec2) => {
        const p = { ...from };
        for (let k = 0; k < 600; k++) {
          const s = fortressStep(f, [g], p, to);
          const d = Math.hypot(s.x - p.x, s.z - p.z);
          if (d < 0.3) break;
          const before = isInsideFortress(f, p.x, p.z);
          p.x += ((s.x - p.x) / d) * Math.min(0.4, d);
          p.z += ((s.z - p.z) / d) * Math.min(0.4, d);
          if (before !== isInsideFortress(f, p.x, p.z)) {
            assert.ok(Math.hypot(p.x - at(0).x, p.z - at(0).z) < 5, `${b}: cruza la muralla lejos de la brecha ${i}`);
          }
        }
        return p;
      };
      const inside = walk(at(20), keep);
      assert.ok(Math.hypot(inside.x - keep.x, inside.z - keep.z) < 1);
      // De lado se pone primero frente a la brecha: en línea recta cruzaría por la muralla.
      for (const side of [-40, 40]) {
        const p = walk({ x: at(12).x + n.z * side, z: at(12).z + n.x * side }, keep);
        assert.ok(Math.hypot(p.x - keep.x, p.z - keep.z) < 1);
      }
      const outside = walk(keep, at(20));
      assert.ok(Math.hypot(outside.x - at(20).x, outside.z - at(20).z) < 1);
    });
    for (let i = 0; i < 20; i++) {
      const p = courtyardPost(f, gates[0], i);
      assert.ok(isInsideFortress(f, p.x, p.z, -1), `${b}: el puesto ${i} del patio queda fuera`);
    }
  }
});

// Ejército real con las estructuras en su sitio y un héroe de mentira.
function finalScene(biome: BiomeId) {
  const layout = getBiomeMapLayout(biome);
  const f = layout.fortress!;
  const portals = layout.portals.map((p) => {
    const g = fortressGateOnWall(f, p.pos);
    const len = Math.hypot(g.x, g.z);
    return { ...p, spawnPos: { x: f.pos.x + g.x - (g.x / len) * 4, z: f.pos.z + g.z - (g.z / len) * 4 } };
  }) as unknown as WorldPortal[];
  const enemies = new EnemyManager(biome, portals, 'normal');
  const buildings = new BuildingSystem(biome);
  const gates = fortressGates(layout);
  enemies.startWave(generateFinalWave(biome, BIOMES[biome].nights, 'normal'), false, true);
  const gate = { x: f.pos.x + gates[0].x, z: f.pos.z + gates[0].z };
  enemies.setupFortress(
    f,
    gates,
    [
      { kind: 'gate', index: 0, name: 'Puerta', pos: gate, y: 0, box: { hx: 3.4, hz: 0.9 }, maxHp: structureMaxHp('gate', biome, 'normal') },
      { kind: 'castle', index: 0, name: 'Castillo', pos: { x: f.pos.x, z: f.pos.z - 3 }, y: 0, box: { hx: 7.6, hz: 5.8 }, maxHp: structureMaxHp('castle', biome, 'normal') },
      { kind: 'archer', index: 0, name: 'Arquero', pos: { x: gate.x + 9, z: gate.z }, y: 4.8, box: null, maxHp: structureMaxHp('archer', biome, 'normal') },
    ],
    getEnemyLord(biome).reserve,
  );
  const hero = { pos: new THREE.Vector3(0, 0, 500), alive: false, hits: 0, isAlive: () => hero.alive, takeDamage: () => void hero.hits++ };
  const camera = new THREE.PerspectiveCamera();
  let now = 0;
  const run = (seconds: number, until?: () => boolean) => {
    for (const end = now + seconds; now < end && !until?.(); now += 0.05) {
      enemies.update(
        0.05, now, true, 'main', camera, buildings, hero, combat, audio,
        (x, z) => groundHeightAt(x, z, biome),
        (x, z, pad) => clampToPlayableIsland(x, z, biome, Math.abs(pad)),
        () => {},
      );
    }
    return now;
  };
  const killed: ActiveEnemy[] = [];
  const hit = (e: ActiveEnemy, dmg: number, source: 'melee' | 'siege' = 'melee') =>
    enemies.applyDamage(e, dmg, false, new THREE.Vector3(1, 0, 0), 9, combat, audio, camera, 1, 1, (k) => killed.push(k), 0.2, 5, source);
  return { enemies, f, gates, gate, hero, run, hit, killed };
}

test('El ejército del señor viene marchando desde su fortaleza, sin aparecer a la vista, y se forma antes de avanzar', () => {
  for (const biome of BIOMES_TO_TEST) {
    const s = finalScene(biome);
    // El jugador espera en el centro del campo de batalla.
    const muster = getBiomeMapLayout(biome).portals[0].waypoints[getBiomeMapLayout(biome).portals[0].musterIndex!];
    s.hero.pos.set(muster.x, 0, muster.z);
    s.run(0.2);
    const main = s.enemies.enemies.filter((e) => e.mainForce);
    assert.equal(main.length, s.enemies.mainForceCount(), 'alguno del centro sigue en la fortaleza');
    for (const e of main) {
      const d = Math.hypot(e.pos.x - muster.x, e.pos.z - muster.z);
      assert.ok(d > 80, `${biome}: ${e.name} aparece a ${d.toFixed(0)} m del jugador`);
      assert.ok(!isInsideFortress(s.f, e.pos.x, e.pos.z), `${biome}: ${e.name} empieza dentro`);
    }
    const took = s.run(60, () => main.every((e) => e.formed));
    assert.ok(main.every((e) => e.formed), `${biome}: no se formaron en ${took.toFixed(0)} s`);
    assert.ok(took < 40, `${biome}: tardan ${took.toFixed(0)} s en formarse`);
    let freed = 0;
    main[0].rig.root.traverse((o) => (o as THREE.Mesh).geometry?.addEventListener('dispose', () => freed++));
    s.enemies.clearNightEnemies();
    assert.ok(freed > 0);
  }
});

test('Si el jugador ya está frente a la fortaleza, el ejército sale por la puerta y no de la nada', () => {
  const s = finalScene('emerald');
  s.hero.pos.set(s.gate.x + 8, 0, s.gate.z + 40);
  s.run(0.1);
  const main = () => s.enemies.enemies.filter((e) => e.mainForce);
  assert.ok(main().length > 0 && main().every((e) => isInsideFortress(s.f, e.pos.x, e.pos.z)));
  s.run(20);
  assert.equal(main().length, s.enemies.mainForceCount());
  assert.ok(main().every((e) => !isInsideFortress(s.f, e.pos.x, e.pos.z)), 'alguno se quedó adentro');
});

test('La muralla enemiga cubre en los dos sentidos salvo por la brecha', () => {
  for (const b of BIOMES_TO_TEST) {
    const layout = getBiomeMapLayout(b);
    const f = layout.fortress!;
    fortressGates(layout).forEach((g) => {
      const n = gateNormal(f, g);
      const at = (out: number, side = 0): Vec2 => ({ x: f.pos.x + g.x + n.x * out + n.z * side, z: f.pos.z + g.z + n.z * out + n.x * side });
      assert.equal(wallBetween(f, [], at(3), at(-3), 9), true);
      assert.equal(wallBetween(f, [], at(3), at(6), 9), false);
      assert.equal(wallBetween(f, [g], at(3), at(-3), 9), false);
      assert.equal(wallBetween(f, [g], at(-3), at(3), 9), false);
      const far = isInsideFortress(f, at(-3, 14).x, at(-3, 14).z) ? 14 : -14;
      assert.equal(wallBetween(f, [g], at(3, far), at(-3, far), 9), true);
      const seen = new Set<string>();
      for (let i = 0; i < 6; i++) {
        const p = battlementPost(f, g, i);
        assert.ok(isInsideFortress(f, p.foot.x, p.foot.z, -1));
        assert.ok(isInsideFortress(f, p.top.x, p.top.z, 0.01) && !isInsideFortress(f, p.top.x, p.top.z, -0.5));
        seen.add(`${p.top.x.toFixed(1)},${p.top.z.toFixed(1)}`);
      }
      assert.ok(seen.size >= 5);
    });
  }
});

test('Con la puerta en pie, los refugiados la defienden: tiradores en la muralla y el resto detrás', () => {
  for (const biome of BIOMES_TO_TEST) {
    const s = finalScene(biome);
    s.run(1);
    for (const e of s.enemies.enemies) if (e.alive && e.mainForce && !e.isBoss && ENEMIES[e.type].role !== 'ranged') s.hit(e, 999999);
    s.enemies.orderRetreat();
    s.run(120, () => !s.enemies.enemies.some((e) => e.alive && e.retreating));
    const lord = s.enemies.enemies.find((e) => e.alive && e.isBoss)!;
    // El jugador, pegado a la muralla junto a la puerta.
    const layout = getBiomeMapLayout(biome);
    const g = fortressGates(layout)[0];
    const n = gateNormal(s.f, g);
    s.hero.alive = true;
    s.hero.pos.set(s.f.pos.x + g.x + n.x * 2 + n.z * 7, 0, s.f.pos.z + g.z + n.z * 2 + n.x * 7);
    s.run(15);
    const up = s.enemies.enemies.filter((e) => e.alive && e.onBattlement);
    assert.ok(up.length >= 1, `${biome}: nadie sube a la muralla`);
    for (const e of up) {
      assert.ok(e.pos.y >= groundHeightAt(e.pos.x, e.pos.z, biome) + WALL_TOP - 0.01);
      assert.equal(s.enemies.isCovered(e, s.hero.pos.x, s.hero.pos.z), false);
    }
    assert.ok(s.hero.hits > 0, `${biome}: nadie le dispara a quien asedia`);
    assert.ok(s.enemies.isCovered(lord, s.hero.pos.x, s.hero.pos.z), `${biome}: se puede matar al señor a través de la muralla`);
    s.enemies.openFortressGate(0);
    assert.ok(!s.enemies.enemies.some((e) => e.onBattlement), 'siguen arriba con la puerta caída');
    // Frente a la brecha, pero afuera: salen por él.
    s.hero.pos.set(s.f.pos.x + g.x + n.x * 20, 0, s.f.pos.z + g.z + n.z * 20);
    const lordHome = lord.pos.clone();
    s.run(4);
    assert.ok(lord.pos.distanceTo(lordHome) > 4 || s.hero.pos.distanceTo(lord.pos) < 6, `${biome}: el señor se queda quieto`);
  }
});

test('Al retirarse, una retaguardia se queda frenando y los alcanzados devuelven el golpe', () => {
  const s = finalScene('emerald');
  s.run(0.2);
  s.run(60, () => s.enemies.enemies.filter((e) => e.mainForce).every((e) => e.formed));
  const main = s.enemies.enemies.filter((e) => e.alive && e.mainForce);
  const fleeing = s.enemies.orderRetreat({ x: 0, z: 0 });
  const rear = main.filter((e) => !e.retreating);
  assert.equal(rear.length + fleeing, main.length);
  assert.ok(rear.length >= 3 && rear.length < fleeing, `${rear.length} se quedan y ${fleeing} huyen`);
  assert.ok(rear.every((e) => !e.isBoss));
  const runner = main.find((e) => e.isBoss)!;
  s.hero.alive = true;
  for (const e of s.enemies.enemies) if (e !== runner && e.alive && e.mainForce) s.hit(e, 999999);
  for (let i = 0; i < 40; i++) {
    s.hero.pos.set(runner.pos.x + 1, 0, runner.pos.z + 1);
    s.run(0.1);
  }
  assert.ok(runner.retreating && s.hero.hits > 0, 'el que huye no se defiende');
});

// Una tropa sola en el castillo del jugador, con muralla y la puerta en el lado contrario de la ruta.
for (const biome of BIOMES_TO_TEST) {
  test(`${BIOMES[biome].name}: las tropas llamadas desde el castillo llegan a la fortaleza y atacan el castillo enemigo`, () => {
    const s = finalScene(biome);
    s.enemies.clearNightEnemies();
    s.enemies.enemies.length = 0;
    s.enemies.startWave({ ...generateFinalWave(biome, BIOMES[biome].nights, 'normal'), groups: [] }, false, true);
    const layout = getBiomeMapLayout(biome);
    const gates = fortressGates(layout);
    s.enemies.setupFortress(
      s.f,
      gates,
      [
        ...gates.map((g, index) => ({ kind: 'gate' as const, index, name: 'Puerta', pos: { x: s.f.pos.x + g.x, z: s.f.pos.z + g.z }, y: 0, box: { hx: 3.4, hz: 0.9 }, maxHp: 9999 })),
        { kind: 'castle' as const, index: 0, name: 'Castillo', pos: { x: s.f.pos.x, z: s.f.pos.z - 3 }, y: 0, box: { hx: 7.6, hz: 5.8 }, maxHp: 99999 },
      ],
      [],
    );
    s.enemies.removeStructure(s.enemies.getStructures('gate')[0]);
    s.enemies.openFortressGate(0);

    const b = new BuildingSystem(biome);
    b.phase4Mods.extraSupplies = 100;
    const slot = b.placeNewFoundation(12, 0, combat, audio, true);
    b.buildOrUpgrade(slot.id, 'stables', 99999, 'normal', combat, audio, true);
    const ring = Array.from({ length: 80 }, (_, i) => {
      const a = Math.PI / 2 + ((i + 1) / 80) * Math.PI * 2 * 0.995;
      return { x: Math.cos(a) * 34, z: Math.sin(a) * 34 };
    });
    b.wall.build({ x: 0, z: 34 }, ring);
    assert.ok(b.wall.hasWall());
    const troops = b.getAllAliveSoldiers();
    assert.ok(troops.length >= 1);
    for (const t of troops) {
      t.isExpedition = true;
      b.squadDesiredByType[t.unitType] = 99;
    }
    b.marchRoute = [...layout.portals[0].waypoints].reverse();
    b.fortressPass = (from, to) => fortressStep(s.f, [gates[0]], from, to);
    b.fortressCover = { covered: (e, x, z) => s.enemies.isCovered(e, x, z), breached: () => s.enemies.isFortressBreached() };
    const n = gateNormal(s.f, gates[0]);
    const hero = new THREE.Vector3(s.f.pos.x + gates[0].x - n.x * 6, 0, s.f.pos.z + gates[0].z - n.z * 6);
    b.setSquadOrder('follow', hero, 'main', () => 0);
    const hits = new Map<string, number>();
    const forge = createForge(DEFAULT_SAVE_DATA.weaponsUnlocked);
    const clamp = (x: number, z: number, pad: number) => {
      const p = clampToPlayableIsland(x, z, biome, pad);
      const w = resolveWallCollision(p.x, p.z, pad, b.wall.segments, true);
      return blockClosedGates(s.f, gates.slice(1), w.x, w.z, pad);
    };
    let arrived = -1;
    for (let t = 0; t < 200 && !hits.has('castle'); t += 0.05) {
      b.update(0.05, t, 'night', 1, 'main', hero, false, s.enemies.enemies, combat, audio, forge, () => 0, clamp, (e) => hits.set(e.structure ?? 'otro', 1));
      if (arrived < 0 && troops.every((q) => q.pos.distanceTo(hero) < 25)) arrived = t;
    }
    const where = troops.map((q) => `(${q.pos.x.toFixed(0)},${q.pos.z.toFixed(0)})`).join(' ');
    assert.ok(hits.has('castle'), `no atacan el castillo; están en ${where}, golpean ${[...hits.keys()].join()}`);
    assert.ok(!hits.has('gate'), 'se van a golpear otra puerta');
  });
}

test('Una bomba golpea a lo sumo a las 6 tropas más cercanas', () => {
  const troops = Array.from({ length: 15 }, (_, i) => ({ alive: i !== 0, pos: { x: i * 0.2, z: 0 } }));
  assert.deepEqual(troopsInBlast(troops, { x: 0, z: 0 }, 3.5).map((t) => t.pos.x), [1, 2, 3, 4, 5, 6].map((i) => i * 0.2));
  assert.equal(troopsInBlast(troops, { x: 0, z: 0 }, 0.5).length, 2);
});

test('En la batalla final cada tropa pelea con el enemigo que tiene cerca y guarda su espacio', () => {
  const b = new BuildingSystem('emerald');
  b.phase4Mods.extraSupplies = 100;
  for (let i = 0; i < 4; i++) {
    const slot = b.placeNewFoundation(12 + i * 6, 0, combat, audio, true);
    b.buildOrUpgrade(slot.id, 'barracks', 99999, 'normal', combat, audio, true);
  }
  for (const s of b.getAllAliveSoldiers()) {
    s.isExpedition = true;
    b.squadDesiredByType[s.unitType] = 99;
    s.pos.set(0, 0, -150);
  }
  b.marchRoute = [{ x: 0, z: 0 }, { x: 0, z: -300 }];
  const foe = (id: number, x: number) =>
    ({ id, alive: true, pos: new THREE.Vector3(x, 0, -162), radius: 0.8, isFlying: false, locationKey: 'main', type: 'orc', box: null, structure: null, rig: { root: new THREE.Group() } }) as unknown as ActiveEnemy;
  const foes = [foe(1, -9), foe(2, 0), foe(3, 9)];
  const troops = b.getAllAliveSoldiers();
  troops.forEach((s, i) => (s.pos.x = (i % 3 - 1) * 9));
  const hitBy = new Map<number, number>();
  const forge = createForge(DEFAULT_SAVE_DATA.weaponsUnlocked);
  for (let t = 0; t < 4; t += 0.05) {
    b.update(0.05, t, 'night', 1, 'main', new THREE.Vector3(0, 0, -150), false, foes, combat, audio, forge, () => 0, (x, z) => ({ x, z }), (e) => hitBy.set(e.id, (hitBy.get(e.id) ?? 0) + 1));
  }
  assert.equal(hitBy.size, 3, `solo golpean a ${hitBy.size} de 3 enemigos`);
  for (let i = 0; i < troops.length; i++) {
    for (let j = i + 1; j < troops.length; j++) {
      const d = Math.hypot(troops[i].pos.x - troops[j].pos.x, troops[i].pos.z - troops[j].pos.z);
      assert.ok(d > 0.8, `dos tropas quedan a ${d.toFixed(2)} m`);
    }
  }
});

test('Las estructuras no cuentan como ejército, no se mueven y se destruyen a golpes', () => {
  const s = finalScene('emerald');
  const reserve = getEnemyLord('emerald').reserve.length;
  assert.equal(s.enemies.getRemainingNightEnemies(), size(generateFinalWave('emerald', BIOMES.emerald.nights, 'normal')) + reserve);
  s.run(3);
  const gate = s.enemies.getStructures('gate')[0];
  const before = gate.pos.clone();
  s.hit(gate, 100, 'siege');
  assert.equal(gate.hp, gate.maxHp - structureDamage('gate', 100, 'siege'));
  s.run(1);
  assert.equal(gate.pos.distanceTo(before), 0);
  s.hit(gate, 999999);
  assert.equal(s.killed[0], gate);
  assert.equal(s.enemies.getStructures('gate').filter((e) => e.alive).length, 0);
  s.enemies.clearNightEnemies();
  assert.equal(s.enemies.enemies.filter((e) => !e.isWildGuardian).length, 0);
});

for (const biome of BIOMES_TO_TEST) {
  test(`${BIOMES[biome].name}: los vencidos se refugian en el patio y salen de nuevo si los dejan`, () => {
    const s = finalScene(biome);
    const f = s.f;
    // Ya en marcha y lejos de la fortaleza, cae buena parte del ejército del centro.
    s.run(150, () => s.enemies.enemies.some((e) => e.mainForce && e.isBoss && e.formed));
    const main = s.enemies.enemies.filter((e) => e.alive && e.mainForce);
    const total = s.enemies.mainForceCount();
    const lord = main.find((e) => e.isBoss)!;
    assert.ok(lord, 'el señor va con el grueso');
    for (const e of main.filter((x) => x !== lord).slice(0, Math.ceil(total * 0.65))) s.hit(e, 999999);
    assert.ok(shouldRetreat(getEnemyLord(biome), total, s.enemies.mainForceCount()));
    const fleeing = s.enemies.orderRetreat();
    assert.ok(fleeing > 0);
    const took = s.run(120, () => !s.enemies.enemies.some((e) => e.alive && e.retreating));
    const sheltered = s.enemies.enemies.filter((e) => e.alive && e.mainForce);
    assert.equal(sheltered.length, fleeing);
    for (const e of sheltered) assert.ok(e.guard && isInsideFortress(f, e.pos.x, e.pos.z, 1), `${e.name} quedó afuera a los ${took.toFixed(0)} s`);

    // Con la puerta cerrada no persiguen a quien está lejos; con la brecha abierta pelean con quien entra.
    s.hero.alive = true;
    s.hero.pos.set(s.f.pos.x, 0, s.f.pos.z + 90);
    s.run(6);
    assert.equal(s.hero.hits, 0);
    s.hero.pos.set(s.f.pos.x, 0, s.f.pos.z + 4);
    s.enemies.openFortressGate(0);
    s.run(8);
    assert.ok(s.hero.hits > 0, 'la guardia del patio no pelea');

    s.hero.alive = false;
    assert.equal(s.enemies.orderSally(), fleeing);
    s.run(100, () => sheltered.every((e) => Math.hypot(e.pos.x, e.pos.z) < 60));
    for (const e of sheltered) assert.ok(!isInsideFortress(f, e.pos.x, e.pos.z, 20), `${e.name} no volvió a salir`);
    assert.equal(s.enemies.orderSally(), 0);
  });
}

test('Al continuar una partida se conserva si la batalla era de día y la formación', () => {
  const run = (extra: object) => sanitizeSavedActiveRun({ biomeId: 'emerald', night: 3, ...extra })!;
  assert.equal(run({ battleAtNight: false }).battleAtNight, false);
  assert.equal(run({ battleAtNight: true }).battleAtNight, true);
  assert.equal(run({}).battleAtNight, true);
  assert.equal(run({ squadFormation: 'wedge' }).squadFormation, 'wedge');
  assert.equal(run({ squadFormation: 'otra' }).squadFormation, 'block');
});
