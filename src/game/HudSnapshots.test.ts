import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BIOMES, MISSIONS } from './config';
import {
  buildBoatOptions,
  buildMissionSnapshot,
  buildSelectedFoundationInfo,
  getNearbyInteractHint,
  type InteractHintContext,
} from './HudSnapshots';

// Mundo mínimo con solo los campos que leen las funciones del HUD.
function fakeWorld(overrides: Record<string, unknown> = {}) {
  return {
    chests: [],
    caves: [],
    boatIslands: [],
    portals: [],
    resourceNodes: [],
    mainDockPos: new THREE.Vector3(500, 0, 500),
    getCaveById: () => undefined,
    getBoatIslandById: () => undefined,
    ...overrides,
  } as unknown as InteractHintContext['world'];
}

function hintContext(overrides: Partial<InteractHintContext> = {}): InteractHintContext {
  return {
    screen: 'playing',
    heroAlive: true,
    isSailing: false,
    controlScheme: 'wasd',
    placingFoundation: false,
    placementValid: false,
    placementReason: null,
    difficulty: 'normal',
    heroPos: new THREE.Vector3(0, 0, 0),
    location: { kind: 'main' },
    night: 1,
    world: fakeWorld(),
    enemies: { enemies: [], getLivingCountInLocation: () => 0 } as unknown as InteractHintContext['enemies'],
    buildings: {
      foundations: [],
      castleLevel: 1,
      getNearestFoundation: () => null,
      wall: { segments: [] },
    } as unknown as InteractHintContext['buildings'],
    ...overrides,
  };
}

test('el castillo seleccionado se proyecta al centro de la pantalla cuando la cámara lo mira de frente', () => {
  const camera = new THREE.PerspectiveCamera(46, 1280 / 720, 0.5, 940);
  camera.position.set(0, 4.5, 30);
  camera.lookAt(0, 4.5, 0);
  camera.updateMatrixWorld();

  const info = buildSelectedFoundationInfo(
    'castle',
    'main',
    {
      castlePos: new THREE.Vector3(0, 0, 0),
      castleLevel: 2,
      castleHp: 640.6,
      castleMaxHp: 900,
      getFoundationById: () => undefined,
    },
    camera,
    1280,
    720,
  );

  assert.deepEqual(info, {
    id: 'castle',
    isCastle: true,
    buildingType: null,
    level: 2,
    hp: 641,
    maxHp: 900,
    screenX: 640,
    screenY: 360,
    troops: null,
  });
});

test('no hay panel de edificio fuera de la isla principal ni sin selección', () => {
  const camera = new THREE.PerspectiveCamera();
  const buildings = {
    castlePos: new THREE.Vector3(),
    castleLevel: 1,
    castleHp: 1,
    castleMaxHp: 1,
    getFoundationById: () => undefined,
  };
  assert.equal(buildSelectedFoundationInfo('castle', 'cave', buildings, camera, 100, 100), null);
  assert.equal(buildSelectedFoundationInfo(null, 'main', buildings, camera, 100, 100), null);
});

test('el barco ofrece volver al castillo y las islas se desbloquean por noche con sus cofres restantes', () => {
  const world = fakeWorld({
    boatIslands: [
      { layout: { id: 'isla_a', name: 'Isla A', difficultyLabel: 'Media', description: 'Costa', unlockNight: 2 } },
    ],
    chests: [
      { locationKey: 'isla_a', opened: false },
      { locationKey: 'isla_a', opened: true },
      { locationKey: 'main', opened: false },
    ],
  });

  const night1 = buildBoatOptions('emerald', 1, world);
  assert.equal(night1[0].id, 'main');
  assert.equal(night1[0].name, `${BIOMES.emerald.name} (Castillo)`);
  assert.equal(night1[1].unlocked, false);
  assert.equal(night1[1].description, 'Costa (Cofres restantes: 1)');
  assert.equal(buildBoatOptions('emerald', 2, world)[1].unlocked, true);
});

test('las misiones muestran bloqueo por noche, completadas y progreso pendiente', () => {
  const enemies = { getLivingCountInLocation: () => 0 };
  const first = MISSIONS[0];
  const locked = MISSIONS.find((m) => m.unlockNight > 1)!;

  const snapshot = buildMissionSnapshot('fjord', new Set([first.id]), 1, fakeWorld(), enemies);

  const done = snapshot.find((m) => m.id === first.id)!;
  assert.equal(done.completed, true);
  assert.equal(done.progressText, 'Completada y recompensada');
  const pending = snapshot.find((m) => m.id === locked.id)!;
  assert.equal(pending.unlocked, false);
  assert.equal(pending.progressText, `Se desbloquea en Noche ${locked.unlockNight}`);
  assert.equal(snapshot.length, MISSIONS.length);
});

test('el aviso de interacción prioriza el cimiento en colocación y luego el cofre cercano', () => {
  assert.equal(getNearbyInteractHint(hintContext({ screen: 'title' })), null);

  const placing = getNearbyInteractHint(hintContext({ placingFoundation: true, placementValid: true }));
  assert.match(placing ?? '', /Colocar Cimiento \(12 Oro\)/);

  const chestHint = getNearbyInteractHint(
    hintContext({
      world: fakeWorld({
        chests: [{ tier: 'normal', opened: false, locationKey: 'main', pos: new THREE.Vector3(2, 0, 0), label: 'Cofre del Bosque' }],
      }),
    }),
  );
  assert.equal(chestHint, '[E] Abrir Cofre: Cofre del Bosque');
});

test('cerca del castillo sin mejorar al máximo se ofrece mejorarlo', () => {
  const hint = getNearbyInteractHint(
    hintContext({
      buildings: {
        foundations: [],
        castleLevel: 1,
        getNearestFoundation: () => 'castle',
        wall: { segments: [] },
      } as unknown as InteractHintContext['buildings'],
    }),
  );
  assert.equal(hint, '[E] Mejorar Castillo');
});
