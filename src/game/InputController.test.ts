import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import {
  InputController,
  isRepeatBlocked,
  resolveGameplayKey,
  resolveWeaponKey,
  type InputHost,
} from './InputController';
import type { ControlScheme, GameScreenState } from './types';

let modalOpen = false;
let focused = true;
(globalThis as { document?: unknown }).document = {
  querySelector: () => (modalOpen ? {} : null),
  hasFocus: () => focused,
};

interface FakeState {
  screen: GameScreenState;
  scheme: ControlScheme;
  placing: boolean;
  sailing: boolean;
  modalPaused: boolean;
  wallMode?: boolean;
  closeView?: boolean;
  calls: string[];
}

function fakeHost(state: FakeState): InputHost {
  const log = (name: string) => () => state.calls.push(name);
  return {
    getScreen: () => state.screen,
    isModalPaused: () => state.modalPaused,
    getControlScheme: () => state.scheme,
    isPlacingFoundation: () => state.placing,
    isWallMode: () => state.wallMode ?? false,
    wallPointer: (phase) => state.calls.push(`muro:${phase}`),
    isSailing: () => state.sailing,
    isCloseView: () => state.closeView ?? false,
    getLocationKind: () => 'main',
    getClickProxies: () => [],
    unlockAudio: () => {},
    startFromTitle: log('startFromTitle'),
    handleEscape: log('handleEscape'),
    toggleMute: log('toggleMute'),
    selectWeapon: (w) => state.calls.push(`weapon:${w}`),
    runKeyAction: (a) => state.calls.push(a.kind === 'squadOrder' ? `order:${a.order}` : a.kind),
    updatePlacementPreview: log('preview'),
    commitPlacement: log('commit'),
    cancelPlacement: log('cancel'),
    toggleFoundationSelection: (fid) => state.calls.push(`select:${fid}`),
    wallClicked: () => state.calls.push('wall'),
    clearSelection: log('clearSelection'),
    clearSelectionAndBoatMenu: log('clearSelectionAndBoatMenu'),
  };
}

let state: FakeState;
let rig: CameraRig;
let input: InputController;
let dom: HTMLElement;

// Acceso a los manejadores privados para simular eventos sin navegador.
function handlers() {
  return input as unknown as Record<string, (e: unknown) => void>;
}

function key(code: string, repeat = false) {
  handlers().onKeyDown({ code, repeat, preventDefault: () => {} });
}

function pointer(type: 'onPointerDown' | 'onPointerMove' | 'onPointerUp', init: Record<string, unknown>) {
  handlers()[type]({ pointerType: 'mouse', pointerId: 1, clientX: 400, clientY: 300, button: 0, ...init });
}

beforeEach(() => {
  modalOpen = false;
  state = { screen: 'playing', scheme: 'wasd', placing: false, sailing: false, modalPaused: false, calls: [] };
  const camera = new THREE.PerspectiveCamera(46, 800 / 600, 0.5, 940);
  camera.position.set(0, 20, 20);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  rig = new CameraRig(camera);
  dom = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) } as unknown as HTMLElement;
  input = new InputController(dom, camera, rig, fakeHost(state));
});

test('esquema WASD: cada tecla dispara la acción esperada', () => {
  const expected: Record<string, string> = {
    Space: 'dash',
    ShiftLeft: 'dash',
    ShiftRight: 'dash',
    KeyQ: 'special',
    KeyR: 'commanderSkill',
    KeyE: 'interactOrConfirm',
    KeyB: 'togglePlacement',
    KeyN: 'startNight',
    KeyJ: 'attack',
    KeyZ: 'squadOrder:follow',
    KeyX: 'squadOrder:charge',
    KeyC: 'squadOrder:hold',
    KeyV: 'squadOrder:retreat',
    KeyU: 'squadOrder:wall',
    KeyH: 'dismissSquad',
    KeyF: 'toggleSpeed',
    KeyI: 'wallButton',
    Enter: 'openAssault',
  };
  for (const [code, action] of Object.entries(expected)) {
    const r = resolveGameplayKey(code, 'wasd');
    assert.equal(r && (r.kind === 'squadOrder' ? `squadOrder:${r.order}` : r.kind), action, code);
  }
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyK']) {
    assert.equal(resolveGameplayKey(code, 'wasd'), null, code);
  }
});

