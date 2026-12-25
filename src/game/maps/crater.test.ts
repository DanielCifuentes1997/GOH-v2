import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { DANGER_RING_RADII, FAST_MARCH_SPEED_MULT, getBiomeMapLayout, getMissions, MISSIONS } from '../config';
import {
  clampToPlayableIsland,
  getDistanceDangerMultiplier,
  getFastMarchMultiplier,
  getTerrainRegionAt,
  groundHeightAt,
  remoteIslandGroundHeight,
} from '../rules';
import type { Vec2 } from '../types';
import { getGlidePose } from '../Voyage';
import { CRATER_FORTRESS, CRATER_GLIDE_LAUNCH, CRATER_SHAPE } from './crater';
import { ESMERALDA_FORTRESS } from './esmeralda';
import { FIORDO_FORTRESS } from './fiordo';
import { distanceDangerMultiplier } from './guardedLoot';
import { buildSharedIslandLayout } from './sharedIslandLayout';
import { calderaRimCrags } from '../VolcanoScenery';
import { bridgeAt, clampToShape, coastDistance, isOnLand, lavaDistance, lavaRiverLevelAt, lavaRiverSurface, shapeTerrainHeight } from './worldShape';

const shape = CRATER_SHAPE;
const volcano = shape.volcano!;
const layout = getBiomeMapLayout('crater');

function assertWalkable(p: Vec2, label: string, margin = shape.playableInset + 2): void {
  const d = coastDistance(shape, p.x, p.z);
  assert.ok(d >= margin, `${label} (${p.x}, ${p.z}) queda a ${d.toFixed(1)} m del mar de lava`);
  const lava = lavaDistance(shape, p.x, p.z);
  assert.ok(lava >= 4, `${label} (${p.x}, ${p.z}) queda a ${lava.toFixed(1)} m de un río de lava`);
  const c = clampToShape(shape, p.x, p.z, 0.7);
  assert.ok(Math.hypot(c.x - p.x, c.z - p.z) < 0.01, `${label} queda fuera de la zona caminable`);
}

// Metros desde el punto hasta la muralla de la fortaleza.
function wallDistance(p: Vec2): number {
  const f = CRATER_FORTRESS;
  const dx = Math.max(0, Math.abs(p.x - f.pos.x) - f.width / 2);
  const dz = Math.max(0, Math.abs(p.z - f.pos.z) - f.depth / 2);
  return Math.hypot(dx, dz);
}

function samples(path: Vec2[], step: number, fn: (x: number, z: number, i: number) => void): void {
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step));
    for (let s = 0; s <= n; s++) fn(a.x + ((b.x - a.x) * s) / n, a.z + ((b.z - a.z) * s) / n, i);
  }
}

