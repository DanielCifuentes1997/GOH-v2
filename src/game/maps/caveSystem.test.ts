import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getBiomeMapLayout } from '../config';
import type { CaveEntranceLayout, CaveSystemLayout, Vec2 } from '../types';
import { caveBounds, caveDepth, caveWallSpots, chamberRadiusAt, clampToCaveSystem, isInsideCave } from './caveSystem';

const emeraldCaves = getBiomeMapLayout('emerald').caves;
const fiordoCaves = getBiomeMapLayout('fjord').caves;
const craterCaves = getBiomeMapLayout('crater').caves;
const caves = [...emeraldCaves, ...fiordoCaves, ...craterCaves];
// Cofres sin guardia: premio por explorar un rincón apartado.
const UNGUARDED_CHESTS = ['Cofre tras la Cascada', 'Cofre del Depósito de Hierro', 'Cofre de la Bolsa de Azufre'];
const systemOf = (c: CaveEntranceLayout): CaveSystemLayout => {
  assert.ok(c.system, `${c.name} debería tener salas`);
  return c.system;
};

// Distancias caminando por una grilla de 1 m (evita columnas) desde la entrada.
function walkDistances(sys: CaveSystemLayout, from: Vec2) {
  const b = caveBounds(sys, 2);
  const cell = 1;
  const w = Math.ceil((b.maxX - b.minX) / cell);
  const h = Math.ceil((b.maxZ - b.minZ) / cell);
  const idx = (x: number, z: number) => Math.round((z - b.minZ) / cell) * w + Math.round((x - b.minX) / cell);
  const walkable = (x: number, z: number) =>
    isInsideCave(sys, x, z, 0.8) && sys.pillars.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + 0.8);
  const dist = new Float64Array(w * h).fill(Infinity);
  const queue: Array<[number, number]> = [];
  const sx = Math.round((from.x - b.minX) / cell);
  const sz = Math.round((from.z - b.minZ) / cell);
  dist[sz * w + sx] = 0;
  queue.push([sx, sz]);
  for (let head = 0; head < queue.length; head++) {
    const [cx, cz] = queue[head];
    const d = dist[cz * w + cx];
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
      if (dist[nz * w + nx] !== Infinity) continue;
      if (!walkable(b.minX + nx * cell, b.minZ + nz * cell)) continue;
      dist[nz * w + nx] = d + cell;
      queue.push([nx, nz]);
    }
  }
  return (p: Vec2) => dist[idx(p.x, p.z)];
}

test('Esmeralda: tres cuevas de varias salas (3, 4 y 5 según la noche)', () => {
  const byNight = [...emeraldCaves].sort((a, b) => a.unlockNight - b.unlockNight);
  assert.deepEqual(
    byNight.map((c) => [c.name, c.unlockNight, systemOf(c).chambers.length]),
    [
      ['Fosa Profunda', 1, 3],
      ['Cámara del Soberano', 3, 4],
      ['Gruta del Eco', 4, 5],
    ],
  );
  for (const c of byNight) assert.equal(systemOf(c).chambers.filter((ch) => ch.kind === 'boss').length, 1);
  // Las cuevas de las islas siguen siendo la sala clásica.
  for (const biome of ['emerald', 'fjord', 'crater'] as const) {
    assert.ok(getBiomeMapLayout(biome).boatIslands.every((i) => i.caves.every((c) => !c.system)));
  }
});

test('Fiordo: cuatro cuevas de varias salas (3, 4, 4 y 5 según la noche)', () => {
  const byNight = [...fiordoCaves].sort((a, b) => a.unlockNight - b.unlockNight);
  assert.deepEqual(
    byNight.map((c) => [c.name, c.unlockNight, systemOf(c).theme, systemOf(c).chambers.length]),
    [
      ['Cueva del Acantilado', 1, 'seacave', 3],
      ['Grieta Azul', 3, 'crevasse', 4],
      ['Cueva del Glaciar', 4, 'glacier', 4],
      ['Mina de la Legión', 5, 'mine', 5],
    ],
  );
  for (const c of byNight) assert.equal(systemOf(c).chambers.filter((ch) => ch.kind === 'boss').length, 1);
  assert.ok(getBiomeMapLayout('fjord').boatIslands.every((i) => i.caves.every((c) => !c.system)));
});

test('Cráter: cuatro cuevas de varias salas (3, 4, 4 y 5 según la noche)', () => {
  const byNight = [...craterCaves].sort((a, b) => a.unlockNight - b.unlockNight);
  assert.deepEqual(
    byNight.map((c) => [c.name, c.unlockNight, systemOf(c).theme, systemOf(c).chambers.length]),
    [
      ['Grieta de Azufre', 1, 'sulfur', 3],
      ['Tubo de Lava del Oeste', 3, 'lavatube', 4],
      ['Tubo de Lava del Este', 4, 'lavatube', 4],
      ['Cámara de Magma', 5, 'magma', 5],
    ],
  );
  for (const c of byNight) assert.equal(systemOf(c).chambers.filter((ch) => ch.kind === 'boss').length, 1);
  assert.ok(systemOf(byNight[2]).river, 'el Tubo de Lava del Este tiene su río de lava');
});

test('las salas son grandes, alargadas e irregulares: ni redondas ni cuadradas', () => {
  for (const c of caves) {
    for (const ch of systemOf(c).chambers) {
      const radii = Array.from({ length: 72 }, (_, i) => chamberRadiusAt(ch, (i / 72) * Math.PI * 2));
      const ratio = Math.max(...radii) / Math.min(...radii);
      assert.ok(ratio >= 1.35, `${c.name} · ${ch.name}: muy pareja (${ratio.toFixed(2)})`);
      assert.ok(Math.max(...radii) >= 20, `${c.name} · ${ch.name}: muy pequeña`);
      assert.ok(Math.max(ch.rx, ch.rz) / Math.min(ch.rx, ch.rz) >= 1.15, `${c.name} · ${ch.name}: no es alargada`);
    }
  }
});

