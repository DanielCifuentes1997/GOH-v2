import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { AudioManager } from './AudioManager';
import { BuildingSystem } from './BuildingSystem';
import type { CombatAndFX } from './CombatAndFX';
import { BUILDINGS } from './config';
import { computeSuppliesUsed } from './rules';
import type { BuildingType } from './types';

// Objeto que acepta cualquier llamada o propiedad; reemplaza el canvas 2D, los efectos y el audio.
const noop: any = new Proxy(function () {}, {
  get: (_target, prop) => (prop === Symbol.toPrimitive ? () => 0 : noop),
  apply: () => noop,
  set: () => true,
});

(globalThis as { document?: unknown }).document = {
  createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => noop }),
};

const combat = noop as CombatAndFX;
const audio = noop as AudioManager;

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
