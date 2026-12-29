import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { GRASS_CELL_SIZE, GRASS_CELLS, GrassField } from './GrassField';

test('al caminar solo se resiembran las casillas nuevas y el pasto queda pegado al suelo', () => {
  const field = new GrassField((x, z, out) => {
    out.y = x * 0.1;
    out.density = z > 0 ? 1 : 0;
    out.color.setRGB(0.2, 0.5, 0.2);
  });
  assert.equal(field.update(0, 0, 0), GRASS_CELLS * GRASS_CELLS);
  assert.equal(field.update(1, 0.1, 0.1), 0, 'quieto no cambia nada');
  assert.equal(field.update(2, GRASS_CELL_SIZE, 0), GRASS_CELLS, 'un paso mueve una sola fila');

  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let i = 0; i < field.mesh.count; i++) {
    field.mesh.getMatrixAt(i, m);
    p.setFromMatrixPosition(m);
    s.setFromMatrixScale(m);
    assert.ok(Math.abs(p.y - p.x * 0.1) < 1e-4);
    assert.equal(s.x > 0, p.z > 0, 'donde no crece queda de tamaño cero');
    assert.ok(Math.abs(p.x - GRASS_CELL_SIZE) <= (GRASS_CELLS / 2 + 1) * GRASS_CELL_SIZE);
  }
});
