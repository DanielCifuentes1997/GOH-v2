import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCameraBlocked, type CameraSpace } from './CameraObstacles';

const open: CameraSpace = { groundY: () => 0, cave: null, buildings: [], walls: [], fortress: null, rocks: [] };

test('la cámara no baja del suelo ni entra al castillo, a un edificio o a la muralla', () => {
  assert.equal(isCameraBlocked(open, 20, 2, 0), false);
  assert.equal(isCameraBlocked(open, 20, 0.1, 0), true, 'bajo el suelo');
  assert.equal(isCameraBlocked(open, 3, 2, 0), true, 'castillo');
  assert.equal(isCameraBlocked(open, 3, 30, 0), false, 'por encima del castillo');
  const town = { ...open, buildings: [{ x: 20, z: 0 }] };
  assert.equal(isCameraBlocked(town, 21, 2, 0), true, 'edificio');
  assert.equal(isCameraBlocked(town, 25, 2, 0), false);
  const wall = { a: { x: 10, z: 10 }, b: { x: 20, z: 10 }, isGate: false, hp: 50 } as CameraSpace['walls'][number];
  assert.equal(isCameraBlocked({ ...open, walls: [wall] }, 15, 2, 10.5), true, 'muralla');
  assert.equal(isCameraBlocked({ ...open, walls: [{ ...wall, hp: 0 }] }, 15, 2, 10.5), false, 'tramo caído');
});

test('en una cueva redonda no atraviesa las paredes y los troncos delgados no la frenan', () => {
  const cave: CameraSpace = { ...open, buildings: null, cave: { radius: 22 } };
  assert.equal(isCameraBlocked(cave, 0, 2, 0), false);
  assert.equal(isCameraBlocked(cave, 21.8, 2, 0), true);
  const forest = { ...open, rocks: [{ x: 30, z: 0, radius: 0.5 }, { x: 40, z: 0, radius: 1.4 }] };
  assert.equal(isCameraBlocked(forest, 30, 1.8, 0), false, 'tronco');
  assert.equal(isCameraBlocked(forest, 40, 1.8, 0), true, 'roca');
  assert.equal(isCameraBlocked(forest, 40, 3, 0), false, 'por encima de la roca');
});
