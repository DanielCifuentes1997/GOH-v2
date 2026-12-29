import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { DEFAULT_SAVE_DATA } from './config';
import { createForge } from './Forge';
import { HeroController } from './HeroController';
import {
  HERO_ATTACK_SECONDS,
  HERO_MODEL_HEIGHT,
  HeroAnimatedBody,
  animRoleOf,
  prepareHeroClip,
  splitClip,
  type GltfHeroAsset,
} from './HeroGltfBody';
import { installCanvasStub } from './testing/browserStubs';

installCanvasStub();

// Personaje mínimo con el esqueleto de Mixamo y las animaciones con los nombres que exporta Tripo.
function fakeAsset(): GltfHeroAsset {
  const hips = new THREE.Bone();
  hips.name = 'mixamorigHips';
  hips.position.set(0, 0.5, 0);
  const spine = new THREE.Bone();
  spine.name = 'mixamorigSpine';
  spine.position.set(0, 0.2, 0);
  const hand = new THREE.Bone();
  hand.name = 'mixamorigRightHand';
  hand.position.set(0.3, 0.2, 0);
  hips.add(spine);
  spine.add(hand);
  const leg = new THREE.Bone();
  leg.name = 'mixamorigLeftUpLeg';
  hips.add(leg);

  const geo = new THREE.BoxGeometry(0.4, 1, 0.2, 1, 2, 1);
  geo.translate(0, 0.5, 0);
  const count = geo.attributes.position.count;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(count * 4).fill(0), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(count).fill([1, 0, 0, 0]).flat(), 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
  const scene = new THREE.Group();
  scene.add(hips, mesh);
  scene.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([hips, spine, hand, leg]));

  const rot = (bone: string, d: number) =>
    new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, [0, d], [0, 0, 0, 1, 0, 0.38, 0, 0.92]);
  const clip = (name: string, d: number) =>
    new THREE.AnimationClip(name, d, [
      new THREE.VectorKeyframeTrack('mixamorigHips.position', [0, d], [0, 0.5, 0, 3, 0.45, 1.5]),
      new THREE.VectorKeyframeTrack('mixamorigHips.scale', [0, d], [0.01, 0.01, 0.01, 0.01, 0.01, 0.01]),
      new THREE.VectorKeyframeTrack('mixamorigSpine.position', [0, d], [0, 20, 0, 0, 20, 0]),
      rot('mixamorigSpine', d),
      rot('mixamorigLeftUpLeg', d),
    ]);
  return {
    scene,
    clips: [
      clip('defeat_03', 5.5),
      clip('standing_relax', 17.6),
      clip('one-handed sword slash attack with the right arm, diagonal swin', 0.96),
      clip('run', 1.25),
      clip('hit_to_stomach', 1.54),
      clip('walk', 2.33),
    ],
  };
}

test('las animaciones de Tripo se reconocen por su nombre', () => {
  assert.equal(animRoleOf('standing_relax'), 'idle');
  assert.equal(animRoleOf('run'), 'run');
  assert.equal(animRoleOf('one-handed sword slash attack with the right arm, diagonal swin'), 'attack');
  assert.equal(animRoleOf('hit_to_stomach'), 'hit');
  assert.equal(animRoleOf('defeat_03'), 'death');
  assert.equal(animRoleOf('Death_Fall'), 'death');
  assert.equal(animRoleOf('Melee_Attack'), 'attack');
  assert.equal(animRoleOf('walk'), null);
});

test('la animación queda en el sitio y sin la escala rota de la cadera', () => {
  const raw = fakeAsset().clips.find((c) => c.name === 'run')!;
  const clip = prepareHeroClip(raw, new THREE.Vector3(0, 0.5, 0));
  const names = clip.tracks.map((t) => t.name);
  assert.ok(!names.some((n) => n.endsWith('.scale')));
  assert.ok(!names.includes('mixamorigSpine.position'));
  assert.ok(names.includes('mixamorigSpine.quaternion'));
  const hips = clip.tracks.find((t) => t.name === 'mixamorigHips.position')!;
  const expected = [0, 0.5, 0, 0, 0.45, 0];
  Array.from(hips.values).forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1e-6, `valor ${i}: ${v}`));
  assert.equal(raw.tracks.length, 5, 'no debe tocar la animación original');
});

