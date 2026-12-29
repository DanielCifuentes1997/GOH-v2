import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { aroundCastle, BuildingSystem } from './BuildingSystem';
import { BUILDINGS } from './config';
import { armyUpkeepCost, computeSuppliesUsed } from './rules';
import { fakeAudio as audio, fakeCombat as combat, installCanvasStub } from './testing/browserStubs';
import type { BuildingType } from './types';

installCanvasStub();

function rosterSize(type: BuildingType, level: number): number {
  const stats = BUILDINGS[type].levels[level - 1];
  return stats.unitRoster ? stats.unitRoster.reduce((acc, r) => acc + r.count, 0) : (stats.soldierCount ?? 0);
}

function alive(system: BuildingSystem): number {
  return system.getAllAliveSoldiers().length;
}

function build(system: BuildingSystem, type: BuildingType, x: number, z: number) {
  const slot = system.placeNewFoundation(x, z, combat, audio, true);
  const result = system.buildOrUpgrade(slot.id, type, 99999, 'normal', combat, audio, true);
  assert.ok(result, `no se pudo construir ${type}`);
  return { slot, result };
}

let system: BuildingSystem;

beforeEach(() => {
  system = new BuildingSystem('emerald');
});

test('al amanecer vuelven las tropas de un edificio de ejército que sobrevivió', () => {
  system.phase4Mods.extraSupplies = 100;
  const { slot } = build(system, 'stables', 12, 0);
  const expected = rosterSize('stables', 1);
  assert.equal(alive(system), expected);

  for (const s of slot.soldiers) system.damageSoldier(s, 99999, combat);
  assert.equal(alive(system), 0);

  system.repairAllAtDawn('normal', combat);

  assert.equal(alive(system), expected);
  assert.ok(slot.soldiers.every((s) => s.homeFoundationId === slot.id && s.level === 1));
});

test('al amanecer las tropas vivas siguen con el héroe y curadas; solo las caídas vuelven a su edificio', () => {
  system.phase4Mods.extraSupplies = 100;
  const first = build(system, 'stables', 12, 0).slot;
  const second = build(system, 'stables', -12, 0).slot;
  const type = first.soldiers[0].unitType;
  const riders = () => system.getAllAliveSoldiers().filter((s) => s.unitType === type);
  const total = riders().length;
  system.setAllExpedition(true, 'main');
  system.getAllAliveSoldiers().forEach((s, i) => s.pos.set(150 + i, 0, -200));

  const fallen = first.soldiers.filter((s) => s.unitType === type);
  for (const s of fallen) system.damageSoldier(s, 99999, combat);
  const survivor = second.soldiers.find((s) => s.unitType === type)!;
  system.damageSoldier(survivor, survivor.maxHp / 2, combat);
  const places = riders().map((s) => [s.pos.x, s.pos.z]);

  system.repairAllAtDawn('normal', combat);

  const away = riders().filter((s) => s.pos.z === -200);
  assert.deepEqual(away.map((s) => [s.pos.x, s.pos.z]), places);
  assert.ok(away.every((s) => s.isExpedition && s.hp === s.maxHp && s.mesh.position.x === s.pos.x));
  assert.equal(riders().length, total);
  assert.ok(first.soldiers.filter((s) => s.unitType === type).every((s) => !s.isExpedition && s.pos.distanceTo(s.homePos) < 0.01));
});

test('si destruyen el edificio de ejército, sus tropas se pierden y no vuelven al amanecer', () => {
  system.phase4Mods.extraSupplies = 100;
  const { slot } = build(system, 'stables', 12, 0);
  assert.ok(alive(system) > 0);

  system.damageFoundation(slot, slot.maxHp, combat);

  assert.equal(slot.buildingType, null);
  assert.equal(slot.level, 0);
  assert.equal(slot.soldiers.length, 0);
  assert.equal(alive(system), 0);

  system.repairAllAtDawn('normal', combat);

  assert.equal(slot.buildingType, null);
  assert.equal(alive(system), 0);
});

test('mejorar el edificio cambia la plantilla al nuevo nivel y sube la estrella de las tropas', () => {
  system.phase4Mods.extraSupplies = 100;
  const { slot } = build(system, 'barracks', 12, 0);
  system.buildOrUpgrade(slot.id, null, 99999, 'normal', combat, audio, true);

  assert.equal(slot.level, 2);
  assert.equal(alive(system), rosterSize('barracks', 2));
  assert.ok(slot.soldiers.every((s) => s.level === 2));
});

