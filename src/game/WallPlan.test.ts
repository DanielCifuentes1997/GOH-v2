import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateWaveDefinition } from './rules';
import type { Vec2 } from './types';
import {
  WALL_HALF_THICKNESS,
  WALL_SEGMENT_LENGTH,
  buildWallSegments,
  checkWallLayout,
  findBlockingSegment,
  resolveWallCollision,
  wallBuildCost,
  wallRepairCost,
  wallSegmentMaxHp,
  wallDefenseCounts,
  wallUpgradeCost,
  wallViewCircle,
  type WallSiteContext,
} from './WallPlan';

// Trazo circular que empieza en la puerta (radio, 0) y da la vuelta hasta quedar junto a ella.
function circlePath(radius: number, cx = 0, cz = 0, steps = 90): { gate: Vec2; path: Vec2[] } {
  const gate = { x: cx + radius, z: cz };
  const path: Vec2[] = [];
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2 * 0.995;
    path.push({ x: cx + Math.cos(a) * radius, z: cz + Math.sin(a) * radius });
  }
  return { gate, path };
}

const site = (overrides: Partial<WallSiteContext> = {}): WallSiteContext => ({
  biomeId: 'emerald',
  castleLevel: 1,
  obstacles: [],
  foundations: [],
  ...overrides,
});

const len = (s: { a: Vec2; b: Vec2 }) => Math.hypot(s.a.x - s.b.x, s.a.z - s.b.z);

test('un círculo de 22 m alrededor del castillo se cierra en 35 tramos y el primero es la puerta', () => {
  const { gate, path } = circlePath(22);
  const check = checkWallLayout(gate, path, site());
  assert.equal(check.closed, true);
  assert.equal(check.enclosesCastle, true);
  assert.equal(check.segments.length, 35);
  assert.equal(check.segments[0].isGate, true);
  assert.equal(check.segments.filter((s) => s.isGate).length, 1);
  assert.ok(check.segments.every((s) => len(s) <= WALL_SEGMENT_LENGTH + 1e-9));
  assert.deepEqual(check.segments.at(-1)!.b, gate);
  assert.equal(check.valid, true, check.reason ?? '');
});

test('el tope de tramos depende del nivel del castillo', () => {
  const { gate, path } = circlePath(30);
  const lvl1 = checkWallLayout(gate, path, site({ castleLevel: 1 }));
  assert.equal(lvl1.valid, false);
  assert.match(lvl1.reason!, /hasta 35 tramos/);
  assert.equal(checkWallLayout(gate, path, site({ castleLevel: 2 })).valid, true);
});

test('una muralla abierta no se puede construir', () => {
  const { gate, path } = circlePath(22);
  const check = checkWallLayout(gate, path.slice(0, 45), site());
  assert.equal(check.closed, false);
  assert.match(check.reason!, /volver a la puerta/);
});

test('los primeros puntos junto a la puerta no cierran la muralla antes de tiempo', () => {
  const gate = { x: 22, z: 0 };
  const start = buildWallSegments(gate, [{ x: 22, z: 1 }, { x: 22, z: 2.5 }, { x: 22.5, z: 3.5 }]);
  assert.equal(start.closed, false);
  const { path } = circlePath(22);
  assert.equal(buildWallSegments(gate, path).closed, true);
});

test('la muralla debe rodear el castillo y no pasar pegada a él', () => {
  const away = circlePath(8, 35, 0);
  assert.match(checkWallLayout(away.gate, away.path, site()).reason!, /rodear el castillo/);
  const tight = circlePath(6);
  const check = checkWallLayout(tight.gate, tight.path, site());
  assert.ok(check.issues.every((i) => i === 'castle'));
  assert.match(check.reason!, /cerca del castillo/);
});

test('los tramos que chocan con un árbol o pasan sobre un edificio se marcan', () => {
  const { gate, path } = circlePath(22);
  const check = checkWallLayout(gate, path, site({
    obstacles: [{ x: 0, z: 22, radius: 1.2, kind: 'tree' }],
    foundations: [{ x: 0, z: -22 }],
  }));
  assert.equal(check.valid, false);
  assert.ok(check.issues.includes('obstacle'));
  assert.ok(check.issues.includes('foundation'));
  assert.ok(check.issues.filter((i) => i !== null).length <= 6);
});

test('un trazo que se cruza consigo mismo no es válido', () => {
  const gate = { x: 20, z: 0 };
  const path = [{ x: -20, z: 20 }, { x: -20, z: -20 }, { x: 20, z: 20 }, { x: 22, z: 2 }];
  const check = checkWallLayout(gate, path, site({ castleLevel: 3 }));
  assert.ok(check.issues.includes('crossing'));
});

test('el costo cobra solo los tramos que pasen del saldo y la puerta la primera vez', () => {
  assert.equal(wallBuildCost(35, 0, false), 34 * 4 + 30);
  assert.equal(wallBuildCost(26, 20, true), 5 * 4);
  assert.equal(wallBuildCost(16, 20, true), 0);
});

test('la mejora de la muralla tiene costo fijo y pide el castillo al mismo nivel', () => {
  assert.equal(wallUpgradeCost(1, 1), null);
  assert.equal(wallUpgradeCost(1, 2), 90);
  assert.equal(wallUpgradeCost(2, 2), null);
  assert.equal(wallUpgradeCost(2, 3), 160);
  assert.equal(wallUpgradeCost(3, 3), null);
  assert.deepEqual([1, 2, 3].map((l) => wallSegmentMaxHp(l, false)), [1000, 2000, 3000]);
  assert.equal(wallSegmentMaxHp(2, true), 4000);
});

