import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DANGER_RING_RADII, getBiomeMapLayout, getMissions, MISSIONS } from '../config';
import { clampToPlayableIsland, getDistanceDangerMultiplier, getTerrainRegionAt, groundHeightAt } from '../rules';
import { distanceDangerMultiplier } from './guardedLoot';
import type { Vec2 } from '../types';
import { FIORDO_FORTRESS, FIORDO_SHAPE } from './fiordo';
import { buildSharedIslandLayout } from './sharedIslandLayout';
import { bridgeAt, channelDistance, clampToShape, coastDistance, ellipseNorm, isOnLand } from './worldShape';

const shape = FIORDO_SHAPE;
const layout = getBiomeMapLayout('fjord');

function assertWalkable(p: Vec2, label: string, margin = shape.playableInset + 2): void {
  const d = coastDistance(shape, p.x, p.z);
  assert.ok(d >= margin, `${label} (${p.x}, ${p.z}) queda a ${d.toFixed(1)} m del agua`);
  const c = clampToShape(shape, p.x, p.z, 0.7);
  assert.ok(Math.hypot(c.x - p.x, c.z - p.z) < 0.01, `${label} queda fuera de la zona caminable`);
}

test('Fiordo: el castillo queda en el sur con espacio para construir y la fortaleza en los montes', () => {
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 18) {
    const x = Math.cos(a) * 60;
    const z = Math.sin(a) * 60;
    assert.ok(isOnLand(shape, x, z, shape.playableInset), `la zona edificable (60 m) toca el agua en ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
  for (let r = 0; r <= 36; r += 6) assert.equal(groundHeightAt(r * 0.8, -r * 0.6, 'fjord'), 1.6);

  const f = FIORDO_FORTRESS.pos;
  const dist = Math.hypot(f.x, f.z);
  assert.ok(dist > 400 && dist < 450, `fortaleza a ${dist.toFixed(0)} m del castillo`);
  assertWalkable(f, 'fortaleza', 30);
  assert.ok(ellipseNorm(shape.plateau!, f.x, f.z) < 0.76, 'la fortaleza está en los montes');
  assert.ok(groundHeightAt(f.x, f.z, 'fjord') > 5.5, 'los montes son altos');
  assert.equal(getTerrainRegionAt(f.x, f.z, 'main', 'fjord').id, 'mountains');
  assert.equal(getTerrainRegionAt(-40, -205, 'main', 'fjord').id, 'battlefield');
  assert.equal(getTerrainRegionAt(-160, -370, 'main', 'fjord').name, 'Glaciar del Oeste');
  assert.equal(getTerrainRegionAt(-210, -110, 'main', 'fjord').name, 'Lago Congelado');
  assert.equal(getTerrainRegionAt(60, -150, 'main', 'fjord').name, 'Tundra del Reino');
});

test('Fiordo: campamentos, cuevas y recursos quedan en tierra caminable', () => {
  for (const z of layout.outerZones) {
    assertWalkable(z.chestPos, `cofre de ${z.name}`);
    z.guardians.forEach((g, i) => assertWalkable(g.pos, `guardián ${i} de ${z.name}`));
    z.resourceNodes.forEach((n, i) => assertWalkable(n.pos, `recurso ${i} de ${z.name}`));
  }
  for (const c of layout.caves) assertWalkable(c.entrancePos, `entrada de ${c.name}`);
  const ids = new Set(layout.outerZones.map((z) => z.id));
  assert.equal(ids.size, layout.outerZones.length, 'ids de campamentos repetidos');
  assert.equal(layout.outerZones.length, 11);
  const caveIds = new Set(layout.caves.map((c) => c.id));
  assert.deepEqual(caveIds, new Set(['cave_north', 'cave_east', 'cave_abyss', 'cave_mine']));
});

test('Fiordo: los 7 campamentos de siempre conservan su lugar en la lista y su peligro', () => {
  const legacy = buildSharedIslandLayout('fjord').outerZones;
  for (let i = 0; i < 7; i++) {
    const now = layout.outerZones[i];
    assert.equal(now.id, legacy[i].id, `el campamento ${i} cambió de lugar en la lista (las misiones apuntan a chest_${i})`);
    now.guardians.forEach((g, j) => {
      const before = legacy[i].guardians[j];
      assert.equal(
        getDistanceDangerMultiplier(g.pos.x, g.pos.z, 'main', 'fjord'),
        distanceDangerMultiplier(before.pos.x, before.pos.z, 'main', DANGER_RING_RADII),
        `${now.name}: cambió el multiplicador de peligro del guardián ${j}`,
      );
    });
  }
});

test('Fiordo: las rutas salen de la fortaleza, van por tierra, cruzan los fiordos por los puentes y se pueden caminar', () => {
  assert.equal(layout.portals.length, 3);
  const crossed = new Set<string>();
  for (const r of layout.portals) {
    const f = FIORDO_FORTRESS.pos;
    const gateDist = Math.hypot(r.pos.x - f.x, r.pos.z - f.z);
    assert.ok(gateDist > 24 && gateDist < 30, `${r.id}: puerta a ${gateDist.toFixed(1)} m del centro de la fortaleza`);
    assert.deepEqual(r.waypoints[0], r.pos);
    assert.deepEqual(r.waypoints[r.waypoints.length - 1], { x: 0, z: 0 });
    for (let i = 0; i < r.waypoints.length - 1; i++) {
      const a = r.waypoints[i];
      const b = r.waypoints[i + 1];
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2);
      const step = Math.hypot(b.x - a.x, b.z - a.z) / steps;
      let prevY = groundHeightAt(a.x, a.z, 'fjord');
      for (let s = 1; s <= steps; s++) {
        const x = a.x + ((b.x - a.x) * s) / steps;
        const z = a.z + ((b.z - a.z) * s) / steps;
        const br = bridgeAt(shape, x, z);
        if (br) crossed.add(`${br.a.x}`);
        else assert.ok(isOnLand(shape, x, z, shape.playableInset), `${r.id} pasa por el agua en ${x.toFixed(0)}, ${z.toFixed(0)}`);
        const c = clampToShape(shape, x, z, 0.7);
        assert.ok(Math.hypot(x, z) < 8 || Math.hypot(c.x - x, c.z - z) < 0.01, `${r.id}: el límite saca a los enemigos de la ruta en ${x.toFixed(0)}, ${z.toFixed(0)}`);
        const y = groundHeightAt(x, z, 'fjord');
        assert.ok(Math.abs(y - prevY) / step < 0.5, `${r.id}: pendiente de ${((y - prevY) / step).toFixed(2)} en ${x.toFixed(0)}, ${z.toFixed(0)}`);
        prevY = y;
      }
    }
  }
  assert.equal(crossed.size, 2, 'las rutas del oeste y del este cruzan cada una su puente');
});

test('Fiordo: las rutas no atraviesan campamentos ni el hueco del lago', () => {
  const lake = shape.ambushLake;
  for (const r of layout.portals) {
    for (let i = 0; i < r.waypoints.length - 1; i++) {
      const a = r.waypoints[i];
      const b = r.waypoints[i + 1];
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2);
      for (let s = 0; s <= steps; s++) {
        const x = a.x + ((b.x - a.x) * s) / steps;
        const z = a.z + ((b.z - a.z) * s) / steps;
        const toLake = Math.hypot(x - lake.x, z - lake.z);
        assert.ok(toLake > lake.outerRadius + 6, `${r.id} pasa a ${toLake.toFixed(0)} m del hueco del lago`);
        for (const zone of layout.outerZones) {
          const d = Math.hypot(x - zone.center.x, z - zone.center.z);
          assert.ok(d > 24, `${r.id} pasa a ${d.toFixed(0)} m de ${zone.name}`);
        }
      }
    }
  }
});

test('Fiordo: los fiordos son agua, los puentes los cruzan y no se puede caminar sobre el agua', () => {
  for (const ch of shape.channels ?? []) {
    for (const p of ch.pts) assert.ok(channelDistance(shape, p.x, p.z) < -10);
  }
  for (const br of shape.bridges ?? []) {
    const mid = { x: (br.a.x + br.b.x) / 2, z: (br.a.z + br.b.z) / 2 };
    assert.ok(!isOnLand(shape, mid.x, mid.z), 'el centro del puente está sobre el agua');
    assert.ok(isOnLand(shape, br.a.x, br.a.z, shape.playableInset) && isOnLand(shape, br.b.x, br.b.z, shape.playableInset));
    assert.ok(groundHeightAt(mid.x, mid.z, 'fjord') > 2, 'sobre el puente se camina en la tabla');
    const onDeck = clampToShape(shape, mid.x + 1, mid.z, 0.7);
    assert.ok(Math.hypot(onDeck.x - mid.x - 1, onDeck.z - mid.z) < 0.01, 'en el puente se camina libre');
    const beside = clampToShape(shape, mid.x + 12, mid.z, 0.7);
    assert.ok(coastDistance(shape, beside.x, beside.z) > 0 || bridgeAt(shape, beside.x, beside.z), 'al lado del puente no se camina en el agua');
  }
  const inHarbor = clampToShape(shape, -130, 75, 0.7);
  assert.ok(coastDistance(shape, inHarbor.x, inHarbor.z) > 0, 'el Fiordo del Puerto es agua');
});

test('Fiordo: el muelle está al fondo del Fiordo del Puerto y las islas en el mar, con rutas que no cruzan tierra', () => {
  const dock = layout.dockPos;
  const d = coastDistance(shape, dock.x, dock.z);
  assert.ok(d > 2 && d < 10, `el muelle queda a ${d.toFixed(1)} m del agua`);
  const yaw = layout.dockYaw ?? 0;
  const boat = { x: dock.x + Math.sin(yaw) * 8.4, z: dock.z + Math.cos(yaw) * 8.4 };
  assert.ok(coastDistance(shape, boat.x, boat.z) < -2, 'el barco queda en el agua');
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

test('Fiordo: el límite de la isla sigue la costa', () => {
  for (let a = 0; a < Math.PI * 2; a += 0.3) {
    const far = { x: shape.coast.x + Math.cos(a) * 700, z: shape.coast.z + Math.sin(a) * 700 };
    const c = clampToPlayableIsland(far.x, far.z, 'fjord', 0.7);
    const d = coastDistance(shape, c.x, c.z);
    assert.ok(d > 0, `ángulo ${a.toFixed(1)}: queda en el agua`);
  }
  const inCastle = clampToPlayableIsland(0.5, 0.2, 'fjord', 0.7);
  assert.ok(Math.hypot(inCastle.x, inCastle.z) >= 5.69);
});

test('Fiordo: llanura casi plana, lago congelado plano con el hueco hundido y glaciares altos', () => {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let x = -100; x <= 20; x += 10) {
    for (let z = -240; z <= -170; z += 10) {
      const y = groundHeightAt(x, z, 'fjord');
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  assert.ok(maxY - minY < 1.0, `la llanura varía ${(maxY - minY).toFixed(2)} m`);
  const lake = shape.ambushLake;
  assert.ok(groundHeightAt(lake.x, lake.z, 'fjord') < lake.waterY - 0.35, 'el hueco del hielo está hundido');
  for (const p of [
    { x: -250, z: -125 },
    { x: -210, z: -158 },
    { x: -175, z: -110 },
  ]) {
    const y = groundHeightAt(p.x, p.z, 'fjord');
    assert.ok(Math.abs(y - 1.6) < 0.25, `el hielo del lago no es plano en ${p.x}, ${p.z} (${y.toFixed(2)})`);
  }
  const plain = groundHeightAt(-40, -205, 'fjord');
  assert.ok(groundHeightAt(-160, -370, 'fjord') > plain + 0.6, 'el glaciar del oeste se eleva sobre la llanura');
  assert.ok(groundHeightAt(shape.coast.x + 420, shape.coast.z, 'fjord') < -1.5);
});

test('Fiordo: misiones con los lugares del fiordo y cuevas que se abren la misma noche', () => {
  const missions = getMissions('fjord');
  assert.deepEqual(
    missions.map((m) => [m.id, m.unlockNight, m.targetId]),
    MISSIONS.map((m) => [m.id, m.unlockNight, m.targetId]),
  );
  for (const m of missions) {
    if (m.targetKind !== 'cave_clear') continue;
    const cave = layout.caves.find((c) => c.id === m.targetId);
    assert.ok(cave, `la misión ${m.id} apunta a una cueva que no existe`);
    assert.equal(cave.unlockNight, m.unlockNight, `${cave.name}: la cueva y su misión se abren en noches distintas`);
  }
  assert.equal(missions.find((m) => m.id === 'm_cave_north')?.title, 'Incursión a la Cueva del Acantilado');
  assert.equal(layout.caves.find((c) => c.id === 'cave_mine')?.unlockNight, 6);
});
