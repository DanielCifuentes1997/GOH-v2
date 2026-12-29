import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { HeroAnimatedBody, HERO_ATTACK_SECONDS, animRoleOf, freeUpperClip, prepareHeroClip, type GltfHeroAsset } from './HeroGltfBody';

const TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.8);
const LEAN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.3);

function ownClip(name: string, d: number): THREE.AnimationClip {
  const turn = (bone: string, q: THREE.Quaternion) =>
    new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, [0, d], [0, 0, 0, 1, ...q.toArray()]);
  return new THREE.AnimationClip(name, d, [
    new THREE.VectorKeyframeTrack('mixamorigHips.position', [0, d], [0, 0.5, 0, 0.02, 0.45, 0.04]),
    turn('mixamorigHips', TURN),
    turn('mixamorigSpine', LEAN),
    turn('mixamorigLeftUpLeg', LEAN),
  ]);
}

function box(name: string): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), new THREE.MeshStandardMaterial());
  m.name = name;
  return m;
}

// Héroe con los movimientos propios, los puntos de agarre y las armas.
function ownAsset(): GltfHeroAsset {
  const bone = (name: string, x: number, y: number, parent: THREE.Object3D) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, 0);
    parent.add(b);
    return b;
  };
  const scene = new THREE.Group();
  const hips = bone('mixamorigHips', 0, 0.5, scene);
  const spine = bone('mixamorigSpine', 0, 0.2, hips);
  bone('mixamorigLeftUpLeg', 0.1, -0.1, hips);
  const left = bone('mixamorigLeftHand', 0.3, 0.2, spine);
  const right = bone('mixamorigRightHand', -0.3, 0.2, spine);
  for (const [name, parent] of [['Agarre_I', left], ['Agarre_D', right], ['Espalda', spine]] as const) {
    const o = new THREE.Object3D();
    o.name = name;
    parent.add(o);
  }
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 0.2).translate(0, 0.5, 0), new THREE.MeshStandardMaterial());
  scene.add(body);
  scene.updateMatrixWorld(true);
  const names: Array<[string, number]> = [
    ['goh_idle', 9], ['goh_guard', 3.6], ['goh_run', 1.25], ['goh_attack_1', 0.45], ['goh_attack_2', 0.45], ['goh_attack_3', 0.45],
    ['goh_special', 0.6], ['goh_bow_idle', 4], ['goh_bow', 0.6], ['goh_staff_idle', 4], ['goh_staff', 0.55], ['goh_hit', 0.55], ['goh_death', 4],
  ];
  return {
    scene,
    clips: names.map(([n, d]) => ownClip(n, d)),
    shield: true,
    weapons: { espada: box('espada'), escudo: box('escudo'), arco: box('arco'), flecha: box('flecha'), carcaj: box('carcaj') },
  };
}

const playing = (body: HeroAnimatedBody): string[] => {
  const mixer = (body as unknown as { mixer: { _actions: THREE.AnimationAction[] } }).mixer;
  return mixer._actions.filter((a) => a.isRunning() && a.getEffectiveWeight() > 0.5).map((a) => a.getClip().name);
};

test('los movimientos propios se reconocen por su nombre exacto', () => {
  assert.equal(animRoleOf('goh_guard'), 'guard');
  assert.equal(animRoleOf('goh_attack_2'), 'attack');
  assert.equal(animRoleOf('goh_bow_idle'), 'bow_idle');
  assert.equal(animRoleOf('goh_staff'), 'staff');
});

test('los movimientos propios conservan el vaivén de la cadera', () => {
  const clip = prepareHeroClip(ownClip('goh_attack_1', 0.45), new THREE.Vector3(0, 0.5, 0));
  const hips = clip.tracks.find((t) => t.name === 'mixamorigHips.position')!;
  assert.ok(Math.abs(hips.values[5] - 0.04) < 1e-6);
});

