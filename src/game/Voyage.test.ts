import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BIOMES } from './config';
import { groundHeightAt } from './rules';
import {
  BASE_VOYAGE_SECONDS,
  getCaveExitSpawn,
  getSailingPose,
  getSailingPoseOnPath,
  getVoyageDuration,
  planVoyage,
} from './Voyage';

const v = (x: number, z: number) => new THREE.Vector3(x, 0, z);
const islands = [
  { layout: { id: 'isla_a', name: 'Isla A', center: { x: 100, z: 0 }, radius: 30 }, dockPos: v(80, 0), boatAnchorPos: v(74, 0) },
  {
    layout: {
      id: 'isla_b',
      name: 'Isla B',
      center: { x: -300, z: 0 },
      radius: 30,
      seaRoute: [
        { x: 0, z: 200 },
        { x: -200, z: 200 },
      ],
    },
    dockPos: v(-280, 0),
    boatAnchorPos: v(-274, 0),
  },
];
const world = {
  mainBoatAnchorPos: v(10, -40),
  mainDockPos: v(8, -30),
  getBoatIslandById: (id: string) => islands.find((i) => i.layout.id === id),
} as never;

test('volver a la isla principal: el barco ancla en su punto y se desembarca junto al puerto', () => {
  const plan = planVoyage('main', world, 'emerald')!;
  assert.deepEqual(plan.endPos.toArray(), [10, 0, -40]);
  assert.equal(plan.disembarkPos.x, 5.5);
  assert.equal(plan.disembarkPos.z, -34.5);
  assert.equal(plan.disembarkPos.y, groundHeightAt(5.5, -34.5, 'emerald'));
  assert.equal(plan.destinationLabel, BIOMES.emerald.name);
});

test('ir a una isla remota: se desembarca 5,2 m desde el muelle hacia el centro', () => {
  const plan = planVoyage('isla_a', world, 'emerald')!;
  assert.deepEqual(plan.endPos.toArray(), [74, 0, 0]);
  assert.ok(Math.abs(plan.disembarkPos.x - 85.2) < 1e-9);
  assert.equal(plan.disembarkPos.z, 0);
  assert.equal(plan.destinationLabel, 'Isla A');
  assert.equal(planVoyage('no_existe', world, 'emerald'), null);
});

test('el barco sale del inicio, pasa por la mitad y llega al destino, con el héroe 1,4 m adelante', () => {
  const start = v(0, 0);
  const end = v(0, 100);
  assert.equal(getSailingPose(start, end, 0, 0).boatZ, 0);
  assert.equal(getSailingPose(start, end, 0.5, 0).boatZ, 50);
  assert.ok(getSailingPose(start, end, 0.25, 0).boatZ < 25);
  const arrival = getSailingPose(start, end, 1, 0);
  assert.equal(arrival.boatZ, 100);
  assert.equal(arrival.yaw, 0);
  assert.ok(Math.abs(arrival.heroZ - 101.4) < 1e-9);
});

test('al salir de una cueva el héroe aparece mirando al centro de su isla', () => {
  const mainCave = { parentLocation: 'main', entrancePos: v(0, -50) } as never;
  const spawn = getCaveExitSpawn(mainCave, world);
  assert.ok(Math.abs(spawn.z - -43.5) < 1e-9);
  assert.equal(spawn.yaw, 0);

  const islandCave = { parentLocation: 'isla_a', entrancePos: v(130, 0) } as never;
  const islandSpawn = getCaveExitSpawn(islandCave, world);
  assert.ok(Math.abs(islandSpawn.x - 123.5) < 1e-9);
});

test('con ruta marítima el barco la sigue de ida y al revés de vuelta', () => {
  assert.deepEqual(planVoyage('isla_a', world, 'emerald')!.via, []);
  assert.deepEqual(planVoyage('main', world, 'emerald')!.via, []);
  assert.deepEqual(planVoyage('isla_b', world, 'emerald')!.via, [
    { x: 0, z: 200 },
    { x: -200, z: 200 },
  ]);
  assert.deepEqual(planVoyage('main', world, 'emerald', 'isla_b')!.via, [
    { x: -200, z: 200 },
    { x: 0, z: 200 },
  ]);
  // De una isla a otra: deshace la ruta de la primera y toma la de la segunda.
  assert.deepEqual(planVoyage('isla_a', world, 'emerald', 'isla_b')!.via, [
    { x: -200, z: 200 },
    { x: 0, z: 200 },
  ]);
});

test('el barco pasa por cada punto de la ruta y la duración crece con el largo', () => {
  const path = [
    { x: 0, z: 0 },
    { x: 0, z: 200 },
    { x: -200, z: 200 },
  ];
  const mid = getSailingPoseOnPath(path, 0.5, 0);
  assert.ok(Math.abs(mid.boatX - 0) < 1e-9 && Math.abs(mid.boatZ - 200) < 1e-9);
  const end = getSailingPoseOnPath(path, 1, 0);
  assert.equal(end.boatX, -200);
  assert.equal(end.boatZ, 200);
  assert.ok(Math.abs(end.yaw - -Math.PI / 2) < 1e-9);
  // Línea recta: igual que antes.
  assert.equal(getVoyageDuration([path[0], path[1]]), BASE_VOYAGE_SECONDS);
  assert.ok(Math.abs(getVoyageDuration(path) - 400 / 150) < 1e-9);
  assert.equal(getVoyageDuration([...path, { x: -2000, z: 200 }]), 4.5);
  const straight = getSailingPose(v(0, 0), v(0, 100), 0.3, 1.2);
  const onPath = getSailingPoseOnPath([{ x: 0, z: 0 }, { x: 0, z: 100 }], 0.3, 1.2);
  assert.deepEqual(onPath, straight);
});
