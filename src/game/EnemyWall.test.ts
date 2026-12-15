import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BuildingSystem } from './BuildingSystem';
import { EnemyManager } from './EnemyManager';
import { getBiomeMapLayout } from './config';
import { groundHeightAt } from './rules';
import { fakeAudio as audio, fakeCombat as combat, installCanvasStub } from './testing/browserStubs';
import type { EnemyType, Vec2, WaveDefinition } from './types';
import { findBlockingSegment, isPointInsideWall, resolveWallCollision } from './WallPlan';
import type { WorldPortal } from './WorldGenerator';

installCanvasStub();

// El portal está al sur, a 60 m; el camino llega al castillo atravesando la muralla de 22 m.
const portal = { pos: new THREE.Vector3(0, 0, 60), waypoints: [{ x: 0, z: 30 }, { x: 0, z: 0 }] } as unknown as WorldPortal;

function circlePath(radius: number, steps = 90): { gate: Vec2; path: Vec2[] } {
  const path: Vec2[] = [];
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2 * 0.995;
    path.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius });
  }
  return { gate: { x: radius, z: 0 }, path };
}

// Para no simular minutos, los tramos usan una vida baja fija: 300 y la puerta el doble.
function simulate(type: EnemyType, seconds: number, prepare?: (b: BuildingSystem) => void, gateSide = false) {
  const buildings = new BuildingSystem('emerald');
  const { gate, path } = gateSide ? { gate: { x: 0, z: 22 }, path: rotatedCircle(22) } : circlePath(22);
  buildings.wall.build(gate, path);
  for (const s of buildings.wall.segments) {
    s.maxHp = s.isGate ? 600 : 300;
    s.hp = s.maxHp;
  }
  prepare?.(buildings);

  // Con la puerta en el camino, el portal apunta al centro de la puerta para no caer justo en una esquina.
  let usedPortal = portal;
  if (gateSide) {
    const g = buildings.wall.segments.find((s) => s.isGate)!;
    const mid = { x: (g.a.x + g.b.x) / 2, z: (g.a.z + g.b.z) / 2 };
    const r = Math.hypot(mid.x, mid.z);
    usedPortal = {
      pos: new THREE.Vector3((mid.x / r) * 60, 0, (mid.z / r) * 60),
      waypoints: [{ x: (mid.x / r) * 30, z: (mid.z / r) * 30 }, { x: 0, z: 0 }],
    } as unknown as WorldPortal;
  }
  const enemies = new EnemyManager('emerald', [usedPortal], 'normal');
  const wave = {
    night: 1,
    factionId: 'iron_legion',
    groups: [{ type, count: 1, portalIndex: 0, delayBetween: 1 }],
    crownReward: 0,
    isBossNight: false,
    adaptation: null,
  } as unknown as WaveDefinition;
  enemies.startWave(wave, false);

  const hero = { pos: new THREE.Vector3(0, 0, 300), isAlive: () => false, takeDamage: () => {} };
  const camera = new THREE.PerspectiveCamera();
  const groundY = (x: number, z: number) => groundHeightAt(x, z, 'emerald');
  const clamp = (x: number, z: number, pad: number) =>
    pad < 0 ? { x, z } : resolveWallCollision(x, z, Math.abs(pad), buildings.wall.segments, false);

  let everInside = false;
  let gapWhenEntering: boolean | null = null;
  const dt = 0.05;
  for (let t = 0; t < seconds; t += dt) {
    enemies.update(dt, t, true, 'main', camera, buildings, hero, combat, audio, groundY, clamp, () => {});
    const e = enemies.enemies.find((x) => x.alive);
    if (e && !everInside && isPointInsideWall(e.pos, buildings.wall.segments)) {
      everInside = true;
      gapWhenEntering = buildings.wall.segments.some((s) => s.hp <= 0);
    }
  }
  const enemy = enemies.enemies.find((x) => x.alive) ?? enemies.enemies[0];
  return { buildings, enemy, everInside, gapWhenEntering };
}

// Mismo círculo pero empezando al sur, para que la puerta quede en el camino del portal.
function rotatedCircle(radius: number, steps = 90): Vec2[] {
  const path: Vec2[] = [];
  for (let i = 1; i <= steps; i++) {
    const a = Math.PI / 2 + (i / steps) * Math.PI * 2 * 0.995;
    path.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius });
  }
  return path;
}

test('un orco no atraviesa la muralla en pie: rompe el tramo que le estorba y entra por el hueco que abre', () => {
  const short = simulate('orc', 12);
  assert.equal(short.everInside, false);
  assert.ok(short.buildings.wall.segments.some((s) => s.hp < s.maxHp), 'se esperaba que golpeara la muralla');

  const long = simulate('orc', 60);
  assert.equal(long.everInside, true);
  assert.equal(long.gapWhenEntering, true, 'solo puede entrar después de tumbar un tramo');
  assert.equal(long.buildings.wall.segments.filter((s) => s.hp <= 0).length, 1);
});

test('si hay un hueco cerca, el orco entra por el hueco en vez de romper', () => {
  let gapIndex = -1;
  const { buildings, everInside } = simulate('orc', 60, (b) => {
    const blocking = findBlockingSegment({ x: 0, z: 30 }, { x: 0, z: 0 }, b.wall.segments)!;
    gapIndex = b.wall.segments.indexOf(blocking);
    blocking.hp = 0;
  });
  assert.equal(everInside, true);
  const intactDamaged = buildings.wall.segments.filter((s, i) => i !== gapIndex && s.hp > 0 && s.hp < s.maxHp);
  assert.equal(intactDamaged.length, 0, 'no debió romper otros tramos teniendo un hueco');
});

test('un espectro volador pasa por encima de la muralla', () => {
  const { everInside } = simulate('wraith', 40);
  assert.equal(everInside, true);
});

test('la puerta también frena a los enemigos: con el doble de vida aguanta más que un tramo', () => {
  const { buildings, everInside } = simulate('orc', 25, undefined, true);
  assert.equal(everInside, false);
  const gate = buildings.wall.segments.find((s) => s.isGate)!;
  assert.ok(gate.hp < gate.maxHp && gate.hp > 0, 'se esperaba que atacara la puerta sin tumbarla todavía');

  const long = simulate('orc', 60, undefined, true);
  if (long.everInside) assert.equal(long.gapWhenEntering, true);
});

test('al dejar una zona, sus guardianes vuelven a su puesto con la vida completa', () => {
  const enemies = new EnemyManager('emerald', [portal], 'normal');
  enemies.spawnWildGuardians(getBiomeMapLayout('emerald').outerZones);
  const g = enemies.enemies.find((e) => e.isWildGuardian && e.locationKey === 'main')!;
  g.pos.set(g.homePos.x + 40, 0, g.homePos.z - 25);
  g.hp = 1;
  g.provokedTimer = 5;
  enemies.resetGuardiansAtHome('main');
  assert.equal(g.pos.distanceTo(g.homePos), 0);
  assert.equal(g.hp, g.maxHp);
  assert.equal(g.provokedTimer, 0);
});
