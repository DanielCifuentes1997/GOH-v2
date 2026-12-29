import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BuildingSystem } from './BuildingSystem';
import { DEFAULT_SAVE_DATA } from './config';
import { createForge } from './Forge';
import type { ActiveEnemy } from './EnemyManager';
import { groundHeightAt, sanitizeSavedWall } from './rules';
import { fakeAudio as audio, installCanvasStub, noop } from './testing/browserStubs';
import type { CombatAndFX } from './CombatAndFX';
import type { Vec2 } from './types';
import { WallSystem } from './WallSystem';

const FORGE = createForge(DEFAULT_SAVE_DATA.weaponsUnlocked);

installCanvasStub();

function circlePath(radius: number): { gate: Vec2; path: Vec2[] } {
  const path: Vec2[] = [];
  for (let i = 1; i <= 90; i++) {
    const a = (i / 90) * Math.PI * 2 * 0.995;
    path.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius });
  }
  return { gate: { x: radius, z: 0 }, path };
}

function builtWall(): WallSystem {
  const wall = new WallSystem('emerald');
  const { gate, path } = circlePath(22);
  wall.build(gate, path);
  return wall;
}

test('el tope de torreones depende del nivel de la muralla: 4, 6 y 8', () => {
  const wall = builtWall();
  for (let i = 0; i < 4; i++) assert.equal(wall.buyTurret(), true);
  assert.equal(wall.buyTurret(), false);
  wall.setLevel(2);
  assert.equal(wall.turretCap(), 6);
  wall.setLevel(3);
  assert.equal(wall.turretCap(), 8);
});

test('colocar pone un torreón del inventario y tocar de nuevo lo devuelve; la puerta no lleva torreón', () => {
  const wall = builtWall();
  wall.buyTurret();
  assert.equal(wall.toggleTurretAt(0), 'invalid');
  assert.equal(wall.toggleTurretAt(5), 'placed');
  assert.equal(wall.toggleTurretAt(8), 'none-available');
  assert.equal(wall.toggleTurretAt(5), 'removed');
  assert.equal(wall.turrets[0].segmentIndex, null);
});

test('solo disparan los torreones colocados, armados y con su tramo en pie', () => {
  const wall = builtWall();
  wall.buyTurret();
  wall.buyTurret();
  wall.toggleTurretAt(5);
  wall.toggleTurretAt(9);
  assert.equal(wall.activeTurrets().length, 0);
  wall.setTurretWeapon(wall.turrets[0].id, 'archer');
  wall.setTurretWeapon(wall.turrets[1].id, 'cannon');
  assert.equal(wall.activeTurrets().length, 2);
  wall.damageSegment(wall.segments[9], 99999);
  assert.deepEqual(wall.activeTurrets().map((t) => t.buildingType), ['archer']);
  assert.equal(wall.turrets[1].segmentIndex, null, 'el torreón del tramo caído vuelve al inventario');
  assert.equal(wall.turrets[1].buildingType, 'cannon', 'y conserva su arma');
  wall.upgradeTurret(wall.turrets[0].id);
  assert.equal(wall.turrets[0].level, 2);
});

test('reorganizar la muralla devuelve los torreones al inventario con su arma', () => {
  const wall = builtWall();
  wall.buyTurret();
  wall.toggleTurretAt(5);
  wall.setTurretWeapon(wall.turrets[0].id, 'ballista_tower');
  const { gate, path } = circlePath(18);
  wall.build(gate, path);
  assert.equal(wall.turrets[0].segmentIndex, null);
  assert.equal(wall.turrets[0].buildingType, 'ballista_tower');
});

test('los torreones se guardan y se restauran con su tramo, arma y nivel', () => {
  const wall = builtWall();
  wall.buyTurret();
  wall.buyTurret();
  wall.toggleTurretAt(5);
  wall.setTurretWeapon(wall.turrets[0].id, 'ice');
  wall.upgradeTurret(wall.turrets[0].id);
  const saved = sanitizeSavedWall(JSON.parse(JSON.stringify(wall.export())))!;
  const restored = new WallSystem('emerald');
  restored.restore(saved);
  assert.deepEqual(
    restored.turrets.map((t) => [t.segmentIndex, t.buildingType, t.level]),
    [
      [5, 'ice', 2],
      [null, null, 0],
    ],
  );
});

test('un torreón de arqueros alcanza a 22 m, donde una torre de arqueros sobre cimiento (20 m) no llega', () => {
  const shots: string[] = [];
  const combat = new Proxy(noop, {
    get: (_t, prop) => (prop === 'spawnProjectile' ? () => shots.push('disparo') : noop),
  }) as unknown as CombatAndFX;

  const fire = (withTurret: boolean) => {
    shots.length = 0;
    const buildings = new BuildingSystem('emerald');
    const { gate, path } = circlePath(22);
    buildings.wall.build(gate, path);
    let origin: THREE.Vector3;
    if (withTurret) {
      buildings.wall.buyTurret();
      buildings.wall.toggleTurretAt(9);
      buildings.wall.setTurretWeapon(buildings.wall.turrets[0].id, 'archer');
      origin = buildings.wall.turrets[0].pos;
    } else {
      const slot = buildings.placeNewFoundation(40, 0, combat, audio, true);
      buildings.buildOrUpgrade(slot.id, 'archer', 9999, 'normal', combat, audio, true);
      origin = slot.pos;
    }
    const dir = Math.atan2(origin.z, origin.x);
    const ex = origin.x + Math.cos(dir) * 22;
    const ez = origin.z + Math.sin(dir) * 22;
    const enemy = {
      alive: true,
      locationKey: 'main',
      isFlying: false,
      pos: new THREE.Vector3(ex, groundHeightAt(ex, ez, 'emerald'), ez),
    } as unknown as ActiveEnemy;
    buildings.update(
      0.05, 0, 'night', 1, 'main', new THREE.Vector3(0, 0, 200), false, [enemy], combat, audio,
      FORGE, (x, z) => groundHeightAt(x, z, 'emerald'), (x, z) => ({ x, z }), () => {},
    );
    return shots.length;
  };

  assert.equal(fire(true), 1);
  assert.equal(fire(false), 0);
});
