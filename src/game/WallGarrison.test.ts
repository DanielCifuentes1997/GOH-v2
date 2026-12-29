import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BuildingSystem, type AlliedSoldier } from './BuildingSystem';
import { DEFAULT_SAVE_DATA } from './config';
import { createForge } from './Forge';
import { EnemyManager, type ActiveEnemy } from './EnemyManager';
import { groundHeightAt, sanitizeSavedActiveRun } from './rules';
import { fakeAudio as audio, fakeCombat as combat, installCanvasStub } from './testing/browserStubs';
import type { BuildingType, EnemyType, Vec2 } from './types';
import type { WorldPortal } from './WorldGenerator';
import {
  canEnemyReach,
  canMountWall,
  hpAfterWallFall,
  nextStepAcrossWall,
  planWallPosts,
  wallRangedCap,
  type WallGarrisonSegment,
} from './WallGarrison';
import { isPointInsideWall, resolveWallCollision } from './WallPlan';
import { wallHeight } from './WallSystem';

const FORGE = createForge(DEFAULT_SAVE_DATA.weaponsUnlocked);

installCanvasStub();

const RADIUS = 22;
const ground = (x: number, z: number) => groundHeightAt(x, z, 'emerald');

function circlePath(radius: number): { gate: Vec2; path: Vec2[] } {
  const path: Vec2[] = [];
  for (let i = 1; i <= 90; i++) {
    const a = (i / 90) * Math.PI * 2 * 0.995;
    path.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius });
  }
  return { gate: { x: radius, z: 0 }, path };
}

function midX(s: WallGarrisonSegment): number {
  return (s.a.x + s.b.x) / 2;
}

function fakeEnemy(x: number, z: number): ActiveEnemy {
  return {
    alive: true,
    locationKey: 'main',
    isFlying: false,
    radius: 0.6,
    type: 'goblin',
    pos: new THREE.Vector3(x, ground(x, z), z),
    rig: { root: { rotation: { y: 0 } } },
  } as unknown as ActiveEnemy;
}

// Muralla redonda con la puerta al este, 5 campamentos de arqueros (10 de distancia) y un cuartel (3 cuerpo a cuerpo).
function setup(armyAt: Vec2 = { x: 0, z: 0 }): BuildingSystem {
  const b = new BuildingSystem('emerald');
  b.phase4Mods.extraSupplies = 200;
  const { gate, path } = circlePath(RADIUS);
  b.wall.build(gate, path);
  const spots: Array<[BuildingType, number, number]> = [
    ['archery_camp', -6, -6],
    ['archery_camp', -6, 6],
    ['archery_camp', 6, -6],
    ['archery_camp', 6, 6],
    ['archery_camp', 0, -9],
    ['barracks', 0, 9],
  ];
  for (const [type, x, z] of spots) {
    const slot = b.placeNewFoundation(armyAt.x + x, armyAt.z + z, combat, audio, true);
    assert.ok(b.buildOrUpgrade(slot.id, type, 99999, 'normal', combat, audio, true), `no se construyó ${type}`);
  }
  return b;
}

function run(b: BuildingSystem, seconds: number, enemies: ActiveEnemy[], hero = new THREE.Vector3()): void {
  const clamp = (x: number, z: number, pad: number) => resolveWallCollision(x, z, pad, b.wall.segments, true);
  for (let t = 0; t < seconds; t += 0.05) {
    b.update(0.05, t, 'night', 1, 'main', hero, false, enemies, combat, audio, FORGE, ground, clamp, () => {});
  }
}

function onWall(b: BuildingSystem): AlliedSoldier[] {
  return b.getAllAliveSoldiers().filter((s) => s.onWall);
}

test('suben solo arqueros y ballesteros; caben 8, 14 y 20 según el nivel de la muralla', () => {
  assert.equal(canMountWall('archer'), true);
  assert.equal(canMountWall('crossbowman'), true);
  assert.equal(canMountWall('pikeman'), false);
  assert.equal(canMountWall('battle_mage'), false);
  assert.deepEqual([1, 2, 3].map(wallRangedCap), [8, 14, 20]);
});

test('al caer su tramo la tropa queda con la mitad de la vida que tenía, nunca muere por la caída', () => {
  assert.equal(hpAfterWallFall(80), 40);
  assert.equal(hpAfterWallFall(1), 1);
});

test('en el adarve solo la alcanzan los enemigos que disparan o vuelan', () => {
  assert.equal(canEnemyReach(true, false, false), false);
  assert.equal(canEnemyReach(true, false, true), true);
  assert.equal(canEnemyReach(true, true, false), true);
  assert.equal(canEnemyReach(false, false, false), true);
});