test('esquema Flechas: cada tecla dispara la acción esperada', () => {
  const expected: Record<string, string> = {
    KeyA: 'attack',
    KeyS: 'special',
    Space: 'special',
    KeyF: 'commanderSkill',
    KeyD: 'dash',
    KeyQ: 'togglePlacement',
    KeyW: 'confirmPlacement',
    KeyC: 'interact',
    KeyK: 'startNight',
    KeyE: 'squadOrder:follow',
    KeyX: 'squadOrder:charge',
    KeyH: 'squadOrder:hold',
    KeyJ: 'squadOrder:retreat',
    KeyU: 'squadOrder:wall',
    KeyB: 'dismissSquad',
    KeyN: 'toggleSpeed',
    KeyI: 'wallButton',
    Enter: 'openAssault',
  };
  for (const [code, action] of Object.entries(expected)) {
    const r = resolveGameplayKey(code, 'classic');
    assert.equal(r && (r.kind === 'squadOrder' ? `squadOrder:${r.order}` : r.kind), action, code);
  }
  for (const code of ['KeyR', 'KeyZ', 'ShiftLeft']) {
    assert.equal(resolveGameplayKey(code, 'classic'), null, code);
  }
});

test('repetición de teclas: se ignora en acciones únicas y en S/D/W solo en Flechas', () => {
  assert.equal(isRepeatBlocked('KeyE', 'wasd'), true);
  assert.equal(isRepeatBlocked('KeyW', 'wasd'), false);
  assert.equal(isRepeatBlocked('KeyW', 'classic'), true);
  assert.equal(isRepeatBlocked('ArrowUp', 'classic'), false);
  assert.equal(resolveWeaponKey('Digit2'), 'bow');
  assert.equal(resolveWeaponKey('Digit4'), null);
});

test('teclado: dash, ataque y especial quedan en cola; las demás acciones van al motor', () => {
  key('Space');
  key('KeyJ');
  key('KeyQ');
  key('KeyR');
  key('KeyC');
  key('Digit3');
  assert.equal(input.dashQueued, true);
  assert.equal(input.attackQueued, true);
  assert.equal(input.specialQueued, true);
  assert.deepEqual(state.calls, ['commanderSkill', 'order:hold', 'weapon:staff']);
  assert.ok(input.keysHeld.has('KeyJ'));

  handlers().onKeyUp({ code: 'KeyJ' });
  assert.ok(!input.keysHeld.has('KeyJ'));
});

test('teclado: fuera de juego o con ventana abierta no se registran teclas', () => {
  state.modalPaused = true;
  key('KeyW');
  state.modalPaused = false;
  state.screen = 'paused';
  key('KeyW');
  assert.equal(input.keysHeld.size, 0);
  assert.deepEqual(state.calls, []);
});

test('teclado: Enter en el título empieza, Escape va a la cascada y M silencia, salvo con ventana abierta', () => {
  state.screen = 'title';
  key('Enter');
  state.screen = 'playing';
  key('Escape');
  key('KeyP');
  key('KeyM');
  modalOpen = true;
  key('Escape');
  state.screen = 'title';
  key('Enter');
  assert.deepEqual(state.calls, ['startFromTitle', 'handleEscape', 'handleEscape', 'toggleMute']);
});

test('ratón: clic izquierdo en el suelo deselecciona y ataca; con cimiento en colocación lo confirma', () => {
  pointer('onPointerDown', { button: 0 });
  assert.deepEqual(state.calls, ['clearSelectionAndBoatMenu']);
  assert.equal(input.attackQueued, true);
  assert.equal(input.attackHeld, true);
  pointer('onPointerUp', { button: 0 });
  assert.equal(input.attackHeld, false);

  state.calls.length = 0;
  state.placing = true;
  pointer('onPointerDown', { button: 0 });
  assert.deepEqual(state.calls, ['preview', 'commit']);
});

test('ratón: clic derecho corto lanza el especial o cancela el cimiento; arrastrar gira la cámara', () => {
  pointer('onPointerDown', { button: 2 });
  pointer('onPointerUp', { button: 2 });
  assert.equal(input.specialQueued, true);

  state.placing = true;
  pointer('onPointerDown', { button: 2 });
  pointer('onPointerUp', { button: 2 });
  assert.ok(state.calls.includes('cancel'));

  state.placing = false;
  input.specialQueued = false;
  const yawBefore = rig.yaw;
  pointer('onPointerDown', { button: 2, clientX: 400 });
  pointer('onPointerMove', { clientX: 500 });
  pointer('onPointerUp', { button: 2, clientX: 500 });
  assert.equal(rig.yaw, yawBefore - 100 * 0.0075);
  assert.equal(input.specialQueued, false);
});

test('el cimiento sigue al ratón sobre el mapa, pero no cuando el ratón pasa por un botón', () => {
  state.placing = true;
  pointer('onPointerMove', { target: dom });
  assert.deepEqual(state.calls, ['preview']);
  pointer('onPointerMove', { target: {} });
  assert.deepEqual(state.calls, ['preview']);
});

