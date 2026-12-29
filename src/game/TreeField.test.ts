import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { TreeField, buildOak, buildPine, type TreeSpot } from './TreeField';
import { treeLook } from './treeLook';
import { installCanvasStub } from './testing/browserStubs';

installCanvasStub();

const spot = (x: number, z: number, species: 'oak' | 'pine' = 'oak'): TreeSpot => ({
  x, y: 0, z, scale: 1, rotY: 0, species, tint: new THREE.Color(1, 1, 1), snow: 0,
});
const tris = (g: THREE.BufferGeometry) => g.index!.count / 3;

test('las copas son livianas y la lejana pesa mucho menos', () => {
  for (const build of [buildOak, buildPine]) {
    const near = build(true);
    const far = build(false);
    assert.ok(tris(near.leaves) + tris(near.bark) < 800, `cerca: ${tris(near.leaves) + tris(near.bark)}`);
    assert.ok(tris(far.leaves) + tris(far.bark) < 320, `lejos: ${tris(far.leaves) + tris(far.bark)}`);
    for (const g of [near.leaves, near.bark, far.leaves, far.bark]) {
      assert.ok([...g.attributes.position.array].every(Number.isFinite));
      g.computeBoundingBox();
      assert.ok(g.boundingBox!.max.y < 8 && Math.max(g.boundingBox!.max.x, g.boundingBox!.max.z) < 4);
    }
  }
});

test('solo se dibuja lo que ve la cámara, detallado de cerca y simple de lejos', () => {
  const field = new TreeField([spot(0, -20), spot(3, -25, 'pine'), spot(0, -150), spot(0, 80)]);
  assert.deepEqual(field.drawn, { near: 0, far: 4 }, 'sin cámara se ven todos');
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.5, 900);
  camera.position.set(0, 5, 0);
  camera.lookAt(0, 3, -20);
  field.update(1, 0, camera, new THREE.Vector3());
  assert.deepEqual(field.drawn, { near: 2, far: 1 });
  camera.lookAt(0, 3, 80);
  field.update(1, 1, camera, new THREE.Vector3());
  assert.deepEqual(field.drawn, { near: 0, far: 1 }, 'al girar aparecen los de ese lado');
});

test('los árboles más cercanos se dibujan primero', () => {
  const field = new TreeField([spot(0, -60), spot(0, -20), spot(0, -40)]);
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.5, 900);
  camera.lookAt(0, 0, -20);
  field.arrange(camera);
  const mesh = field.root.children.find((m) => (m as THREE.InstancedMesh).count === 3) as THREE.InstancedMesh;
  const m = new THREE.Matrix4();
  const z = [0, 1, 2].map((i) => (mesh.getMatrixAt(i, m), new THREE.Vector3().setFromMatrixPosition(m).z));
  assert.deepEqual(z, [-20, -40, -60]);
});

test('cada reino tiene sus árboles y siempre salen iguales', () => {
  const look = (b: 'emerald' | 'fjord' | 'crater', r: string, y = 1) =>
    Array.from({ length: 200 }, (_, i) => treeLook(b, r, i * 3.7, y, i * -2.3, 0.5));
  const pines = (l: ReturnType<typeof look>) => l.filter((t) => t.species === 'pine').length;
  assert.ok(look('fjord', 'forest').every((t) => t.species === 'pine' && t.snow > 0.7));
  assert.ok(look('crater', 'meadow').every((t) => t.species === 'oak' && t.snow === 0));
  assert.ok(look('emerald', 'mountains', 6).every((t) => t.species === 'pine' && t.snow > 0));
  const forest = pines(look('emerald', 'forest'));
  assert.ok(forest > 60 && forest < 140, `pinos en el bosque: ${forest}`);
  assert.ok(pines(look('emerald', 'meadow')) < forest);
  assert.deepEqual(look('emerald', 'forest'), look('emerald', 'forest'));
});