test('los puestos van al lado del peligro, sin puerta ni tramos con torreón, dos por tramo', () => {
  const b = setup();
  const segs = b.wall.segments;
  const blocked = new Set([segs.findIndex((s) => !s.isGate && midX(s) < -RADIUS * 0.9)]);
  const posts = planWallPosts(segs, blocked, { x: -60, z: 0 }, 8);
  assert.equal(posts.length, 8);
  const used = new Set(posts.map((p) => p.segmentIndex));
  assert.equal(used.size, 4);
  for (const i of used) {
    assert.equal(segs[i].isGate, false);
    assert.ok(!blocked.has(i));
    assert.ok(midX(segs[i]) < -RADIUS * 0.7, `el tramo ${i} no mira al oeste`);
  }
  for (const p of posts) assert.ok(isPointInsideWall(p.foot, segs), 'el pie del puesto debe quedar por dentro');
});

test('desde afuera y del lado contrario a la puerta, la tropa rodea la muralla en vez de chocar contra ella', () => {
  const b = setup();
  const segs = b.wall.segments;
  let p: Vec2 = { x: -40, z: 0 };
  const goal = { x: 0, z: 0 };
  for (let i = 0; i < 400 && !isPointInsideWall(p, segs); i++) {
    const next = nextStepAcrossWall(p, goal, segs);
    const dx = next.x - p.x;
    const dz = next.z - p.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, 0.6);
    p = resolveWallCollision(p.x + (dx / (d || 1)) * step, p.z + (dz / (d || 1)) * step, 0.65, segs, true);
  }
  assert.ok(isPointInsideWall(p, segs), 'no logró entrar por la puerta');
  assert.ok(p.x > RADIUS * 0.6, 'debió entrar por la puerta del este');
});

test('con la orden Defender muralla suben 8 tropas de distancia al lado del enemigo y el resto espera tras la puerta', () => {
  const b = setup();
  const all = b.getAllAliveSoldiers();
  assert.equal(all.filter((s) => canMountWall(s.unitType)).length, 10);
  b.setSquadOrder('wall', new THREE.Vector3(), 'main', ground);
  const enemy = fakeEnemy(-80, 0);
  run(b, 25, [enemy]);

  const up = onWall(b);
  assert.equal(up.length, 8);
  for (const s of up) {
    assert.ok(canMountWall(s.unitType));
    const seg = b.wall.segments[s.wallPost!.segmentIndex];
    assert.ok(midX(seg) < 0, 'subió por el lado contrario al enemigo');
    assert.ok(Math.abs(s.pos.y - (ground(s.pos.x, s.pos.z) + wallHeight(1))) < 0.01, 'no está a la altura del adarve');
  }
  const down = b.getAllAliveSoldiers().filter((s) => !s.onWall);
  assert.equal(down.length, 5);
  for (const s of down) {
    assert.ok(isPointInsideWall(s.pos, b.wall.segments), `${s.unitType} quedó afuera`);
    assert.ok(s.pos.x > RADIUS * 0.4, `${s.unitType} no está junto a la puerta`);
  }

  // Al cambiar de orden bajan del adarve.
  b.setSquadOrder('follow', new THREE.Vector3(), 'main', ground);
  assert.equal(onWall(b).length, 0);
});

test('las tropas que estaban afuera de la muralla entran por la puerta y suben', () => {
  const b = setup({ x: -42, z: 0 });
  assert.ok(b.getAllAliveSoldiers().every((s) => !isPointInsideWall(s.pos, b.wall.segments)));
  b.setSquadOrder('wall', new THREE.Vector3(), 'main', ground);
  run(b, 40, [fakeEnemy(-80, 0)]);
  assert.equal(onWall(b).length, 8);
  assert.ok(b.getAllAliveSoldiers().every((s) => isPointInsideWall(s.pos, b.wall.segments)));
});

test('si cae su tramo, la tropa baja con la mitad de la vida y sigue en la pelea', () => {
  const b = setup();
  b.setSquadOrder('wall', new THREE.Vector3(), 'main', ground);
  run(b, 25, [fakeEnemy(-80, 0)]);
  const victim = onWall(b)[0];
  const neighbour = onWall(b).find((s) => s.wallPost!.segmentIndex !== victim.wallPost!.segmentIndex)!;
  const hpBefore = victim.hp;
  const neighbourHp = neighbour.hp;
  const seg = b.wall.segments[victim.wallPost!.segmentIndex];
  b.wall.damageSegment(seg, seg.hp);
  run(b, 0.05, [fakeEnemy(-80, 0)]);

  assert.equal(victim.alive, true);
  assert.equal(victim.onWall, false);
  assert.equal(victim.hp, hpAfterWallFall(hpBefore));
  assert.ok(Math.abs(victim.pos.y - ground(victim.pos.x, victim.pos.z)) < 0.01, 'debe quedar en el suelo');
  assert.equal(neighbour.hp, neighbourHp);
});

