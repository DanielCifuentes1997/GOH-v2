import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addLordXp, applyDawnOptionBonuses, queueLordLevelUps } from './Phase4Progression';
import { getXpRequiredForLordLevel } from './rules';

test('el XP del Señor sube de nivel y guarda el sobrante', () => {
  const need = getXpRequiredForLordLevel(1);
  assert.deepEqual(addLordXp(1, 0, need - 1), { level: 1, xp: need - 1, leveledUp: false });
  assert.deepEqual(addLordXp(1, 0, need + 5), { level: 2, xp: 5, leveledUp: true });
});

test('una sola ganancia grande de XP puede subir varios niveles', () => {
  const amount = getXpRequiredForLordLevel(1) + getXpRequiredForLordLevel(2) + 3;
  assert.deepEqual(addLordXp(1, 0, amount), { level: 3, xp: 3, leveledUp: true });
});

test('el XP se redondea igual que antes', () => {
  assert.equal(addLordXp(1, 0, 10.6).xp, 11);
});

const zero = { supplies: 0, heroMaxHp: 0, allyDamage: 0, allyHp: 0, towerDamage: 0 };

test('una decisión del amanecer suma sus bonos sin tocar el objeto original', () => {
  const result = applyDawnOptionBonuses(zero, 0, {
    id: 'x',
    label: 'X',
    effectSummary: '',
    suppliesDelta: 2,
    allyDamageBonus: 0.1,
    towerDamageBonus: 0.15,
  });
  assert.deepEqual(result.bonuses, { supplies: 2, heroMaxHp: 0, allyDamage: 0.1, allyHp: 0, towerDamage: 0.15 });
  assert.equal(result.nextWaveHpReduction, 0);
  assert.equal(zero.supplies, 0);
});

test('debilitar la próxima oleada se acumula con tope de 35%', () => {
  const option = { id: 'w', label: 'W', effectSummary: '', weakenNextWavePct: 0.2 };
  assert.equal(applyDawnOptionBonuses(zero, 0, option).nextWaveHpReduction, 0.2);
  assert.equal(applyDawnOptionBonuses(zero, 0.3, option).nextWaveHpReduction, 0.35);
});

test('subir varios niveles sin elegir deja una elección a la vista y el resto en cola: ninguna se pierde', () => {
  assert.deepEqual(queueLordLevelUps(false, 0, 6), { showNewChoice: true, queued: 5 });
  assert.deepEqual(queueLordLevelUps(true, 5, 2), { showNewChoice: false, queued: 7 });
  assert.deepEqual(queueLordLevelUps(false, 0, 1), { showNewChoice: true, queued: 0 });
  assert.deepEqual(queueLordLevelUps(true, 3, 0), { showNewChoice: false, queued: 3 });
});
