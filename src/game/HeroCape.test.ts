import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { HeroCape } from './HeroCape';

function rig(): { model: THREE.Group; bone: (n: string) => THREE.Object3D | undefined; tip: THREE.Object3D } {
  const model = new THREE.Group();
  const at = new Map<string, THREE.Vector3>();
  const add = (name: string, x: number, y: number, z: number, parent?: string) => {
    const b = new THREE.Bone();
    b.name = name;
    at.set(name, new THREE.Vector3(x, y, z));
    b.position.copy(at.get(name)!).sub(parent ? at.get(parent)! : new THREE.Vector3());
    (parent ? model.getObjectByName(parent)! : model).add(b);
  };
  add('Hips', 0, 0.56, 0);
  add('Spine2', 0, 0.76, 0, 'Hips');
  add('Neck', 0, 0.86, 0, 'Spine2');
  for (const [s, x] of [['Left', 0.06], ['Right', -0.06]] as const) {
    add(`${s}UpLeg`, x, 0.54, 0, 'Hips');
    add(`${s}Leg`, x, 0.31, 0, `${s}UpLeg`);
    add(`${s}Foot`, x, 0.07, 0, `${s}Leg`);
  }
  for (let c = 0; c < 3; c++)
    for (let r = 0; r < 4; r++) add(`Capa_${c}_${r}`, (c - 1) * 0.1, 0.8 - r * 0.15, -0.12 - r * 0.02, r ? `Capa_${c}_${r - 1}` : 'Spine2');
  return { model, bone: (n) => model.getObjectByName(n), tip: model.getObjectByName('Capa_1_3')! };
}

const tipAt = (r: ReturnType<typeof rig>) => {
  r.model.updateMatrixWorld(true);
  return r.model.worldToLocal(r.tip.getWorldPosition(new THREE.Vector3()));
};

test('sin huesos de capa no hay tela', () => {
  assert.equal(HeroCape.create(new THREE.Group(), () => undefined), null);
});

test('la capa cuelga detrás, vuela al correr y nunca atraviesa el piso', () => {
  const r = rig();
  r.model.scale.setScalar(2.4);
  r.model.position.set(30, 5, -12);
  const cape = HeroCape.create(r.model, r.bone)!;
  cape.reset();
  for (let i = 0; i < 240; i++) cape.update(1 / 60, 0, 0);
  const still = tipAt(r);
  assert.ok(still.z < -0.1 && still.y > 0.2 && still.y < 0.5, `quieta: ${still.toArray()}`);
  for (let i = 0; i < 240; i++) cape.update(1 / 60, 1, 0);
  const running = tipAt(r);
  assert.ok(running.z < still.z - 0.08, `corriendo: ${running.z} contra ${still.z}`);

  r.bone('Hips')!.position.y = 0.12;
  r.bone('Hips')!.rotation.x = Math.PI / 2;
  for (let i = 0; i < 240; i++) cape.update(1 / 60, 0, 0);
  const fallen = tipAt(r);
  assert.ok(fallen.y > -0.01 && fallen.toArray().every(Number.isFinite), `caído: ${fallen.toArray()}`);
});

test('un cuadro muy largo no la hace explotar', () => {
  const r = rig();
  const cape = HeroCape.create(r.model, r.bone)!;
  cape.reset();
  for (let i = 0; i < 30; i++) cape.update(2, i % 2, i * 3);
  assert.ok(tipAt(r).length() < 1.2);
});
