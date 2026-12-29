import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CameraRig, type CameraFrame, type ViewArea } from './CameraRig';

const HERO = new THREE.Vector3(5, 1, -8);

function setup(w: number, h: number) {
  const camera = new THREE.PerspectiveCamera(46, w / h, 0.5, 940);
  const rig = new CameraRig(camera);
  rig.look.copy(HERO);
  const frame: CameraFrame = {
    screen: 'playing',
    viewportW: w,
    viewportH: h,
    rotateLeft: false,
    rotateRight: false,
    placingFoundation: false,
    placementPos: new THREE.Vector3(),
    heroPos: HERO,
    inCave: false,
    shakeTrauma: 0,
  };
  const settle = (frames = 240) => {
    for (let i = 0; i < frames; i++) rig.update(1 / 60, frame);
    camera.updateMatrixWorld();
  };
  const toScreen = (x: number, y: number, z: number) => {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
  };
  return { camera, rig, frame, settle, toScreen };
}

const SCREENS: Array<[number, number, ViewArea]> = [
  [1366, 768, { left: 0, top: 0, width: 1366, height: 620 }],
  [844, 390, { left: 0, top: 80, width: 844, height: 310 }],
  [390, 844, { left: 0, top: 110, width: 390, height: 734 }],
];

test('la vista general muestra el círculo completo dentro de la zona libre, en cualquier pantalla y giro', () => {
  for (const [w, h, area] of SCREENS) {
    for (const yaw of [0, 0.55, 2.1, 4]) {
      const { rig, settle, toScreen } = setup(w, h);
      rig.yaw = yaw;
      rig.startOverview({ x: 12, z: -6, radius: 48, pitch: 0.98, panLimit: 100 });
      rig.setViewArea(area);
      settle();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const p = toScreen(12 + Math.cos(a) * 48, 1.6, -6 + Math.sin(a) * 48);
        const where = `${w}x${h} giro ${yaw} punto ${i}: ${p.x.toFixed(0)},${p.y.toFixed(0)}`;
        assert.ok(p.x >= area.left - 1 && p.x <= area.left + area.width + 1, where);
        assert.ok(p.y >= area.top - 1 && p.y <= area.top + area.height + 1, where);
      }
    }
  }
});

test('la vista general usa bien la pantalla: no se aleja más de lo necesario', () => {
  const { rig, settle, toScreen } = setup(1366, 768);
  rig.startOverview({ x: 0, z: 0, radius: 40, pitch: 0.98, panLimit: 100 });
  rig.yaw = 0;
  settle();
  const near = toScreen(0, 1.6, 40);
  assert.ok(near.y > 768 * 0.9, `el borde cercano queda en ${near.y}`);
});

test('al salir de la vista general la cámara vuelve al héroe con la distancia del jugador', () => {
  const { camera, rig, settle, toScreen } = setup(1366, 768);
  rig.distance = 37;
  settle();
  const before = camera.position.clone();
  rig.startOverview({ x: 60, z: 40, radius: 50, pitch: 0.98, panLimit: 100 });
  rig.setViewArea({ left: 0, top: 0, width: 700, height: 768 });
  settle();
  rig.wheelZoom(600);
  assert.ok(camera.position.distanceTo(before) > 50);
  rig.endOverview();
  rig.setViewArea(null);
  settle();
  assert.equal(rig.distance, 37);
  assert.ok(camera.position.distanceTo(before) < 0.05);
  assert.equal(camera.view?.enabled ?? false, false);
  const hero = toScreen(HERO.x, HERO.y + 1.2, HERO.z);
  assert.ok(Math.abs(hero.x - 683) < 1 && Math.abs(hero.y - 384) < 1);
});

test('mover la vista sigue la dirección de la pantalla y no pasa del límite', () => {
  const { rig, settle, toScreen } = setup(1366, 768);
  rig.yaw = 0.9;
  rig.startOverview({ x: 0, z: 0, radius: 30, pitch: 0.98, panLimit: 25 });
  settle();
  const mid = toScreen(0, 1.6, 0);
  rig.panOverview(1, 0, 0.1);
  settle();
  const right = toScreen(0, 1.6, 0);
  assert.ok(right.x < mid.x - 5 && Math.abs(right.y - mid.y) < 1, 'a la derecha, el terreno corre a la izquierda');
  rig.panOverview(-1, 0, 0.1);
  rig.panOverview(0, -1, 0.1);
  settle();
  const up = toScreen(0, 1.6, 0);
  assert.ok(up.y > mid.y + 5 && Math.abs(up.x - mid.x) < 1, 'hacia arriba, el terreno corre hacia abajo');
  for (let i = 0; i < 100; i++) rig.panOverview(1, 0, 0.1);
  settle();
  assert.ok(Math.hypot(rig.look.x, rig.look.z) <= 25.01);
});