test('reparar cobra cada tramo dañado al precio del tramo de su nivel, sin importar cuánto daño tenga', () => {
  const segments = [
    { hp: 3500, maxHp: 3500, isGate: false },
    { hp: 3400, maxHp: 3500, isGate: false },
    { hp: 0, maxHp: 3500, isGate: false },
    { hp: 0, maxHp: 7000, isGate: true },
  ];
  assert.equal(wallRepairCost(segments, 1), 4 + 4 + 30);
  assert.equal(wallRepairCost(segments, 2), 10 + 10 + 75);
  assert.equal(wallRepairCost(segments, 3), 15 + 15 + 110);
});

test('los tramos nuevos de un trazo se cobran al precio del nivel de la muralla', () => {
  assert.equal(wallBuildCost(26, 20, true, 1), 5 * 4);
  assert.equal(wallBuildCost(26, 20, true, 2), 5 * 10);
  assert.equal(wallBuildCost(26, 20, true, 3), 5 * 15);
});

test('un enemigo que viene de afuera encuentra el tramo que le cierra el paso, salvo que esté destruido', () => {
  const { gate, path } = circlePath(22);
  const segments = buildWallSegments(gate, path).segments.map((s) => ({ ...s, hp: 300 }));
  const from = { x: 0, z: 60 };
  const castle = { x: 0, z: 0 };
  const blocking = findBlockingSegment(from, castle, segments);
  assert.ok(blocking);
  blocking.hp = 0;
  assert.equal(findBlockingSegment(from, castle, segments), null);

  const corner = segments[5].b;
  const throughCorner = findBlockingSegment({ x: corner.x * 3, z: corner.z * 3 }, castle, segments);
  assert.ok(throughCorner, 'una línea que pasa justo por la unión de dos tramos también queda bloqueada');
});

test('el choque empuja fuera de la muralla y la puerta solo deja pasar a los aliados', () => {
  const { gate, path } = circlePath(22);
  const segments = buildWallSegments(gate, path).segments.map((s) => ({ ...s, hp: 300 }));
  const onWall = { x: 0, z: 22 };
  const pushed = resolveWallCollision(onWall.x, onWall.z, 0.5, segments, false);
  const nearest = Math.min(...segments.map((s) => {
    const t = Math.max(0, Math.min(1, ((pushed.x - s.a.x) * (s.b.x - s.a.x) + (pushed.z - s.a.z) * (s.b.z - s.a.z)) / len(s) ** 2));
    return Math.hypot(pushed.x - (s.a.x + (s.b.x - s.a.x) * t), pushed.z - (s.a.z + (s.b.z - s.a.z) * t));
  }));
  assert.ok(nearest >= 0.5 + WALL_HALF_THICKNESS - 1e-6);

  const gateMid = { x: (segments[0].a.x + segments[0].b.x) / 2, z: (segments[0].a.z + segments[0].b.z) / 2 };
  assert.deepEqual(resolveWallCollision(gateMid.x, gateMid.z, 0.5, segments, true), gateMid);
  assert.notDeepEqual(resolveWallCollision(gateMid.x, gateMid.z, 0.5, segments, false), gateMid);
});

test('la facción enemiga ve la muralla nueva y reacciona con brutos y pirómanos cuando domina la defensa', () => {
  assert.deepEqual(wallDefenseCounts(false, 1, []), {});
  assert.deepEqual(wallDefenseCounts(true, 2, ['archer', 'archer', 'cannon']), { wall: 4, archer: 2, cannon: 1 });

  const withWall = generateWaveDefinition('emerald', 3, false, 'normal', { ...wallDefenseCounts(true, 1, []), archer: 1 });
  assert.equal(withWall.adaptation?.id, 'anti_wall');
  assert.ok(withWall.groups.some((g) => g.type === 'brute'));

  const turretsDominate = generateWaveDefinition('emerald', 3, false, 'normal', {
    ...wallDefenseCounts(true, 1, ['archer', 'archer', 'archer', 'archer']),
    archery_camp: 1,
  });
  assert.equal(turretsDominate.adaptation?.id, 'anti_archer', 'si dominan los arqueros, la reacción es a los arqueros');

  assert.equal(generateWaveDefinition('emerald', 3, false, 'normal', { farm: 2 }).adaptation, null);
});

test('la vista de la muralla cubre todos los edificios que se pueden encerrar y la muralla actual', () => {
  const buildings = [{ x: 30, z: 5 }, { x: -22, z: 18 }, { x: 4, z: -35 }];
  const { gate, path } = circlePath(20);
  const { segments } = buildWallSegments(gate, path);
  const c = wallViewCircle(1, buildings, segments);
  for (const p of [{ x: 0, z: 0 }, ...buildings, ...segments.map((s) => s.a)]) {
    assert.ok(Math.hypot(p.x - c.x, p.z - c.z) <= c.radius - 5, `${p.x},${p.z} queda con margen`);
  }
});

test('un edificio al otro lado de la isla no aleja la vista de la muralla', () => {
  const near = wallViewCircle(1, [{ x: 10, z: 0 }], []);
  assert.deepEqual(wallViewCircle(1, [{ x: 10, z: 0 }, { x: -180, z: 90 }], []), near);
  assert.ok(near.radius >= 24);
  // Con más tramos permitidos, un edificio más lejano sí cuenta.
  assert.ok(wallViewCircle(3, [{ x: 90, z: 0 }], []).radius > wallViewCircle(1, [{ x: 90, z: 0 }], []).radius);
});
