import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BuildingSystem } from './BuildingSystem';
import { EnemyManager } from './EnemyManager';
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

function simulate(type: EnemyType, seconds: number, prepare?: (b: BuildingSystem) => void, gateSide = false) {
  const buildings = new BuildingSystem('emerald');
  const { gate, path } = gateSide ? { gate: { x: 0, z: 22 }, path: rotatedCircle(22) } : circlePath(22);
  buildings.wall.build(gate, path);
  prepare?.(buildings);

  const enemies = new EnemyManager('emerald', [portal], 'normal');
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
