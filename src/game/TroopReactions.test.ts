import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import * as THREE from 'three';
import { BuildingSystem } from './BuildingSystem';
import { DEFAULT_SAVE_DATA } from './config';
import { EnemyManager, type ActiveEnemy } from './EnemyManager';
import { createForge } from './Forge';
import { fakeAudio as audio, fakeCombat as combat, installCanvasStub } from './testing/browserStubs';
import type { BuildingType, EnemyType } from './types';

installCanvasStub();

const FORGE = createForge(DEFAULT_SAVE_DATA.weaponsUnlocked);
let buildings: BuildingSystem;
let enemies: EnemyManager;

beforeEach(() => {
  buildings = new BuildingSystem('emerald');
  enemies = new EnemyManager('emerald', [], 'normal');
});

function build(type: BuildingType, x: number, z: number) {
  const slot = buildings.placeNewFoundation(x, z, combat, audio, true);
  buildings.buildOrUpgrade(slot.id, type, 99999, 'normal', combat, audio, true);
  return slot;
}

function spawn(type: EnemyType, x: number, z: number): ActiveEnemy {
  (enemies as any).spawnEnemyAt(type, x, 0, z, [], false, 1, 'main', 0);
  return enemies.enemies.at(-1)!;
}

function run(seconds: number): number {
  let hits = 0;
  for (let t = 0; t < seconds; t += 0.05) {
    buildings.update(
      0.05, t, 'night', 1, 'main', new THREE.Vector3(0, 0, 200), false, enemies.enemies, combat, audio,
      FORGE, () => 0, (x, z) => ({ x, z }), () => hits++,
    );
  }
  return hits;
}

test('si atacan el castillo por el otro lado, las tropas de la base acuden y pelean', () => {
  const slot = build('barracks', 16, 0);
  spawn('orc', -12, 0);
  const hits = run(8);
  assert.ok(slot.soldiers.every((s) => s.pos.x < -5), `se quedaron en x = ${slot.soldiers.map((s) => s.pos.x.toFixed(0))}`);
  assert.ok(hits > 0);
});

test('las tropas de la base no persiguen a quien pasa lejos del castillo', () => {
  const slot = build('barracks', 16, 0);
  spawn('orc', -70, 0);
  run(8);
  assert.ok(slot.soldiers.every((s) => s.pos.distanceTo(s.homePos) < 3));
});

test('el lancero busca a la caballería aunque tenga otra tropa más cerca', () => {
  build('stables', 40, 0);
  build('barracks', 40, 12);
  const troops = buildings.getAllAliveSoldiers();
  const horses = troops.filter((s) => s.unitType === 'scout_rider');
  const others = troops.filter((s) => s.unitType !== 'scout_rider');
  horses.forEach((s) => s.pos.set(52, 0, 0));
  others.forEach((s) => s.pos.set(43, 0, 0));
  const hero = { pos: new THREE.Vector3(0, 0, 200), isAlive: () => true, takeDamage: () => {} };
  const pick = (e: ActiveEnemy) => (enemies as any).pickNightTarget(e, buildings, troops, hero);

  assert.equal(pick(spawn('lancer', 41, 0)).soldier?.unitType, 'scout_rider');
  assert.notEqual(pick(spawn('orc', 41, 0)).soldier?.unitType, 'scout_rider');
});