test('todo queda dentro de la cueva y lejos de las paredes y columnas', () => {
  for (const c of caves) {
    const sys = systemOf(c);
    const points: Array<[string, Vec2, number]> = [
      ['entrada', sys.spawn, 4],
      ['salida de la entrada', sys.entranceExit, 3],
      ['salida del fondo', sys.exit, 4],
      ...c.chests.map((ch): [string, Vec2, number] => [ch.label ?? ch.id, ch.localPos, 3]),
      ...c.resourceNodes.map((n, i): [string, Vec2, number] => [`veta ${i}`, n.localPos, 2.5]),
      ...c.monsters.map((m, i): [string, Vec2, number] => [`guardián ${i}`, m.localPos, 2]),
    ];
    for (const [label, p, margin] of points) {
      const depth = caveDepth(sys, p.x, p.z);
      assert.ok(depth >= margin, `${c.name} · ${label}: a ${depth.toFixed(1)} m de la pared`);
      for (const pil of sys.pillars) {
        assert.ok(Math.hypot(pil.x - p.x, pil.z - p.z) > pil.r + 1.5, `${c.name} · ${label} pegado a una columna`);
      }
    }
    for (const pil of sys.pillars) assert.ok(caveDepth(sys, pil.x, pil.z) > pil.r + 2, `${c.name}: columna en la pared`);
  }
});

test('se llega caminando de la entrada a cada sala, cofre y salida; el recorrido es largo', () => {
  const minRoute: Record<string, number> = {
    'Fosa Profunda': 200,
    'Cámara del Soberano': 230,
    'Gruta del Eco': 300,
    'Cueva del Acantilado': 200,
    'Grieta Azul': 230,
    'Cueva del Glaciar': 230,
    'Mina de la Legión': 300,
    'Grieta de Azufre': 200,
    'Tubo de Lava del Oeste': 230,
    'Tubo de Lava del Este': 230,
    'Cámara de Magma': 300,
  };
  for (const c of caves) {
    const sys = systemOf(c);
    const reach = walkDistances(sys, sys.spawn);
    for (const ch of sys.chambers) {
      // Si en el centro hay una columna (la tumba), se mide junto a ella.
      const pil = sys.pillars.find((p) => Math.hypot(p.x - ch.x, p.z - ch.z) < p.r + 1);
      const target = pil ? { x: ch.x + pil.r + 3, z: ch.z } : { x: ch.x, z: ch.z };
      assert.ok(reach(target) < Infinity, `${c.name}: no se llega a ${ch.name}`);
    }
    for (const chest of c.chests) assert.ok(reach(chest.localPos) < Infinity, `${c.name}: no se llega a ${chest.label}`);
    for (const m of c.monsters) assert.ok(reach(m.localPos) < Infinity, `${c.name}: guardián inalcanzable`);
    const route = reach(sys.exit);
    assert.ok(route >= minRoute[c.name], `${c.name}: recorrido de ${route} m`);
  }
});

test('cada cofre tiene su guardia, salvo los rincones apartados (premio por explorar)', () => {
  for (const c of caves) {
    for (const chest of c.chests) {
      const radius = chest.tier === 'boss' ? 16 : 14;
      const guards = c.monsters.filter(
        (m) => Math.hypot(m.localPos.x - chest.localPos.x, m.localPos.z - chest.localPos.z) <= radius,
      ).length;
      if (UNGUARDED_CHESTS.includes(chest.label ?? '')) assert.equal(guards, 0, `${chest.label} debería estar sin guardia`);
      else assert.ok(guards >= 3, `${c.name} · ${chest.label}: ${guards} guardias`);
    }
    // El jefe está en la sala del jefe.
    const sys = systemOf(c);
    const bossRoom = sys.chambers.find((ch) => ch.kind === 'boss')!;
    const boss = c.monsters.find((m) => m.customName)!;
    assert.ok(Math.hypot(boss.localPos.x - bossRoom.x, boss.localPos.z - bossRoom.z) < Math.max(bossRoom.rx, bossRoom.rz));
  }
});

test('el límite de la cueva deja adentro y desliza contra la pared', () => {
  for (const c of caves) {
    const sys = systemOf(c);
    const b = caveBounds(sys, 30);
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 400; i++) {
      const x = b.minX + rand() * (b.maxX - b.minX);
      const z = b.minZ + rand() * (b.maxZ - b.minZ);
      const p = clampToCaveSystem(sys, x, z, 1.2);
      assert.ok(caveDepth(sys, p.x, p.z) >= 1.2 - 1e-6, `${c.name}: (${x.toFixed(0)},${z.toFixed(0)}) quedó afuera`);
      if (isInsideCave(sys, x, z, 1.2)) assert.deepEqual(p, { x, z });
    }
  }
});

test('las paredes rodean las salas y dejan abiertas las bocas de los pasillos', () => {
  for (const c of caves) {
    const sys = systemOf(c);
    const spots = caveWallSpots(sys, 3.4, 2.6, 1.6);
    assert.ok(spots.length > 150, `${c.name}: ${spots.length} rocas`);
    for (const s of spots) assert.ok(caveDepth(sys, s.x, s.z) <= -1.6 + 1e-6);
  }
});
