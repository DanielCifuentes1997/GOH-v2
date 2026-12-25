import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BUILDINGS, getBiomeMapLayout, WEAPONS } from './config';
import { archerPosts, distanceToFortress, FORTRESS_ARCHERS, FortressArchers, fortressGates } from './FortressArchers';
import { groundHeightAt } from './rules';
import { fakeAudio as audio } from './testing/browserStubs';
import type { CombatAndFX, ProjectileOptions } from './CombatAndFX';
import type { BiomeId, Vec2 } from './types';

const BIOMES_TO_TEST: BiomeId[] = ['emerald', 'fjord', 'crater'];

test('Arqueros: alcanzan más que las armas del héroe y no molestan en cuevas, campamentos ni muelles', () => {
  for (const w of Object.values(WEAPONS)) assert.ok(FORTRESS_ARCHERS.range > w.range + 5, `${w.name} les gana en alcance`);
  for (const b of Object.values(BUILDINGS)) {
    for (const lvl of b.levels) assert.ok((lvl.range ?? 0) < FORTRESS_ARCHERS.range, `${b.name} les gana en alcance`);
  }
  for (const biome of BIOMES_TO_TEST) {
    const layout = getBiomeMapLayout(biome);
    const f = layout.fortress!;
    const safe = (p: Vec2, label: string) => {
      const d = distanceToFortress(f, p.x, p.z);
      assert.ok(d > FORTRESS_ARCHERS.range + 6, `${biome}: ${label} queda a ${d.toFixed(0)} m de los arqueros`);
    };
    for (const z of layout.outerZones) {
      safe(z.center, z.name);
      safe(z.chestPos, `el cofre de ${z.name}`);
      for (const n of z.resourceNodes) safe(n.pos, `un recurso de ${z.name}`);
    }
    for (const c of layout.caves) safe(c.entrancePos, c.name);
    safe(layout.dockPos, 'el embarque');
  }
});

test('Cráter: se puede subir por la espiral hasta el saliente sin entrar al alcance de los arqueros', () => {
  const layout = getBiomeMapLayout('crater');
  const f = layout.fortress!;
  const launch = layout.glide!.launch;
  const spiral = layout.portals[0].waypoints.slice(0, layout.portals[0].musterIndex);
  // Del pie del volcán hacia arriba hasta el punto de la espiral más cercano al saliente.
  const top = spiral.reduce((b, p, i) => (Math.hypot(p.x - launch.x, p.z - launch.z) < Math.hypot(spiral[b].x - launch.x, spiral[b].z - launch.z) ? i : b), 0);
  assert.ok(top > 5);
  for (const p of [...spiral.slice(top), launch]) {
    assert.ok(distanceToFortress(f, p.x, p.z) > FORTRESS_ARCHERS.range + 3, `el camino pasa a ${distanceToFortress(f, p.x, p.z).toFixed(0)} m`);
  }
});

test('Arqueros: hay en los cuatro lados y ninguno tapa una puerta', () => {
  for (const biome of BIOMES_TO_TEST) {
    const layout = getBiomeMapLayout(biome);
    const f = layout.fortress!;
    const posts = archerPosts(layout);
    assert.ok(posts.length >= 12 && posts.length <= 24, `${biome}: ${posts.length} arqueros`);
    assert.ok(posts.some((p) => p.x < f.pos.x - 20) && posts.some((p) => p.x > f.pos.x + 20));
    assert.ok(posts.some((p) => p.z < f.pos.z - 15) && posts.some((p) => p.z > f.pos.z + 15));
    for (const g of fortressGates(layout)) {
      for (const p of posts) assert.ok(Math.hypot(p.x - f.pos.x - g.x, p.z - f.pos.z - g.z) > 5);
    }
  }
  assert.equal(fortressGates(getBiomeMapLayout('crater')).length, 1, 'en el Cráter las tres rutas salen por la misma puerta');
});

// El héroe se queda quieto (o corre) a cierta distancia de la muralla sur durante unos segundos.
function underFire(distance: number, seconds: number, move?: (t: number) => Vec2) {
  const layout = getBiomeMapLayout('crater');
  const f = layout.fortress!;
  const archers = new FortressArchers(layout, 'crater', 'normal');
  const flying: Array<{ opts: ProjectileOptions; land: number }> = [];
  let now = 0;
  const combat = {
    spawnBurst: () => {},
    spawnProjectile: (opts: ProjectileOptions) => flying.push({ opts, land: now + opts.start.distanceTo(opts.targetPos) / opts.speed }),
  } as unknown as CombatAndFX;
  const base = { x: f.pos.x + 4, z: f.pos.z + f.depth / 2 + distance };
  let damage = 0;
  let hits = 0;
  const hero = {
    pos: new THREE.Vector3(base.x, 0, base.z),
    isAlive: () => true,
    takeDamage: (n: number) => {
      damage += n;
      hits++;
    },
  };
  for (; now < seconds; now += 1 / 30) {
    const m = move?.(now) ?? { x: 0, z: 0 };
    hero.pos.set(base.x + m.x, groundHeightAt(base.x + m.x, base.z + m.z, 'crater'), base.z + m.z);
    archers.update(1 / 30, { hero: { ...hero }, soldiers: [], damageSoldier: () => {} }, combat, audio);
    for (let i = flying.length - 1; i >= 0; i--) {
      if (flying[i].land > now) continue;
      flying[i].opts.onImpact(flying[i].opts.targetPos);
      flying.splice(i, 1);
    }
  }
  return { damage, hits, inRange: archers.heroInRange };
}

test('Arqueros: fuera del alcance no disparan; cerca de la muralla duele mucho más que en el borde', () => {
  assert.equal(underFire(38, 8).hits, 0);
  assert.equal(underFire(38, 8).inRange, false);
  const edge = underFire(32, 8);
  const close = underFire(6, 8);
  assert.ok(edge.hits > 0 && edge.inRange);
  assert.ok(close.damage > edge.damage * 1.6, `borde ${edge.damage}, cerca ${close.damage}`);
  assert.ok(close.damage / 8 > 25, `cerca solo quita ${(close.damage / 8).toFixed(0)} por segundo`);
});

test('Arqueros: corriendo en línea recta aciertan y en zigzag casi no', () => {
  const straight = underFire(15, 6, (t) => ({ x: -34 + t * 11.4, z: 0 }));
  const zigzag = underFire(15, 6, (t) => ({ x: Math.abs(((t * 1.6) % 2) - 1) * 7, z: 0 }));
  assert.ok(straight.hits > zigzag.hits * 1.5, `recta ${straight.hits}, zigzag ${zigzag.hits}`);
});
