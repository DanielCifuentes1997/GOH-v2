import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sanitizeSavedActiveRun, sanitizeSavedWall } from './rules';
import type { Vec2 } from './types';
import { WallSystem } from './WallSystem';

function circlePath(radius: number, steps = 90): { gate: Vec2; path: Vec2[] } {
  const path: Vec2[] = [];
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2 * 0.995;
    path.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius });
  }
  return { gate: { x: radius, z: 0 }, path };
}

test('construir la muralla deja todos los tramos con vida completa y la puerta con el doble', () => {
  const wall = new WallSystem('emerald');
  const { gate, path } = circlePath(22);
  wall.build(gate, path);
  assert.equal(wall.segments.length, 35);
  assert.equal(wall.ownedSegments, 34);
  assert.equal(wall.gateOwned, true);
  assert.equal(wall.segments[0].isGate, true);
  assert.equal(wall.segments[0].maxHp, 4000);
  assert.ok(wall.segments.slice(1).every((s) => s.hp === 2000 && s.maxHp === 2000));
});

test('guardar y restaurar conserva forma, nivel, saldo y daño de cada tramo', () => {
  const original = new WallSystem('emerald');
  const { gate, path } = circlePath(22);
  original.build(gate, path);
  original.segments[3].hp = 120;
  original.segments[7].hp = 0;

  const saved = original.export()!;
  const restored = new WallSystem('emerald');
  restored.restore(sanitizeSavedWall(JSON.parse(JSON.stringify(saved))));

  assert.equal(restored.segments.length, original.segments.length);
  assert.equal(restored.segments[3].hp, 120);
  assert.equal(restored.segments[7].hp, 0);
  assert.equal(restored.ownedSegments, original.ownedSegments);
  assert.deepEqual(restored.export(), saved);
});

test('reorganizar con menos tramos conserva el saldo comprado', () => {
  const wall = new WallSystem('emerald');
  const big = circlePath(22);
  wall.build(big.gate, big.path);
  const small = circlePath(15);
  wall.build(small.gate, small.path);
  assert.ok(wall.segments.length < 35);
  assert.equal(wall.ownedSegments, 34);
});

test('sin muralla guardada la aldea queda sin muralla', () => {
  const wall = new WallSystem('emerald');
  wall.restore(undefined);
  assert.equal(wall.hasWall(), false);
  assert.equal(wall.export(), null);
});

test('una muralla guardada con datos inválidos se descarta sin romper la partida', () => {
  assert.equal(sanitizeSavedWall({ gate: { x: 'a', z: 0 }, path: [] }), undefined);
  assert.equal(sanitizeSavedWall({ gate: { x: 1, z: 0 }, path: [{ x: 1, z: 1 }] }), undefined);
  const cleaned = sanitizeSavedWall({ gate: { x: 1, z: 0 }, path: [{ x: 1, z: 1 }, { x: 2, z: 2 }], level: 9, segmentHealth: [0.5, 'x', 7] });
  assert.equal(cleaned?.level, 3);
  assert.deepEqual(cleaned?.segmentHealth, [0.5, 1, 1]);

  const run = sanitizeSavedActiveRun({
    biomeId: 'emerald',
    night: 2,
    wall: { gate: { x: 22, z: 0 }, path: [{ x: 0, z: 22 }, { x: -22, z: 0 }], level: 2, ownedSegments: 30, gateOwned: true, segmentHealth: [] },
  });
  assert.equal(run?.wall?.level, 2);
  assert.equal(run?.wall?.ownedSegments, 30);
});

test('una partida vieja con la vida en números absolutos se convierte con la tabla anterior', () => {
  const saved = sanitizeSavedWall({
    gate: { x: 22, z: 0 },
    path: circlePath(22).path,
    level: 1,
    ownedSegments: 34,
    gateOwned: true,
    segmentHp: [600, 300, 0, 150, ...Array(31).fill(300)],
  })!;
  assert.deepEqual(saved.segmentHealth.slice(0, 4), [1, 1, 0, 0.5]);

  const wall = new WallSystem('emerald');
  wall.restore(saved);
  assert.equal(wall.segments[1].hp, 2000);
  assert.equal(wall.segments[2].hp, 0);
  assert.equal(wall.segments[3].hp, 1000);
  assert.equal(wall.segments.filter((s) => s.hp < s.maxHp).length, 2);
});