test('Cráter: el castillo queda en el sur con espacio para construir y la fortaleza en la caldera del volcán', () => {
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 18) {
    const x = Math.cos(a) * 60;
    const z = Math.sin(a) * 60;
    assert.ok(isOnLand(shape, x, z, shape.playableInset), `la zona edificable (60 m) toca la lava en ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
  for (let r = 0; r <= 36; r += 6) assert.equal(groundHeightAt(r * 0.8, -r * 0.6, 'crater'), 1.6);

  const f = CRATER_FORTRESS.pos;
  const dist = Math.hypot(f.x, f.z);
  assert.ok(dist > 380 && dist < 450, `fortaleza a ${dist.toFixed(0)} m del castillo`);
  // Toda la fortaleza cabe en el piso de la caldera, lejos del lago de lava.
  const half = Math.hypot(CRATER_FORTRESS.width / 2, CRATER_FORTRESS.depth / 2);
  assert.ok(Math.hypot(f.x - volcano.x, f.z - volcano.z) + half < volcano.floorRadius, 'la fortaleza no cabe en la caldera');
  assert.ok(lavaDistance(shape, f.x, f.z) > half + 4, 'la fortaleza toca el lago de lava');

  const plain = groundHeightAt(0, -205, 'crater');
  const rim = groundHeightAt(volcano.x, volcano.z + volcano.rimRadius, 'crater');
  const floor = groundHeightAt(f.x, f.z, 'crater');
  assert.ok(rim > plain + 20, `la cresta del volcán está a ${(rim - plain).toFixed(1)} m sobre la llanura`);
  assert.ok(floor < rim - 1.5 && floor > rim - 4, 'el piso de la caldera queda un poco más bajo que la cresta');
  const lake = volcano.lavaLake;
  assert.ok(groundHeightAt(lake.x, lake.z, 'crater') < floor - 1, 'el lago de lava está hundido en la caldera');

  assert.equal(getTerrainRegionAt(f.x, f.z, 'main', 'crater').id, 'mountains');
  assert.equal(getTerrainRegionAt(0, -205, 'main', 'crater').id, 'battlefield');
  assert.equal(getTerrainRegionAt(-200, -155, 'main', 'crater').name, 'Campos de Ceniza');
  assert.equal(getTerrainRegionAt(200, -165, 'main', 'crater').name, 'Bosque Calcinado');
  assert.equal(getTerrainRegionAt(90, -60, 'main', 'crater').name, 'Costa de Obsidiana');
});

test('Cráter: campamentos, cuevas y recursos quedan en tierra caminable, fuera de la lava', () => {
  for (const z of layout.outerZones) {
    assertWalkable(z.chestPos, `cofre de ${z.name}`);
    z.guardians.forEach((g, i) => assertWalkable(g.pos, `guardián ${i} de ${z.name}`));
    z.resourceNodes.forEach((n, i) => assertWalkable(n.pos, `recurso ${i} de ${z.name}`));
  }
  for (const c of layout.caves) assertWalkable(c.entrancePos, `entrada de ${c.name}`);
  assert.equal(new Set(layout.outerZones.map((z) => z.id)).size, layout.outerZones.length, 'ids de campamentos repetidos');
  assert.equal(layout.outerZones.length, 13);
  assert.deepEqual(new Set(layout.caves.map((c) => c.id)), new Set(['cave_north', 'cave_east', 'cave_abyss', 'cave_magma']));
});

test('Cráter: los 7 campamentos de siempre conservan su lugar en la lista y su peligro', () => {
  const legacy = buildSharedIslandLayout('crater').outerZones;
  for (let i = 0; i < 7; i++) {
    const now = layout.outerZones[i];
    assert.equal(now.id, legacy[i].id, `el campamento ${i} cambió de lugar en la lista (las misiones apuntan a chest_${i})`);
    now.guardians.forEach((g, j) => {
      const before = legacy[i].guardians[j];
      assert.equal(
        getDistanceDangerMultiplier(g.pos.x, g.pos.z, 'main', 'crater'),
        distanceDangerMultiplier(before.pos.x, before.pos.z, 'main', DANGER_RING_RADII),
        `${now.name}: cambió el multiplicador de peligro del guardián ${j}`,
      );
    });
  }
});

test('Cráter: la ruta del centro baja por el camino en espiral, da la vuelta completa al volcán y cruza los ríos por los puentes', () => {
  const center = layout.portals.find((r) => r.id === 'r_center')!;
  // Ángulo recorrido alrededor del volcán mientras está en sus laderas.
  let turned = 0;
  let prev: number | null = null;
  const crossed = new Set<string>();
  samples(center.waypoints, 2, (x, z) => {
    const br = bridgeAt(shape, x, z);
    if (br) crossed.add(`${br.a.x},${br.a.z}`);
    if (Math.hypot(x - volcano.x, z - volcano.z) > volcano.baseRadius) return;
    const a = Math.atan2(x - volcano.x, z - volcano.z);
    if (prev !== null) {
      let d = a - prev;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      turned += d;
    }
    prev = a;
  });
  assert.ok(Math.abs(turned) > Math.PI * 1.9, `la espiral solo da ${((Math.abs(turned) / Math.PI) * 180).toFixed(0)}°`);
  assert.equal(shape.bridges?.length, 2, 'un puente por cada río de lava');
  assert.equal(crossed.size, 2, 'la espiral cruza los dos puentes');
  // Entra a la caldera por la cresta sur, frente a la puerta de la fortaleza.
  const first = center.waypoints[1];
  assert.ok(Math.abs(first.x - volcano.x) < 1 && first.z > volcano.z, 'la espiral empieza en la cresta sur');
});

test('Cráter: las rutas salen de la fortaleza, van por tierra, no pisan la lava fuera de los puentes y se pueden caminar', () => {
  assert.equal(layout.portals.length, 3);
  for (const r of layout.portals) {
    const f = CRATER_FORTRESS.pos;
    const gateDist = Math.hypot(r.pos.x - f.x, r.pos.z - f.z);
    assert.ok(gateDist > 24 && gateDist < 30, `${r.id}: puerta a ${gateDist.toFixed(1)} m del centro de la fortaleza`);
    assert.deepEqual(r.waypoints[0], r.pos);
    assert.deepEqual(r.waypoints[r.waypoints.length - 1], { x: 0, z: 0 });
    let prevY: number | null = null;
    let prevSeg = -1;
    samples(r.waypoints, 2, (x, z, seg) => {
      if (!bridgeAt(shape, x, z)) {
        assert.ok(isOnLand(shape, x, z, shape.playableInset), `${r.id} pasa por el mar en ${x.toFixed(0)}, ${z.toFixed(0)}`);
        assert.ok(lavaDistance(shape, x, z) > 3, `${r.id} pisa la lava en ${x.toFixed(0)}, ${z.toFixed(0)}`);
      }
      const c = clampToShape(shape, x, z, 0.7);
      assert.ok(Math.hypot(x, z) < 8 || Math.hypot(c.x - x, c.z - z) < 0.01, `${r.id}: el límite saca a los enemigos de la ruta en ${x.toFixed(0)}, ${z.toFixed(0)}`);
      const y = groundHeightAt(x, z, 'crater');
      if (prevY !== null && seg === prevSeg) {
        assert.ok(Math.abs(y - prevY) / 2 < 0.55, `${r.id}: pendiente de ${((y - prevY) / 2).toFixed(2)} en ${x.toFixed(0)}, ${z.toFixed(0)}`);
      }
      prevY = y;
      prevSeg = seg;
    });
  }
});

test('Cráter: las rutas no atraviesan campamentos ni la charca de la emboscada', () => {
  const lake = shape.ambushLake;
  for (const r of layout.portals) {
    samples(r.waypoints, 2, (x, z) => {
      const toLake = Math.hypot(x - lake.x, z - lake.z);
      assert.ok(toLake > lake.outerRadius + 6, `${r.id} pasa a ${toLake.toFixed(0)} m de la charca`);
      for (const zone of layout.outerZones) {
        const d = Math.hypot(x - zone.center.x, z - zone.center.z);
        assert.ok(d > 24, `${r.id} pasa a ${d.toFixed(0)} m de ${zone.name}`);
      }
    });
  }
});

test('Cráter: la lava no se camina; los puentes de la espiral sí, por encima de la lava', () => {
  for (const river of shape.lavaRivers ?? []) {
    for (const p of river.pts.slice(1, -1)) {
      if (bridgeAt(shape, p.x, p.z, 1)) continue;
      const c = clampToShape(shape, p.x, p.z, 0.7);
      assert.ok(lavaDistance(shape, c.x, c.z) > 0, `se puede pisar el río de lava en ${p.x}, ${p.z}`);
    }
  }
  const lake = volcano.lavaLake;
  const out = clampToShape(shape, lake.x, lake.z, 0.7);
  assert.ok(Math.hypot(out.x - lake.x, out.z - lake.z) > lake.radius, 'se puede pisar el lago de lava');
  for (const br of shape.bridges ?? []) {
    const mid = { x: (br.a.x + br.b.x) / 2, z: (br.a.z + br.b.z) / 2 };
    assert.ok(lavaDistance(shape, mid.x, mid.z) < 0, 'el centro del puente está sobre la lava');
    assert.ok(lavaDistance(shape, br.a.x, br.a.z) > 3 && lavaDistance(shape, br.b.x, br.b.z) > 3, 'los extremos del puente están en tierra');
    const onDeck = clampToShape(shape, mid.x, mid.z, 0.7);
    assert.ok(Math.hypot(onDeck.x - mid.x, onDeck.z - mid.z) < 0.01, 'en el puente se camina libre');
    assert.ok(groundHeightAt(mid.x, mid.z, 'crater') > groundHeightAt(mid.x + 30, mid.z + 30, 'crater') - 30, 'altura de la tabla razonable');
  }
});

test('Cráter: el saliente del planeador queda fuera del alcance de las murallas, entre los ríos de lava', () => {
  const launch = CRATER_GLIDE_LAUNCH;
  assert.deepEqual(layout.glide?.launch, launch);
  assert.deepEqual(layout.dockPos, launch);
  assertWalkable(launch, 'saliente del planeador');
  assert.ok(wallDistance(launch) > 40, `el saliente queda a ${wallDistance(launch).toFixed(0)} m de las murallas`);
  // Entre los dos ríos: al norte del lago y con un río a cada lado.
  assert.ok(launch.z < volcano.lavaLake.z, 'el saliente está al norte del lago de lava');
  for (const side of [-1, 1]) {
    let hitLava = false;
    for (let d = 2; d < 120 && !hitLava; d += 1) hitLava = lavaDistance(shape, launch.x + side * d, launch.z) < 0;
    assert.ok(hitLava, `no hay río de lava al ${side < 0 ? 'oeste' : 'este'} del saliente`);
  }
  const rp = layout.glide!.returnPoint;
  assertWalkable(rp, 'portal de llegada');
  const r = Math.hypot(rp.x, rp.z);
  assert.ok(r > 40 && r < 64, `el portal de llegada queda a ${r.toFixed(0)} m del castillo`);
});

test('Cráter: tres islas en el mar de lava y el planeo pasa por encima del terreno', () => {
  const maxCoast = shape.coast.radius * (1 + shape.coast.wobble * 1.9);
  assert.equal(layout.boatIslands.length, 3);
  assert.deepEqual(
    layout.boatIslands.map((i) => [i.id, i.unlockNight]),
    [
      ['island_smuggler', 2],
      ['island_relic', 4],
      ['island_ash', 5],
    ],
  );
  const ids = layout.boatIslands.flatMap((i) => [i.id, ...i.chests.map((c) => c.id), ...i.caves.flatMap((c) => [c.id, ...c.chests.map((x) => x.id)])]);
  assert.equal(new Set(ids).size, ids.length, 'ids repetidos entre islas');
  const ash = layout.boatIslands[2];
  assert.ok(ash.caves.every((c) => c.parentLocation === 'island_ash'));

  const launchY = groundHeightAt(CRATER_GLIDE_LAUNCH.x, CRATER_GLIDE_LAUNCH.z, 'crater');
  const start = new THREE.Vector3(CRATER_GLIDE_LAUNCH.x, launchY + 0.1, CRATER_GLIDE_LAUNCH.z - 3);
  for (const isl of layout.boatIslands) {
    const gap = Math.hypot(isl.center.x - shape.coast.x, isl.center.z - shape.coast.z) - isl.radius - maxCoast;
    assert.ok(gap > 20, `${isl.name} queda a ${gap.toFixed(0)} m de la isla principal`);
    const end = new THREE.Vector3(
      isl.center.x + isl.dockPos.x,
      remoteIslandGroundHeight(isl.dockPos.x, isl.dockPos.z, isl.radius),
      isl.center.z + isl.dockPos.z,
    );
    for (let t = 0; t <= 1; t += 0.01) {
      const pose = getGlidePose(start, end, t, 0);
      // Al salir del saliente y al aterrizar va pegado al suelo; en el resto, bien alto.
      const fromStart = Math.hypot(pose.boatX - start.x, pose.boatZ - start.z);
      const toEnd = Math.hypot(pose.boatX - end.x, pose.boatZ - end.z);
      if (fromStart < 15 || toEnd < 15) continue;
      const ground = Math.max(-0.35, groundHeightAt(pose.boatX, pose.boatZ, 'crater'));
      assert.ok(pose.boatY > ground + 3, `planeando a ${isl.name} se choca con el terreno en ${pose.boatX.toFixed(0)}, ${pose.boatZ.toFixed(0)}`);
      assert.ok(wallDistance({ x: pose.boatX, z: pose.boatZ }) > 10, `el planeo a ${isl.name} pasa sobre la fortaleza`);
    }
  }
});

test('Marcha rápida: al doble cerca de la fortaleza (o bajando el volcán) y normal lejos, en los tres mapas', () => {
  assert.equal(FAST_MARCH_SPEED_MULT, 2);
  assert.equal(getFastMarchMultiplier(volcano.x + 100, volcano.z, 'crater'), 2);
  assert.equal(getFastMarchMultiplier(0, -205, 'crater'), 1);
  assert.equal(getFastMarchMultiplier(ESMERALDA_FORTRESS.pos.x + 150, ESMERALDA_FORTRESS.pos.z, 'emerald'), 2);
  assert.equal(getFastMarchMultiplier(0, -60, 'emerald'), 1);
  assert.equal(getFastMarchMultiplier(FIORDO_FORTRESS.pos.x, FIORDO_FORTRESS.pos.z + 150, 'fjord'), 2);
  assert.equal(getFastMarchMultiplier(0, -60, 'fjord'), 1);
  // Toda la espiral queda dentro de la zona rápida.
  const center = layout.portals.find((r) => r.id === 'r_center')!;
  const spiral = center.waypoints.filter((p) => Math.hypot(p.x - volcano.x, p.z - volcano.z) <= volcano.baseRadius);
  assert.ok(spiral.length > 40 && spiral.every((p) => getFastMarchMultiplier(p.x, p.z, 'crater') === 2));
});

test('Cráter: el límite de la isla sigue la costa', () => {
  for (let a = 0; a < Math.PI * 2; a += 0.3) {
    const far = { x: shape.coast.x + Math.cos(a) * 700, z: shape.coast.z + Math.sin(a) * 700 };
    const c = clampToPlayableIsland(far.x, far.z, 'crater', 0.7);
    assert.ok(coastDistance(shape, c.x, c.z) > 0, `ángulo ${a.toFixed(1)}: queda en el mar de lava`);
  }
});

test('Cráter: campo de batalla casi plano y charca de la emboscada hundida', () => {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let x = -60; x <= 60; x += 10) {
    for (let z = -235; z <= -175; z += 10) {
      const y = groundHeightAt(x, z, 'crater');
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  assert.ok(maxY - minY < 1.0, `el campo de batalla varía ${(maxY - minY).toFixed(2)} m`);
  const lake = shape.ambushLake;
  assert.ok(groundHeightAt(lake.x, lake.z, 'crater') < lake.waterY - 0.35, 'la charca está hundida');
});

test('Cráter: misiones con los lugares del volcán, la tercera isla y cuevas que se abren la misma noche', () => {
  const missions = getMissions('crater');
  assert.deepEqual(
    missions.map((m) => m.id),
    [...MISSIONS.map((m) => m.id), 'm_island_ash'],
  );
  for (const m of missions) {
    if (m.targetKind === 'cave_clear') {
      const cave = layout.caves.find((c) => c.id === m.targetId);
      assert.ok(cave, `la misión ${m.id} apunta a una cueva que no existe`);
      assert.equal(cave.unlockNight, m.unlockNight, `${cave.name}: la cueva y su misión se abren en noches distintas`);
    }
    if (m.targetKind === 'island_clear') {
      const isl = layout.boatIslands.find((i) => i.id === m.targetId);
      assert.ok(isl, `la misión ${m.id} apunta a una isla que no existe`);
      assert.equal(isl.unlockNight, m.unlockNight);
    }
  }
  assert.equal(missions.find((m) => m.id === 'm_cave_north')?.title, 'Incursión a la Grieta de Azufre');
});

test('Cráter: la lava de los ríos se ve sobre su cauce, baja hasta el mar y no tapa los puentes', () => {
  assert.equal(shape.lavaRivers?.length, 2);
  for (const river of shape.lavaRivers ?? []) {
    const line = lavaRiverSurface(shape, river);
    line.forEach((p, i) => {
      const bed = shapeTerrainHeight(shape, p.x, p.z);
      assert.ok(p.y > bed + 0.1, `la lava queda bajo el cauce en ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
      if (i > 0) assert.ok(p.y <= line[i - 1].y + 0.001, `la lava sube en ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    });
    assert.ok(line[line.length - 1].y < 0.5, 'el río llega al nivel del mar de lava');
  }
  for (const br of shape.bridges ?? []) {
    const len = Math.hypot(br.b.x - br.a.x, br.b.z - br.a.z);
    const ux = (br.b.x - br.a.x) / len;
    const uz = (br.b.z - br.a.z) / len;
    for (let along = 0; along <= len; along += 0.5) {
      for (const side of [-3.4, 0, 3.4]) {
        const x = br.a.x + ux * along - uz * side;
        const z = br.a.z + uz * along + ux * side;
        const lava = lavaRiverLevelAt(shape, x, z);
        const floor = groundHeightAt(x, z, 'crater');
        assert.ok(lava === null || floor > lava, `la lava (${lava?.toFixed(2)}) tapa el puente (${floor.toFixed(2)}) en ${x.toFixed(0)}, ${z.toFixed(0)}`);
      }
    }
  }
});

test('Cráter: los riscos de la cresta dejan libres las rutas, el saliente y los campamentos, y se puede pasar entre ellos', () => {
  const routeDistance = (x: number, z: number) => {
    let best = Infinity;
    for (const r of layout.portals) samples(r.waypoints, 1, (px, pz) => (best = Math.min(best, Math.hypot(px - x, pz - z))));
    return best;
  };
  const crags = calderaRimCrags(shape, routeDistance, CRATER_GLIDE_LAUNCH);
  assert.ok(crags.length >= 12, `solo hay ${crags.length} riscos`);
  crags.forEach((c, i) => {
    const at = `el risco de ${c.x.toFixed(0)}, ${c.z.toFixed(0)}`;
    assert.ok(routeDistance(c.x, c.z) - c.radius > 5, `${at} estorba en una ruta`);
    assert.ok(wallDistance(c) > c.radius + 2, `${at} toca la fortaleza`);
    assert.ok(Math.hypot(c.x - CRATER_GLIDE_LAUNCH.x, c.z - CRATER_GLIDE_LAUNCH.z) > 20, `${at} estorba en el saliente`);
    for (const zone of layout.outerZones) assert.ok(Math.hypot(c.x - zone.center.x, c.z - zone.center.z) > c.radius + 8, `${at} cae en ${zone.name}`);
    for (const cave of layout.caves) assert.ok(Math.hypot(c.x - cave.entrancePos.x, c.z - cave.entrancePos.z) > c.radius + 6, `${at} tapa ${cave.name}`);
    for (const d of crags.slice(i + 1)) assert.ok(Math.hypot(c.x - d.x, c.z - d.z) > c.radius + d.radius + 2, `${at} no deja pasar`);
  });
});