test('la rueda ajusta la distancia de la cámara dentro de sus límites', () => {
  handlers().onWheel({ deltaY: 100 });
  assert.equal(rig.distance, 31.5);
  handlers().onWheel({ deltaY: 10000 });
  assert.equal(rig.distance, 64);
});

const finger = (clientX: number) => ({ clientX, clientY: 300 });

for (const closeView of [true, false]) {
  test(`táctil, vista ${closeView ? 'cercana' : 'de arriba'}: con un dedo en la palanca, el otro gira la cámara y no hace zoom`, () => {
    state.closeView = closeView;
    (rig as unknown as { closeActive: boolean }).closeActive = closeView;
    const touch = { pointerType: 'touch', pointerId: 9 };
    const yaw = rig.yaw;
    const range = rig.closeRange;
    // La palanca ya estaba apretada: hay dos dedos en la pantalla, pero solo uno sobre el mapa.
    pointer('onPointerDown', { ...touch, clientX: 600 });
    handlers().onTouchStart({ touches: [finger(80), finger(600)], targetTouches: [finger(600)] });
    pointer('onPointerMove', { ...touch, clientX: 500 });
    handlers().onTouchMove({ touches: [finger(80), finger(500)], targetTouches: [finger(500)] });
    assert.ok(rig.yaw > yaw + 0.5, 'la cámara no giró');
    assert.equal(rig.closeRange, range);
    assert.equal(rig.distance, 30);

    // Tampoco con dos dedos sobre el mapa.
    handlers().onTouchStart({ targetTouches: [finger(400), finger(500)] });
    handlers().onTouchMove({ targetTouches: [finger(200), finger(700)] });
    assert.equal(rig.closeRange, range);
    assert.equal(rig.distance, 30);
  });
}

test('táctil: si el celular le quita el dedo al juego, el siguiente toque vuelve a girar la cámara', () => {
  pointer('onPointerDown', { pointerType: 'touch', pointerId: 3 });
  handlers().onPointerCancel({ pointerId: 3 });
  const yaw = rig.yaw;
  pointer('onPointerDown', { pointerType: 'touch', pointerId: 4 });
  pointer('onPointerMove', { pointerType: 'touch', pointerId: 4, clientX: 450 });
  assert.notEqual(rig.yaw, yaw);
});

test('táctil: un toque corto sin cimiento debajo limpia la selección; arrastrar gira la cámara', () => {
  const touch = (type: 'onPointerDown' | 'onPointerMove' | 'onPointerUp', x: number) =>
    handlers()[type]({ pointerType: 'touch', pointerId: 7, clientX: x, clientY: 300, button: 0 });

  touch('onPointerDown', 400);
  touch('onPointerUp', 402);
  assert.deepEqual(state.calls, ['clearSelection']);

  const yawBefore = rig.yaw;
  touch('onPointerDown', 400);
  touch('onPointerMove', 450);
  touch('onPointerUp', 450);
  assert.equal(rig.yaw, yawBefore - 50 * 0.008);
  assert.deepEqual(state.calls, ['clearSelection']);
});

test('en modo muralla, el segundo dedo cancela el trazo y acerca la vista sin volver a dibujar', () => {
  state.wallMode = true;
  rig.startOverview({ x: 0, z: 0, radius: 30, pitch: 1, panLimit: 50 });
  const touches = (gap: number) => ({ targetTouches: [finger(300), finger(300 + gap)] });
  pointer('onPointerDown', { pointerType: 'touch', pointerId: 7 });
  pointer('onPointerDown', { pointerType: 'touch', pointerId: 8, isPrimary: false });
  handlers().onTouchStart(touches(100));
  handlers().onTouchMove(touches(200));
  pointer('onPointerMove', { pointerType: 'touch', pointerId: 7 });
  pointer('onPointerUp', { pointerType: 'touch', pointerId: 7 });
  assert.deepEqual(state.calls, ['muro:down', 'muro:cancel', 'muro:hover']);
  assert.equal(rig.getPinchBase(), 0.5);
  assert.equal(rig.distance, 30);
});

// Imita el bloqueo de puntero del navegador: `falla` simula que lo rechaza.
function lockable(falla = false) {
  const doc = document as unknown as Record<string, unknown>;
  const priv = input as unknown as { dom: Record<string, unknown> };
  doc.pointerLockElement = null;
  doc.exitPointerLock = () => {
    doc.pointerLockElement = null;
    handlers().onLockChange(null);
  };
  priv.dom.requestPointerLock = () => {
    if (falla) return handlers().onLockError(null);
    doc.pointerLockElement = priv.dom;
    handlers().onLockChange(null);
  };
  return doc;
}

