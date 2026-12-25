import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DANGER_RING_RADII, getBiomeMapLayout, getMissions, MISSIONS } from '../config';
import { clampToPlayableIsland, getDistanceDangerMultiplier, getTerrainRegionAt, groundHeightAt } from '../rules';
import { distanceDangerMultiplier } from './guardedLoot';
import type { Vec2 } from '../types';
import { buildSharedIslandLayout } from './sharedIslandLayout';
import { ESMERALDA_FORTRESS, ESMERALDA_SHAPE } from './esmeralda';
import { clampToShape, coastDistance, coastRadiusAt, ellipseNorm, isOnLand } from './worldShape';

const shape = ESMERALDA_SHAPE;
const layout = getBiomeMapLayout('emerald');

function assertWalkable(p: Vec2, label: string, margin = shape.playableInset + 2): void {
  const d = coastDistance(shape, p.x, p.z);
  assert.ok(d >= margin, `${label} (${p.x}, ${p.z}) queda a ${d.toFixed(1)} m de la costa`);
  const c = clampToShape(shape, p.x, p.z, 0.7);
  assert.ok(Math.hypot(c.x - p.x, c.z - p.z) < 0.01, `${label} queda fuera de la zona caminable`);
}

test('Esmeralda: el castillo queda en un borde con espacio para construir y la fortaleza al otro lado', () => {
  const castleToCoast = coastDistance(shape, 0, 0);
  assert.ok(castleToCoast >= 72, `del castillo a la costa hay ${castleToCoast.toFixed(1)} m`);
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 18) {
    const x = Math.cos(a) * 60;
    const z = Math.sin(a) * 60;
    assert.ok(isOnLand(shape, x, z, shape.playableInset), `la zona edificable (60 m) toca el mar en ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
  for (let r = 0; r <= 36; r += 6) assert.equal(groundHeightAt(r * 0.8, -r * 0.6, 'emerald'), 1.6);

  const f = ESMERALDA_FORTRESS.pos;
  const dist = Math.hypot(f.x, f.z);
  assert.ok(dist > 380 && dist < 410, `fortaleza a ${dist.toFixed(0)} m del castillo`);
  assertWalkable(f, 'fortaleza', 30);
  assert.ok(ellipseNorm(shape.plateau!, f.x, f.z) < 0.76, 'la fortaleza corona la meseta');
  assert.ok(groundHeightAt(f.x, f.z, 'emerald') > 5.5, 'la meseta es alta');
  assert.equal(getTerrainRegionAt(f.x, f.z, 'main', 'emerald').id, 'mountains');
  assert.equal(getTerrainRegionAt(-120, -140, 'main', 'emerald').id, 'battlefield');
});

test('Esmeralda: campamentos, cuevas y recursos quedan en tierra caminable', () => {
  for (const z of layout.outerZones) {
    assertWalkable(z.chestPos, `cofre de ${z.name}`);
    z.guardians.forEach((g, i) => assertWalkable(g.pos, `guardián ${i} de ${z.name}`));
    z.resourceNodes.forEach((n, i) => assertWalkable(n.pos, `recurso ${i} de ${z.name}`));
  }
  for (const c of layout.caves) assertWalkable(c.entrancePos, `entrada de ${c.name}`);
  const ids = new Set(layout.outerZones.map((z) => z.id));
  assert.equal(ids.size, layout.outerZones.length, 'ids de campamentos repetidos');
});

test('Esmeralda: los 7 campamentos de siempre conservan su peligro y su oro', () => {
  const legacy = buildSharedIslandLayout('crater').outerZones;
  const oldEmerald = buildSharedIslandLayout('emerald').outerZones;
  for (let i = 0; i < 7; i++) {
    const now = layout.outerZones[i];
    assert.equal(now.id, legacy[i].id, `el campamento ${i} cambió de lugar en la lista (las misiones apuntan a chest_${i})`);
    now.guardians.forEach((g, j) => {
      const before = oldEmerald[i].guardians[j];
      assert.equal(
        getDistanceDangerMultiplier(g.pos.x, g.pos.z, 'main', 'emerald'),
        distanceDangerMultiplier(before.pos.x, before.pos.z, 'main', DANGER_RING_RADII),
        `${now.name}: cambió el multiplicador de peligro del guardián ${j}`,
      );
    });
  }
});

test('Esmeralda: las rutas salen de las puertas de la fortaleza, van por tierra y se pueden caminar', () => {
  assert.equal(layout.portals.length, 3);
  for (const r of layout.portals) {
    const f = ESMERALDA_FORTRESS.pos;
    const gateDist = Math.hypot(r.pos.x - f.x, r.pos.z - f.z);
    assert.ok(gateDist > 24 && gateDist < 30, `${r.id}: puerta a ${gateDist.toFixed(1)} m del centro de la fortaleza`);
    assert.deepEqual(r.waypoints[0], r.pos);
    assert.deepEqual(r.waypoints[r.waypoints.length - 1], { x: 0, z: 0 });
    for (let i = 0; i < r.waypoints.length - 1; i++) {
      const a = r.waypoints[i];
      const b = r.waypoints[i + 1];
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2);
      let prevY = groundHeightAt(a.x, a.z, 'emerald');
      for (let s = 1; s <= steps; s++) {
        const x = a.x + ((b.x - a.x) * s) / steps;
        const z = a.z + ((b.z - a.z) * s) / steps;
        assert.ok(isOnLand(shape, x, z, shape.playableInset), `${r.id} pasa por el mar en ${x.toFixed(0)}, ${z.toFixed(0)}`);
        const y = groundHeightAt(x, z, 'emerald');
        const step = Math.hypot(b.x - a.x, b.z - a.z) / steps;
        assert.ok(Math.abs(y - prevY) / step < 0.5, `${r.id}: pendiente de ${((y - prevY) / step).toFixed(2)} en ${x.toFixed(0)}, ${z.toFixed(0)}`);
        prevY = y;
      }
    }
  }
});

test('Esmeralda: el muelle está en la orilla y las islas en el mar, con rutas que no cruzan tierra', () => {
  const dock = layout.dockPos;
  const d = coastDistance(shape, dock.x, dock.z);
  assert.ok(d > 2 && d < 10, `el muelle queda a ${d.toFixed(1)} m de la costa`);
  const maxCoast = shape.coast.radius * (1 + shape.coast.wobble * 1.9);
  for (const isl of layout.boatIslands) {
    const gap = Math.hypot(isl.center.x - shape.coast.x, isl.center.z - shape.coast.z) - isl.radius - maxCoast;
    assert.ok(gap > 20, `${isl.name} queda a ${gap.toFixed(0)} m de la isla principal`);
    const islDock = { x: isl.center.x + isl.dockPos.x, z: isl.center.z + isl.dockPos.z };
    const path = [dock, ...(isl.seaRoute ?? []), islDock];
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      for (let t = 0.15; t <= 1; t += 0.05) {
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        if (i === 0 && t < 0.2) continue;
        assert.ok(!isOnLand(shape, x, z, -4), `la ruta a ${isl.name} cruza tierra en ${x.toFixed(0)}, ${z.toFixed(0)}`);
      }
    }
  }
});

test('Esmeralda: el límite de la isla sigue la costa y nadie queda dentro del castillo', () => {
  for (let a = 0; a < Math.PI * 2; a += 0.3) {
    const far = { x: shape.coast.x + Math.cos(a) * 600, z: shape.coast.z + Math.sin(a) * 600 };
    const c = clampToPlayableIsland(far.x, far.z, 'emerald', 0.7);
    const d = coastDistance(shape, c.x, c.z);
    assert.ok(Math.abs(d - (shape.playableInset + 0.7)) < 0.5, `ángulo ${a.toFixed(1)}: queda a ${d.toFixed(2)} m de la costa`);
  }
  const inCastle = clampToPlayableIsland(0.5, 0.2, 'emerald', 0.7);
  assert.ok(Math.hypot(inCastle.x, inCastle.z) >= 5.69);
  assert.ok(coastRadiusAt(shape, 0) > 0);
});

test('Esmeralda: campo de batalla casi plano, lago hundido y mar profundo', () => {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let x = -170; x <= -70; x += 10) {
    for (let z = -170; z <= -110; z += 10) {
      const y = groundHeightAt(x, z, 'emerald');
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  assert.ok(maxY - minY < 1.0, `el campo de batalla varía ${(maxY - minY).toFixed(2)} m`);
  const lake = shape.ambushLake;
  assert.ok(groundHeightAt(lake.x, lake.z, 'emerald') < lake.waterY - 0.35);
  assert.ok(groundHeightAt(shape.coast.x + 400, shape.coast.z, 'emerald') < -1.5);
});

test('Esmeralda: misiones con el orden del mapa nuevo y cuevas que se abren la misma noche', () => {
  const missions = getMissions('emerald');
  assert.deepEqual(new Set(missions.map((m) => m.id)), new Set(MISSIONS.map((m) => m.id)));
  for (let i = 1; i < missions.length; i++) {
    assert.ok(missions[i].unlockNight >= missions[i - 1].unlockNight, 'misiones fuera de orden de noche');
  }
  for (const m of missions) {
    if (m.targetKind !== 'cave_clear') continue;
    const cave = layout.caves.find((c) => c.id === m.targetId);
    assert.ok(cave, `la misión ${m.id} apunta a una cueva que no existe`);
    assert.equal(cave.unlockNight, m.unlockNight, `${cave.name}: la cueva y su misión se abren en noches distintas`);
  }
  const fosa = layout.caves.find((c) => c.id === 'cave_east');
  assert.equal(fosa?.name, 'Fosa Profunda');
  assert.equal(fosa?.unlockNight, 1);
  assert.deepEqual(
    getMissions('fjord').map((m) => m.id),
    MISSIONS.map((m) => m.id),
  );
});

test('Esmeralda: las rutas no atraviesan campamentos ni el lago de la emboscada', () => {
  const lake = shape.ambushLake;
  for (const r of layout.portals) {
    for (let i = 0; i < r.waypoints.length - 1; i++) {
      const a = r.waypoints[i];
      const b = r.waypoints[i + 1];
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2);
      for (let s = 0; s <= n; s++) {
        const x = a.x + ((b.x - a.x) * s) / n;
        const z = a.z + ((b.z - a.z) * s) / n;
        assert.ok(Math.hypot(x - lake.x, z - lake.z) > lake.outerRadius + 6, `${r.id} pasa por el lago en ${x.toFixed(0)}, ${z.toFixed(0)}`);
        for (const zone of layout.outerZones) {
          const d = Math.hypot(x - zone.center.x, z - zone.center.z);
          assert.ok(d > 24, `${r.id} pasa a ${d.toFixed(0)} m de ${zone.name}`);
        }
      }
    }
  }
});