test('la rueda acerca y aleja la vista general dentro de sus topes', () => {
  const { rig, settle } = setup(1366, 768);
  rig.startOverview({ x: 0, z: 0, radius: 30, pitch: 0.98, panLimit: 25 });
  settle();
  const base = rig.overviewDistance() as number;
  rig.wheelZoom(-300);
  settle();
  assert.ok((rig.overviewDistance() as number) < base * 0.9);
  rig.wheelZoom(100000);
  settle();
  assert.ok(Math.abs((rig.overviewDistance() as number) - base * 1.6) < 0.01);
});

test('la vista cercana va detrás del hombro, mira hacia adelante y vuelve arriba igual que antes', () => {
  const { camera, rig, frame, settle } = setup(1366, 768);
  settle();
  const before = camera.position.clone();
  frame.closeView = true;
  settle();
  assert.ok(rig.isCloseView() && !rig.isFirstPerson());
  assert.ok(camera.position.distanceTo(HERO) < 6, `a ${camera.position.distanceTo(HERO).toFixed(1)} m`);
  const ahead = camera.getWorldDirection(new THREE.Vector3());
  const wanted = rig.closeDirection(new THREE.Vector3());
  assert.ok(ahead.distanceTo(wanted) < 1e-3);
  frame.closeView = false;
  settle();
  assert.ok(camera.position.distanceTo(before) < 0.05);
  assert.equal(camera.fov, 46);
  assert.equal(camera.near, 0.5);
  assert.equal(rig.closeAmount, 0);
});

test('la rueda acerca hasta los ojos del héroe y al alejar vuelve detrás', () => {
  const { camera, rig, frame, settle } = setup(1366, 768);
  frame.closeView = true;
  settle();
  const farBefore = rig.distance;
  for (let i = 0; i < 8; i++) rig.wheelZoom(-120);
  settle();
  assert.ok(rig.isFirstPerson());
  assert.ok(Math.hypot(camera.position.x - HERO.x, camera.position.z - HERO.z) < 0.1);
  rig.wheelZoom(120);
  settle();
  assert.ok(!rig.isFirstPerson());
  for (let i = 0; i < 40; i++) rig.wheelZoom(120);
  settle();
  assert.ok(camera.position.distanceTo(HERO) < 11, 'tiene tope');
  assert.equal(rig.distance, farBefore, 'no cambia la distancia de la vista de arriba');
});

test('la mirada no da la vuelta por encima ni por debajo', () => {
  const { rig, frame, settle } = setup(1366, 768);
  frame.closeView = true;
  settle();
  rig.turnClose(0, 99999);
  assert.ok(rig.lookPitch < Math.PI / 2 && rig.lookPitch > 1);
  rig.turnClose(0, -99999);
  assert.ok(rig.lookPitch > -Math.PI / 2 && rig.lookPitch < -1);
});

test('con una pared detrás la cámara se acerca en vez de atravesarla', () => {
  const { camera, rig, frame, settle } = setup(1366, 768);
  rig.yaw = 0;
  frame.closeView = true;
  frame.isBlocked = (_x, _y, z) => z > HERO.z + 2;
  settle();
  assert.ok(camera.position.z < HERO.z + 2, `quedó en ${(camera.position.z - HERO.z).toFixed(2)}`);
  frame.isBlocked = undefined;
  settle();
  assert.ok(camera.position.z > HERO.z + 4);
});

test('al construir o abrir el mapa la vista general funciona aunque se venga de la cercana', () => {
  const { rig, frame, settle, toScreen } = setup(1366, 768);
  frame.closeView = true;
  settle();
  frame.closeView = false;
  rig.startOverview({ x: 12, z: -6, radius: 48, pitch: 0.98, panLimit: 100 });
  settle();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const p = toScreen(12 + Math.cos(a) * 48, 1.6, -6 + Math.sin(a) * 48);
    assert.ok(p.x >= -1 && p.x <= 1367 && p.y >= -1 && p.y <= 769);
  }
});
