import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BuildingSystem } from './BuildingSystem';
import { EnemyManager } from './EnemyManager';
import { BOSS_LEAP, clampLeapLanding, groundHeightAt, predictLeapTarget, shouldBossLeap } from './rules';
import { fakeAudio as audio, fakeCombat as combat, installCanvasStub } from './testing/browserStubs';
import type { OuterZoneLayout, Vec2 } from './types';
import type { WorldPortal } from './WorldGenerator';

installCanvasStub();

const HOME = { x: 100, z: 0 };
const HERO_SPEED = 11.4;

// Un jefe de cofre solo en su zona y un héroe que se mueve según `move` (velocidad en m/s por instante).
function duel(heroStart: Vec2, seconds: number, move: (t: number) => Vec2, leapReadyAt = 0.6) {
  const enemies = new EnemyManager('emerald', [{ pos: new THREE.Vector3(), waypoints: [] } as unknown as WorldPortal], 'normal');
  const zone = {
    id: 'z',
    name: 'Prueba',
    tier: 'boss',
    guardians: [{ type: 'boss_golem', pos: HOME, scaleMult: 1 }],
  } as unknown as OuterZoneLayout;
  enemies.spawnWildGuardians([zone]);
  const boss = enemies.enemies[0];
  boss.bossLeapCooldown = leapReadyAt;
  boss.bossStompCooldown = 99;
  boss.attackTimer = 99;

  const hits: number[] = [];
  const hero = {
    pos: new THREE.Vector3(heroStart.x, 0, heroStart.z),
    isAlive: () => true,
    takeDamage: (n: number) => hits.push(n),
  };
  const buildings = new BuildingSystem('emerald');
  const camera = new THREE.PerspectiveCamera();
  const groundY = (x: number, z: number) => groundHeightAt(x, z, 'emerald');
  const dt = 0.05;
  let leaps = 0;
  for (let t = 0; t < seconds; t += dt) {
    const v = move(t);
    hero.pos.x += v.x * dt;
    hero.pos.z += v.z * dt;
    const wasLeaping = boss.bossLeap !== null;
    enemies.update(dt, t, false, 'main', camera, buildings, hero, combat, audio, groundY, (x, z) => ({ x, z }), () => {});
    if (!wasLeaping && boss.bossLeap) leaps++;
  }
  const leapDamage = Math.round(boss.damage * BOSS_LEAP.damageMult);
  return { boss, hero, leaps, leapHits: hits.filter((n) => n === leapDamage).length };
}

test('reglas del salto: distancia, punto previsto con tope y aterrizaje dentro de la zona', () => {
  assert.equal(shouldBossLeap(15, 0, true), true);
  assert.equal(shouldBossLeap(5, 0, true), false, 'cerca usa el pisotón, no el salto');
  assert.equal(shouldBossLeap(30, 0, true), false);
  assert.equal(shouldBossLeap(15, 1, true), false);
  assert.equal(shouldBossLeap(15, 0, false), false);

  assert.deepEqual(predictLeapTarget({ x: 0, z: 0 }, { x: 0, z: 0 }), { x: 0, z: 0 });
  const ahead = predictLeapTarget({ x: 0, z: 0 }, { x: 0, z: 100 });
  assert.equal(ahead.z, BOSS_LEAP.maxLead);

  const landing = clampLeapLanding({ x: 0, z: 0 }, { x: 40, z: 0 }, 26);
  assert.deepEqual(landing, { x: 26, z: 0 });
});

test('un héroe quieto a distancia recibe el salto del jefe', () => {
  const r = duel({ x: HOME.x - 14, z: 0 }, 3, () => ({ x: 0, z: 0 }));
  assert.equal(r.leaps, 1);
  assert.equal(r.leapHits, 1);
  assert.ok(Math.hypot(r.boss.pos.x - r.hero.pos.x, r.boss.pos.z - r.hero.pos.z) < BOSS_LEAP.radius);
});

test('correr en línea recta no basta: el jefe cae donde vas a estar', () => {
  const r = duel({ x: HOME.x - 10, z: -12 }, 2.5, () => ({ x: 0, z: HERO_SPEED }));
  assert.equal(r.leaps, 1);
  assert.equal(r.leapHits, 1);
});

test('si cambias de dirección al ver el círculo, esquivas el salto', () => {
  // El círculo aparece a los 0,6 s; el héroe lo ve y a los 0,9 s se devuelve.
  const r = duel({ x: HOME.x - 10, z: -12 }, 2.5, (t) => ({ x: 0, z: t < 0.9 ? HERO_SPEED : -HERO_SPEED }));
  assert.equal(r.leaps, 1);
  assert.equal(r.leapHits, 0);
});
