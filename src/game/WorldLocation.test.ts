import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BIOMES } from './config';
import { clampToLocation, findInteractTarget, getLocationKey, getLocationLabel, type InteractSearch } from './WorldLocation';

const v = (x: number, z: number) => new THREE.Vector3(x, 0, z);
const caves = [
  { layout: { id: 'cueva_a', name: 'Gruta', roomRadius: 30 }, parentLocation: 'main', entrancePos: v(-12, 6), exitPortalPos: v(0, 20) },
];
const islands = [{ layout: { id: 'isla_a', name: 'Isla A', center: { x: 100, z: 0 }, radius: 30 }, dockPos: v(108, 8) }];

function world(chests: unknown[] = []) {
  return {
    chests,
    caves,
    mainDockPos: v(4, -16),
    solidObstaclesByLocation: {},
    getCaveById: (id: string) => caves.find((c) => c.layout.id === id),
    getBoatIslandById: (id: string) => islands.find((i) => i.layout.id === id),
  } as never;
}

function search(heroPos: THREE.Vector3, overrides: Partial<InteractSearch> = {}): InteractSearch {
  return {
    heroPos,
    location: { kind: 'main' },
    world: world(),
    buildings: { getNearestFoundation: (pos: THREE.Vector3, r: number) => (Math.hypot(pos.x, pos.z) <= r ? 'castle' : null) } as never,
    foundationRadius: 5.8,
    ...overrides,
  };
}

test('clave y nombre de cada ubicación', () => {
  const w = world();
  assert.equal(getLocationKey({ kind: 'main' }), 'main');
  assert.equal(getLocationKey({ kind: 'cave', caveId: 'cueva_a' }), 'cueva_a');
  assert.equal(getLocationLabel({ kind: 'cave', caveId: 'cueva_a' }, w, 'emerald'), 'Gruta');
  assert.equal(getLocationLabel({ kind: 'cave', caveId: 'otra' }, w, 'emerald'), 'Cueva Subterránea');
  assert.equal(getLocationLabel({ kind: 'island', islandId: 'isla_a' }, w, 'emerald'), 'Isla A');
  assert.equal(getLocationLabel({ kind: 'main' }, w, 'fjord'), BIOMES.fjord.name);
});

test('dentro de una cueva el héroe no sale de la sala ni de la isla remota', () => {
  const inCave = clampToLocation({ kind: 'cave', caveId: 'cueva_a' }, world(), 'emerald', 80, 0, 1);
  assert.ok(Math.hypot(inCave.x, inCave.z) <= 30 - 1.5 - 1 + 1e-9);
  const onIsland = clampToLocation({ kind: 'island', islandId: 'isla_a' }, world(), 'emerald', 200, 0, 1);
  assert.ok(Math.hypot(onIsland.x - 100, onIsland.z) <= 30 - 3.5 - 1 + 1e-9);
});

test('un cofre cercano tiene prioridad sobre la entrada de una cueva', () => {
  const chest = { tier: 'normal', opened: false, locationKey: 'main', pos: v(-10, 6) };
  const target = findInteractTarget(search(v(-11, 6), { world: world([chest]) }));
  assert.equal(target?.kind, 'chest');
  const withoutChest = findInteractTarget(search(v(-11, 6)));
  assert.equal(withoutChest?.kind, 'caveEntrance');
});

test('en la cueva solo cuenta la salida y en la isla solo su muelle', () => {
  const caveSearch = search(v(0, 18), { location: { kind: 'cave', caveId: 'cueva_a' } });
  assert.equal(findInteractTarget(caveSearch)?.kind, 'caveExit');
  assert.equal(findInteractTarget({ ...caveSearch, heroPos: v(0, 0) }), null);

  const islandSearch = search(v(107, 7), { location: { kind: 'island', islandId: 'isla_a' } });
  assert.equal(findInteractTarget(islandSearch)?.kind, 'islandDock');
  assert.equal(findInteractTarget({ ...islandSearch, heroPos: v(100, 0) }), null);
});

test('el muelle principal y el castillo respetan sus distancias', () => {
  assert.equal(findInteractTarget(search(v(4, -10)))?.kind, 'mainDock');
  assert.equal(findInteractTarget(search(v(0, 5.7)))?.kind, 'castle');
  assert.equal(findInteractTarget(search(v(0, 5.7), { foundationRadius: 5.5 })), null);
});

test('junto a la muralla se ofrece su menú, salvo que haya algo más prioritario cerca', () => {
  const wallSegments = [{ a: v(10, 20), b: v(14, 20), isGate: false, hp: 3500 }];
  assert.equal(findInteractTarget(search(v(12, 22), { wallSegments }))?.kind, 'wall');
  assert.equal(findInteractTarget(search(v(12, 26), { wallSegments })), null);
  assert.equal(findInteractTarget(search(v(0, 5), { wallSegments }))?.kind, 'castle');
});
