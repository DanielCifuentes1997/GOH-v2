import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { allyCover } from './AllyFade';

const v = (x: number, z: number, y = 0) => new THREE.Vector3(x, y, z);
const camera = v(0, 4.4, 2);
const hero = v(0, 0);

test('una tropa entre la cámara y el héroe, o pegada a la cámara, se quita de la vista', () => {
  assert.equal(allyCover(camera, hero, v(0.3, 2)), 1);
  assert.equal(allyCover(camera, hero, v(0.5, 5)), 1);
});

test('las tropas a los lados, adelante del héroe o detrás de la cámara se ven completas', () => {
  for (const at of [v(3.5, 2), v(0, -3), v(-2, -1), v(0, 8.5), v(2.5, 7.6)]) assert.equal(allyCover(camera, hero, at), 0);
});

test('por los ojos del héroe solo se quita la que está encima', () => {
  const eyes = v(0, 0, 2);
  assert.equal(allyCover(eyes, hero, v(0, -5)), 0);
  assert.equal(allyCover(eyes, hero, v(0.4, -0.9)), 1);
});