test('la espada encadena golpes distintos y vuelve al primero si se detiene', () => {
  const body = new HeroAnimatedBody(ownAsset());
  const seen: string[] = [];
  for (let i = 0; i < 4; i++) {
    body.triggerAttack();
    body.update(HERO_ATTACK_SECONDS * 0.9);
    seen.push(playing(body).find((n) => n.endsWith('#upper'))!);
  }
  assert.deepEqual(seen, ['goh_attack_1#upper', 'goh_attack_2#upper', 'goh_attack_3#upper', 'goh_attack_1#upper']);
  body.update(1.5);
  body.triggerAttack();
  body.update(0.2);
  assert.ok(playing(body).includes('goh_attack_1#upper'));
});

test('quieto el golpe usa las piernas; corriendo solo el torso y las piernas siguen', () => {
  const body = new HeroAnimatedBody(ownAsset());
  body.triggerAttack();
  assert.equal(body.legsRole, 'attack');
  body.update(0.1);
  body.setMoving(true);
  assert.equal(body.legsRole, 'run');
  assert.equal(body.currentRole, 'attack', 'arrancar a correr no corta el golpe');
  body.update(0.1);
  body.update(0.15);
  assert.ok(playing(body).includes('goh_attack_1#free'));
  body.update(0.2);
  assert.equal(body.currentRole, 'run');
});

test('después de pelear queda en guardia y luego se relaja', () => {
  const body = new HeroAnimatedBody(ownAsset());
  assert.equal(body.currentRole, 'idle');
  body.triggerAttack();
  body.update(0.5);
  assert.equal(body.currentRole, 'guard');
  for (let i = 0; i < 50; i++) body.update(0.1);
  assert.equal(body.currentRole, 'idle');
});

test('cada arma tiene su postura, su gesto y solo se ve la equipada', () => {
  const body = new HeroAnimatedBody(ownAsset());
  const shield = body.model.getObjectByName('escudo')!;
  const quiver = body.model.getObjectByName('carcaj')!;
  assert.equal(body.weaponSlots.sword.parent?.name, 'Agarre_D');
  assert.equal(body.weaponSlots.bow.parent?.name, 'Agarre_I');
  assert.deepEqual([shield.visible, quiver.visible], [true, false]);
  for (const weapon of ['bow', 'staff'] as const) {
    body.setWeapon(weapon);
    assert.equal(body.currentRole, `${weapon}_idle`);
    assert.equal(shield.visible, false);
    assert.equal(body.weaponSlots[weapon].visible, true);
    body.triggerAttack();
    assert.equal(body.currentRole, weapon);
    body.update(0.1);
    body.triggerSpecial();
    assert.equal(body.currentRole, weapon, 'el especial repite el gesto del arma');
    body.update(0.7);
    assert.equal(body.currentRole, `${weapon}_idle`);
  }
  body.setWeapon('sword');
  body.triggerSpecial();
  assert.equal(body.currentRole, 'special');
});

test('al golpear corriendo el torso apunta igual que quieto', () => {
  const clip = ownClip('goh_attack_1', 0.45);
  const rest = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const free = freeUpperClip(clip, rest).tracks.find((t) => t.name === 'mixamorigSpine.quaternion')!;
  const spine = new THREE.Quaternion().fromArray(free.values, 4);
  const standing = TURN.clone().multiply(LEAN);
  assert.ok(rest.clone().multiply(spine).angleTo(standing) < 1e-3);
});

test('los modelos del juego traen los movimientos, agarres y armas que el código busca', () => {
  const read = (file: string) => {
    const buf = readFileSync(new URL(`../../public/models/${file}`, import.meta.url));
    return JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString()) as { nodes: Array<{ name: string }>; animations?: Array<{ name: string }> };
  };
  const wanted = ownAsset().clips.map((c) => c.name).sort();
  for (const file of ['aldric.glb', 'torvald.glb']) {
    const glb = read(file);
    assert.deepEqual(glb.animations!.map((a) => a.name).sort(), wanted, file);
    for (const node of ['Agarre_D', 'Agarre_I', 'Espalda']) assert.ok(glb.nodes.some((n) => n.name === node), `${file}: ${node}`);
  }
  assert.ok(read('torvald.glb').nodes.some((n) => n.name === 'mixamorig:Capa_2_3'));
  assert.deepEqual(read('armas.glb').nodes.map((n) => n.name).sort(), ['arco', 'carcaj', 'escudo', 'espada', 'flecha']);
});
