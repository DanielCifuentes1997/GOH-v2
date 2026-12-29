import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIOME_ORDER } from './config';
import { chooseSmithySpot } from './Smithy';
import type { ObstacleCircle, Vec2 } from './types';

const gap = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

test('la herrería queda en el patio sin tapar la salida del castillo', () => {
  for (const biome of BIOME_ORDER) {
    const spot = chooseSmithySpot(biome, [], []);
    assert.ok(Math.hypot(spot.x, spot.z) < 12);
    assert.ok(gap(spot, { x: 0, z: 8.2 }) > 4, `${biome}: el héroe aparece encima`);
  }
});

test('en una partida guardada se corre si ya hay un edificio o un árbol en el lugar', () => {
  const first = chooseSmithySpot('emerald', [], []);
  const besideBuilding = chooseSmithySpot('emerald', [first], []);
  assert.ok(gap(first, besideBuilding) >= 5.3);

  const tree: ObstacleCircle = { ...first, radius: 1.5, kind: 'tree' };
  assert.ok(gap(first, chooseSmithySpot('emerald', [], [tree])) > 4);

  // Patio lleno: busca más afuera en vez de montarse sobre un edificio.
  const courtyard = Array.from({ length: 12 }, (_, i) => ({ x: Math.cos(i * 0.5236) * 9.5, z: Math.sin(i * 0.5236) * 9.5 }));
  const outside = chooseSmithySpot('emerald', courtyard, []);
  assert.ok(courtyard.every((f) => gap(f, outside) >= 5.3));
});