test('Y cambia de vista en los dos esquemas y no se repite al dejarla presionada', () => {
  for (const scheme of ['wasd', 'classic'] as const) {
    state.scheme = scheme;
    state.calls = [];
    key('KeyY');
    key('KeyY', true);
    assert.deepEqual(state.calls, ['toggleView']);
  }
});

test('en la vista cercana el ratón mira y los clics atacan sin tocar edificios', () => {
  lockable();
  state.closeView = true;
  input.setMouseLook(true);
  assert.ok(input.isMouseCaptured());
  const yaw = rig.yaw;
  const pitch = rig.lookPitch;
  pointer('onPointerMove', { movementX: 50, movementY: 20 });
  assert.ok(rig.yaw < yaw && rig.lookPitch > pitch);
  pointer('onPointerDown', { button: 0 });
  assert.ok(input.attackQueued && input.attackHeld);
  pointer('onPointerUp', { button: 0 });
  assert.equal(input.attackHeld, false);
  pointer('onPointerDown', { button: 2 });
  assert.ok(input.specialQueued);
  assert.deepEqual(state.calls, []);
});

test('Escape suelta el ratón y el siguiente clic lo atrapa sin atacar', () => {
  const doc = lockable();
  state.closeView = true;
  input.setMouseLook(true);
  (doc.exitPointerLock as () => void)();
  assert.ok(input.isMouseReleased());
  pointer('onPointerDown', { button: 0 });
  assert.ok(input.isMouseCaptured() && !input.isMouseReleased());
  assert.equal(input.attackQueued, false);
});

test('al abrir una ventana el ratón se suelta solo y no se avisa', () => {
  lockable();
  state.closeView = true;
  input.setMouseLook(true);
  input.setMouseLook(false);
  assert.equal(input.isMouseCaptured(), false);
  assert.equal(input.isMouseReleased(), false);
});

test('si el navegador no deja atrapar el ratón, se ataca con clic y se mira arrastrando el derecho', () => {
  lockable(true);
  state.closeView = true;
  input.setMouseLook(true);
  for (let i = 0; i < 2; i++) pointer('onPointerDown', { button: 0 });
  assert.equal(input.attackQueued, false);
  pointer('onPointerDown', { button: 0 });
  assert.ok(input.attackQueued);
  assert.equal(input.isMouseReleased(), false, 'no pide un clic que no sirve');
  const pitch = rig.lookPitch;
  pointer('onPointerDown', { button: 2 });
  pointer('onPointerMove', { clientX: 430, clientY: 340 });
  assert.ok(rig.lookPitch > pitch);
});

test('en la vista cercana todas las órdenes de tropa y los botones de pantalla tienen tecla', () => {
  const expected = ['order:follow', 'order:charge', 'order:hold', 'order:retreat', 'order:wall', 'dismissSquad', 'wallButton', 'toggleSpeed', 'openAssault'];
  const keys = {
    wasd: ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyU', 'KeyH', 'KeyI', 'KeyF', 'Enter'],
    classic: ['KeyE', 'KeyX', 'KeyH', 'KeyJ', 'KeyU', 'KeyB', 'KeyI', 'KeyN', 'Enter'],
  };
  lockable();
  state.closeView = true;
  input.setMouseLook(true);
  for (const scheme of ['wasd', 'classic'] as const) {
    state.scheme = scheme;
    state.calls = [];
    for (const code of keys[scheme]) key(code);
    assert.deepEqual(state.calls, expected, scheme);
  }
});

test('con Alt sostenido aparece el cursor; al soltarlo se vuelve a mirar', () => {
  lockable();
  state.closeView = true;
  input.setMouseLook(true);
  key('AltLeft');
  input.setMouseLook(true);
  assert.equal(input.isMouseCaptured(), false);
  assert.equal(input.isMouseReleased(), false);
  handlers().onKeyUp({ code: 'AltLeft', preventDefault: () => {} });
  input.setMouseLook(true);
  assert.ok(input.isMouseCaptured());
});

test('al cambiar de ventana con Alt no queda nada presionado y se espera un clic', () => {
  const doc = lockable();
  state.closeView = true;
  input.setMouseLook(true);
  key('AltLeft');
  input.setMouseLook(true);
  focused = false;
  input.releaseAll();
  for (let i = 0; i < 5; i++) input.setMouseLook(true);
  assert.equal(doc.pointerLockElement, null);
  assert.ok(input.isMouseReleased());
  focused = true;
  pointer('onPointerDown', { button: 0 });
  assert.ok(input.isMouseCaptured());
});