test('el golpe solo lleva el torso: piernas y cadera quedan en la otra capa', () => {
  const raw = fakeAsset().clips.find((c) => c.name === 'run')!;
  const lower = splitClip(raw, 'lower').tracks.map((t) => t.name);
  const upper = splitClip(raw, 'upper').tracks.map((t) => t.name);
  assert.deepEqual(lower.sort(), ['mixamorigHips.position', 'mixamorigHips.scale', 'mixamorigLeftUpLeg.quaternion']);
  assert.deepEqual(upper.sort(), ['mixamorigSpine.position', 'mixamorigSpine.quaternion']);
});

test('atacar corriendo: el brazo golpea y las piernas siguen corriendo', () => {
  const body = new HeroAnimatedBody(fakeAsset());
  body.setMoving(true);
  body.triggerAttack();
  assert.equal(body.currentRole, 'attack');
  assert.equal(body.legsRole, 'run', 'las piernas no se quedan abiertas en guardia');
  body.setMoving(false);
  assert.equal(body.legsRole, 'idle');
  assert.equal(body.currentRole, 'attack', 'parar no corta el golpe');
});

test('el cuerpo animado pasa entre quieto, correr, atacar, recibir golpe y morir', () => {
  const body = new HeroAnimatedBody(fakeAsset());
  assert.equal(body.currentRole, 'idle');
  body.setMoving(true);
  assert.equal(body.currentRole, 'run');

  body.triggerAttack();
  assert.equal(body.currentRole, 'attack');
  body.update(HERO_ATTACK_SECONDS * 0.5);
  assert.equal(body.currentRole, 'attack');
  body.update(HERO_ATTACK_SECONDS);
  assert.equal(body.currentRole, 'run', 'al terminar el golpe vuelve a correr');

  body.triggerHit();
  assert.equal(body.currentRole, 'run', 'corriendo no se interrumpe por un golpe recibido');
  body.setMoving(false);
  body.triggerHit();
  assert.equal(body.currentRole, 'hit');

  body.playDeath();
  assert.equal(body.currentRole, 'death');
  body.setMoving(true);
  body.triggerAttack();
  body.update(10);
  assert.equal(body.currentRole, 'death', 'muerto no se mueve ni ataca');

  body.reset();
  assert.equal(body.currentRole, 'run');
});

test('el modelo se escala a la altura del héroe y la espada cuelga de la mano derecha', () => {
  const body = new HeroAnimatedBody(fakeAsset());
  const box = new THREE.Box3().setFromObject(body.model);
  assert.ok(Math.abs(box.max.y - box.min.y - HERO_MODEL_HEIGHT) < 0.05);
  assert.equal(body.weaponSlots.sword.parent?.name, 'mixamorigRightHand');
});

test('el héroe usa el modelo animado al cargarlo y mantiene el cambio de arma', () => {
  const forge = createForge({ sword: true, bow: true, staff: false });
  const hero = new HeroController('emerald', DEFAULT_SAVE_DATA.settings.commanderId, forge);
  assert.equal(hero.body, null, 'sin modelo cargado sigue el procedural');

  const procedural = [...hero.rig.bodyPivot.children];
  hero.attachGltfBody(fakeAsset());
  assert.ok(hero.body);
  assert.ok(procedural.every((c) => !c.visible), 'el modelo procedural se oculta');
  assert.equal(hero.rig.weaponSlots.sword.visible, true);
  hero.equipWeapon('bow', forge);
  assert.equal(hero.rig.weaponSlots.sword.visible, false);
  assert.equal(hero.rig.weaponSlots.bow.visible, true);
  assert.ok(hero.rig.weaponSlots.bow.children.length > 0, 'el arco procedural pasa a la mano del modelo');
});
