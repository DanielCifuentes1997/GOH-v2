import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILD_MENU_ORDER, BUILDING_ORDER } from './config';
import type { Vec2 } from './types';
import { wallRepairCost } from './WallPlan';
import { WallSystem } from './WallSystem';

function builtWall(): WallSystem {
  const path: Vec2[] = [];
  for (let i = 1; i <= 90; i++) {
    const a = (i / 90) * Math.PI * 2 * 0.995;
    path.push({ x: Math.cos(a) * 22, z: Math.sin(a) * 22 });
  }
  const wall = new WallSystem('emerald');
  wall.build({ x: 22, z: 0 }, path);
  return wall;
}

test('subir de nivel da la vida extra a los tramos en pie y deja los huecos como huecos', () => {
  const wall = builtWall();
  wall.segments[2].hp = 1000;
  wall.segments[5].hp = 0;
  wall.setLevel(2);
  assert.equal(wall.level, 2);
  assert.equal(wall.segments[1].hp, 4000);
  assert.equal(wall.segments[2].hp, 1000 + (4000 - 2000));
  assert.equal(wall.segments[5].hp, 0);
  assert.equal(wall.segments[5].maxHp, 4000);
  assert.equal(wall.segments[0].maxHp, 8000);
});

test('reparar con oro de sobra deja la muralla completa y cobra lo mismo que el costo mostrado', () => {
  const wall = builtWall();
  wall.segments[3].hp = 1000;
  wall.segments[6].hp = 0;
  const shown = wallRepairCost(wall.segments, wall.level);
  const { spent, repaired } = wall.repair(999);
  assert.equal(spent, shown);
  assert.equal(repaired, 2);
  assert.ok(wall.segments.every((s) => s.hp === s.maxHp));
});

test('con poco oro se reparan primero los huecos y luego los tramos más dañados', () => {
  const wall = builtWall();
  wall.segments[3].hp = 1500;
  wall.segments[6].hp = 0;
  wall.segments[9].hp = 0;
  const { spent, repaired } = wall.repair(8);
  assert.equal(repaired, 2);
  assert.equal(spent, 8);
  assert.equal(wall.segments[6].hp, wall.segments[6].maxHp);
  assert.equal(wall.segments[9].hp, wall.segments[9].maxHp);
  assert.equal(wall.segments[3].hp, 1500);
});

test('la curación de Torvald solo toca los tramos en pie que estén dañados', () => {
  const wall = builtWall();
  wall.segments[3].hp = 1000;
  wall.segments[6].hp = 0;
  const healed = wall.healStanding(0.22);
  assert.equal(healed, 1);
  assert.equal(wall.segments[3].hp, 1000 + 2000 * 0.22);
  assert.equal(wall.segments[6].hp, 0);
});

test('la muralla vieja sobre cimiento ya no aparece en el menú de construcción', () => {
  assert.ok(BUILDING_ORDER.includes('wall'));
  assert.ok(!BUILD_MENU_ORDER.includes('wall'));
  assert.equal(BUILD_MENU_ORDER.length, BUILDING_ORDER.length - 1);
});

test('un solo tramo dañado cuesta lo mismo que un tramo: 4, 10 o 15 según el nivel', () => {
  const wall = builtWall();
  wall.segments[5].hp = 0;
  assert.equal(wallRepairCost(wall.segments, wall.level), 4);
  wall.setLevel(2);
  assert.equal(wallRepairCost(wall.segments, wall.level), 10);
  wall.setLevel(3);
  assert.equal(wallRepairCost(wall.segments, wall.level), 15);
  assert.deepEqual(wall.repair(15), { spent: 15, repaired: 1 });
});

test('reparar nunca cuesta más que construir esos tramos', () => {
  const wall = builtWall();
  for (const s of wall.segments) s.hp = 0;
  assert.equal(wallRepairCost(wall.segments, wall.level), 30 + (wall.segments.length - 1) * 4);
});
