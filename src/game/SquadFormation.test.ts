import assert from 'node:assert/strict';
import { test } from 'node:test';
import { slotPosition } from './ArmyFormation';
import { SQUAD_FORMATIONS, SquadGuide, squadSlots } from './SquadFormation';
import type { AllyUnitType } from './types';

const TYPES: AllyUnitType[] = ['archer', 'shield_infantry', 'heavy_knight', 'cleric', 'pikeman'];
const squad = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, unitType: TYPES[i % TYPES.length] }));

test('Cada tropa tiene su puesto y nadie comparte sitio, en todas las formaciones', () => {
  for (const { id } of SQUAD_FORMATIONS) {
    for (const n of [1, 4, 13, 45]) {
      for (const narrow of [false, true]) {
        const slots = [...squadSlots(squad(n), id, narrow).values()];
        assert.equal(slots.length, n);
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            assert.ok(Math.hypot(slots[i].side - slots[j].side, slots[i].back - slots[j].back) > 1.8, `${id}, ${n} tropas`);
          }
        }
        if (narrow) assert.ok(slots.every((s) => Math.abs(s.side) < 2.5), 'en un puente las filas son angostas');
      }
    }
  }
});

test('Los escudos van adelante de los arqueros; en cuña la punta es la caballería', () => {
  const units = squad(20);
  const back = (formation: 'block' | 'wedge', type: AllyUnitType) => {
    const slots = squadSlots(units, formation);
    const rows = units.filter((u) => u.unitType === type).map((u) => slots.get(u.id)!.back);
    return rows.reduce((a, b) => a + b, 0) / rows.length;
  };
  assert.ok(back('block', 'shield_infantry') < back('block', 'archer'));
  assert.ok(back('wedge', 'heavy_knight') < back('wedge', 'shield_infantry'));
  const width = (f: 'block' | 'line') => Math.max(...[...squadSlots(units, f).values()].map((s) => s.side));
  assert.ok(width('line') > width('block'));
});

test('Las filas van detrás del héroe, giran sin saltos y miran hacia donde se plantó el estandarte', () => {
  const guide = new SquadGuide();
  const slot = { side: 4, back: 6 };
  let last = slotPosition(guide.follow({ x: 0, z: 0 }), slot);
  let biggest = 0;
  for (let i = 1; i <= 200; i++) {
    // Diez metros al norte y luego un giro cerrado al este.
    const p = i <= 100 ? { x: 0, z: -i * 0.2 } : { x: (i - 100) * 0.2, z: -20 };
    const now = slotPosition(guide.follow(p), slot);
    biggest = Math.max(biggest, Math.hypot(now.x - last.x, now.z - last.z));
    last = now;
  }
  assert.ok(biggest < 0.6, `un puesto salta ${biggest.toFixed(2)} m en un paso`);
  assert.ok(last.x < 20 - 4, 'las filas quedan detrás del héroe');
  guide.face(Math.PI / 2);
  const at = guide.at({ x: 0, z: 0 });
  assert.ok(at.dx > 0.99 && Math.abs(at.dz) < 0.01);
});

test('en la vista cercana hasta una escolta de dos marcha detrás de la cámara', () => {
  for (const n of [1, 2, 3, 12]) {
    const slots = [...squadSlots(squad(n), 'block', false, 7.6).values()];
    assert.equal(slots.length, n);
    assert.ok(slots.every((s) => s.back >= 7.6));
  }
});