test('los suministros limitan las tropas y construir una granja repone las que faltaban', () => {
  const { result } = build(system, 'barracks', 12, 0);
  build(system, 'barracks', -12, 0);
  const capped = build(system, 'barracks', 0, 12);

  const capacity = system.getSuppliesCapacity();
  assert.ok(result.supplyCapped || capped.result.supplyCapped, 'se esperaba que los suministros limitaran');
  assert.ok(computeSuppliesUsed(system.getAllAliveSoldiers()) <= capacity);

  const before = alive(system);
  build(system, 'farm', 0, -12);

  assert.ok(system.getSuppliesCapacity() > capacity);
  assert.ok(alive(system) > before);
  assert.ok(computeSuppliesUsed(system.getAllAliveSoldiers()) <= system.getSuppliesCapacity());
});

function buildLevels(system: BuildingSystem, type: BuildingType, x: number, z: number, levels: number) {
  const slot = system.placeNewFoundation(x, z, combat, audio, true);
  for (let l = 0; l < levels; l++) system.buildOrUpgrade(slot.id, type, 99999, 'normal', combat, audio, true);
  return slot;
}

function aliveIn(slot: { soldiers: Array<{ alive: boolean }> }): number {
  return slot.soldiers.filter((s) => s.alive).length;
}

test('si destruyen la granja, las tropas sanas no desaparecen al amanecer', () => {
  system.upgradeCastle(99999, 'normal', combat, audio);
  system.upgradeCastle(99999, 'normal', combat, audio);
  const farm = buildLevels(system, 'farm', -15, 0, 3);
  for (let i = 0; i < 3; i++) buildLevels(system, 'stables', 15 + i * 6, 10, 3);
  assert.equal(alive(system), 12);

  system.damageFoundation(farm, 99999, combat);
  system.repairAllAtDawn('normal', combat);

  assert.equal(alive(system), 12);
  assert.ok(system.getSuppliesUsed() > system.getSuppliesCapacity());
});

test('tras perder la granja, las caídas solo se reponen hasta llenar la capacidad; con otra granja vuelven todas', () => {
  system.phase4Mods.extraSupplies = 6;
  system.upgradeCastle(99999, 'normal', combat, audio);
  system.upgradeCastle(99999, 'normal', combat, audio);
  const farm = buildLevels(system, 'farm', -15, 0, 3);
  const stables = [0, 1, 2].map((i) => buildLevels(system, 'stables', 15 + i * 6, 10, 3));
  system.damageFoundation(farm, 99999, combat);
  for (const s of stables[0].soldiers) system.damageSoldier(s, 99999, combat);

  system.repairAllAtDawn('normal', combat);
  assert.equal(alive(system), 10, 'de los 4 caídos solo vuelven 2: los que caben en los 14 suministros');
  assert.equal(system.getSuppliesUsed(), system.getSuppliesCapacity());

  buildLevels(system, 'farm', -15, 8, 3);
  assert.equal(alive(system), 12);
});

test('mejorar un establo sin suministros libres conserva sus tropas', () => {
  const farm = buildLevels(system, 'farm', -15, 0, 1);
  const first = buildLevels(system, 'stables', 15, 10, 2);
  buildLevels(system, 'stables', 21, 10, 3);
  assert.equal(aliveIn(first), 3);
  system.damageFoundation(farm, 99999, combat);

  const result = system.buildOrUpgrade(first.id, null, 99999, 'normal', combat, audio, true);

  assert.equal(first.level, 3);
  assert.equal(aliveIn(first), 3, 'antes quedaba vacío: ahora conserva sus 3 tropas');
  assert.equal(result?.supplyCapped, true);
});

test('el mantenimiento cobra 2 de oro por cada suministro de más', () => {
  assert.equal(armyUpkeepCost(18, 14), 8);
  assert.equal(armyUpkeepCost(14, 14), 0);
  assert.equal(armyUpkeepCost(10, 14), 0);
});

test('para llegar al otro lado, las tropas rodean el castillo sin atravesarlo', () => {
  for (const [from, to] of [
    [{ x: 16, z: 3 }, { x: -20, z: -9 }],
    [{ x: -14, z: 0 }, { x: 14, z: 0.5 }],
    [{ x: 2, z: 13 }, { x: -3, z: -22 }],
  ]) {
    const pos = { ...from };
    let closest = Infinity;
    let steps = 0;
    while (Math.hypot(to.x - pos.x, to.z - pos.z) > 1 && steps++ < 400) {
      const way = aroundCastle(pos, to);
      const d = Math.hypot(way.x - pos.x, way.z - pos.z) || 1;
      pos.x += ((way.x - pos.x) / d) * 0.25;
      pos.z += ((way.z - pos.z) / d) * 0.25;
      closest = Math.min(closest, Math.hypot(pos.x, pos.z));
    }
    assert.ok(steps < 400, 'no llegó');
    assert.ok(closest > 5.5, `pasó a ${closest.toFixed(1)} m del centro`);
  }
  assert.deepEqual(aroundCastle({ x: 16, z: 3 }, { x: 20, z: 15 }), { x: 20, z: 15 });
});