test('desde el adarve disparan con el alcance de un torreón (+15 %)', () => {
  const b = setup();
  b.setSquadOrder('wall', new THREE.Vector3(), 'main', ground);
  run(b, 25, [fakeEnemy(-80, 0)]);
  const archer = onWall(b).find((s) => s.unitType === 'archer')!;
  const dir = Math.atan2(archer.pos.z, archer.pos.x);
  const dist = archer.attackRange * 1.1;
  const enemy = fakeEnemy(archer.pos.x + Math.cos(dir) * dist, archer.pos.z + Math.sin(dir) * dist);
  for (const s of b.getAllAliveSoldiers()) s.attackCooldown = 99;
  archer.attackCooldown = 0;
  run(b, 0.05, [enemy]);
  assert.ok(archer.attackCooldown > 0, 'no disparó a un enemigo dentro del alcance extra');
});

test('un enemigo cuerpo a cuerpo no elige como blanco a una tropa en el adarve; uno que dispara sí', () => {
  const enemies = new EnemyManager('emerald', [{ pos: new THREE.Vector3(), waypoints: [] } as unknown as WorldPortal], 'normal');
  const buildings = new BuildingSystem('emerald');
  const hero = { pos: new THREE.Vector3(200, 0, 200), isAlive: () => true };
  const soldier = { alive: true, isRanged: true, onWall: false, pos: new THREE.Vector3(4, 2.6, 0) } as unknown as AlliedSoldier;
  const pick = (type: EnemyType) => {
    const e = { type, isFlying: false, pos: new THREE.Vector3(0, 0, 0) } as unknown as ActiveEnemy;
    const target = (enemies as unknown as { pickNightTarget: (...a: unknown[]) => { kind: string } }).pickNightTarget(
      e,
      buildings,
      [soldier],
      hero,
    );
    return target.kind;
  };
  assert.equal(pick('orc'), 'soldier');
  soldier.onWall = true;
  assert.notEqual(pick('orc'), 'soldier');
  assert.equal(pick('skirmisher'), 'soldier');
});

// Escolta dentro de la muralla y el héroe afuera, del lado oeste (la puerta está al este).
function escortInside(): BuildingSystem {
  const b = setup();
  b.setAllExpedition(true, 'main');
  assert.ok(b.squadCount > 0);
  b.setSquadOrder('follow', new THREE.Vector3(), 'main', ground);
  return b;
}

test('la escolta que está dentro sale por la puerta para seguir al héroe, no se queda contra la pared', () => {
  const b = escortInside();
  const hero = new THREE.Vector3(-40, ground(-40, 0), 0);
  run(b, 30, [], hero);
  for (const s of b.getExpeditionSoldiers()) {
    assert.ok(!isPointInsideWall(s.pos, b.wall.segments), `${s.unitType} quedó encerrado`);
    assert.ok(Math.hypot(s.pos.x - hero.x, s.pos.z - hero.z) < 9, `${s.unitType} no llegó al héroe`);
  }
});

test('si hay un tramo caído cerca, la escolta sale por ese hueco en vez de dar la vuelta hasta la puerta', () => {
  const b = escortInside();
  const west = b.wall.segments.reduce((best, s) => (midX(s) < midX(best) ? s : best));
  b.wall.damageSegment(west, west.hp);
  const hero = new THREE.Vector3(-40, ground(-40, 0), 0);
  let maxX = -Infinity;
  const clamp = (x: number, z: number, pad: number) => resolveWallCollision(x, z, pad, b.wall.segments, true);
  for (let t = 0; t < 8; t += 0.05) {
    b.update(0.05, t, 'day', 0, 'main', hero, false, [], combat, audio, FORGE, ground, clamp, () => {});
    for (const s of b.getExpeditionSoldiers()) {
      maxX = Math.max(maxX, s.pos.x);
    }
  }
  assert.ok(maxX < RADIUS * 0.7, 'alguien fue hasta la puerta del este');
  for (const s of b.getExpeditionSoldiers()) {
    assert.ok(!isPointInsideWall(s.pos, b.wall.segments), `${s.unitType} no salió por el hueco`);
  }
});

test('la partida guardada conserva la orden Defender muralla', () => {
  assert.equal(sanitizeSavedActiveRun({ biomeId: 'emerald', night: 2, squadOrder: 'wall' })?.squadOrder, 'wall');
});
