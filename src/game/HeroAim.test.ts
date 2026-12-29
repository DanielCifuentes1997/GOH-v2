import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aimOffset } from './HeroController';

const look = { x: 0, z: -1 };
const at = (dx: number, dz: number, radius = 0.6) => ({ dx, dz, dist: Math.hypot(dx, dz), radius });

test('de lejos se dispara a lo que está en la mira y no al más cercano', () => {
  const centered = aimOffset(at(0.2, -18), look, false);
  const nearSide = aimOffset(at(6, -4), look, false);
  assert.ok(centered !== null);
  assert.equal(nearSide, null, 'un enemigo a un lado no se roba el tiro');
  assert.equal(aimOffset(at(0, 5), look, false), null, 'atrás no cuenta');
  assert.ok(aimOffset(at(0, -10), look, false)! < aimOffset(at(1.6, -10), look, false)!, 'gana el más centrado');
});

test('la espada alcanza lo que está al frente y lo que está encima', () => {
  assert.ok(aimOffset(at(1, -2.5), look, true) !== null);
  assert.equal(aimOffset(at(0, 3), look, true), null);
  assert.ok(aimOffset(at(0, 1.2), look, true) !== null, 'pegado a la espalda');
});
