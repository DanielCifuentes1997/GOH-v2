import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UPGRADES, UPGRADE_ORDER, WEAPONS, WEAPON_ORDER } from './config';
import { buyUpgrade, buyWeapon, createForge, sanitizeForge, upgradeCost, weaponCost } from './Forge';

const swordOnly = { sword: true, bow: false, staff: false };

test('comprar descuenta el precio que se muestra y no cambia la herrería anterior', () => {
  const start = createForge(swordOnly);
  const bow = buyWeapon(start, 'bow', 48);
  assert.equal(weaponCost(start, 'bow'), 48);
  assert.equal(bow?.cost, 48);
  assert.equal(bow?.forge.weaponsUnlocked.bow, true);
  assert.equal(bow?.forge.weaponLevels.bow, 1);
  assert.equal(start.weaponsUnlocked.bow, false);

  const sharper = buyWeapon(bow!.forge, 'bow', 500);
  assert.equal(sharper?.cost, weaponCost(bow!.forge, 'bow'));
  assert.equal(sharper?.forge.weaponLevels.bow, 2);

  const life = buyUpgrade(start, 'vitality', 500);
  assert.equal(life?.cost, upgradeCost(start, 'vitality'));
  assert.equal(life?.forge.upgrades.vitality, 1);
  assert.equal(start.upgrades.vitality, 0);
});

test('sin oro suficiente o en el nivel máximo no se compra nada', () => {
  const start = createForge(swordOnly);
  assert.equal(buyWeapon(start, 'bow', 47), null);
  assert.equal(buyUpgrade(start, 'boots', UPGRADES.boots.costs[0] - 1), null);

  let forge = createForge({ sword: true, bow: true, staff: true });
  for (const id of WEAPON_ORDER) for (let i = 1; i < WEAPONS[id].maxLevel; i++) forge = buyWeapon(forge, id, 1e6)!.forge;
  for (const id of UPGRADE_ORDER) for (let i = 0; i < UPGRADES[id].maxLevel; i++) forge = buyUpgrade(forge, id, 1e6)!.forge;
  for (const id of WEAPON_ORDER) assert.equal(buyWeapon(forge, id, 1e6), null);
  for (const id of UPGRADE_ORDER) assert.equal(buyUpgrade(forge, id, 1e6), null);
});

test('en otro reino las armas siguen abiertas y los niveles empiezan de nuevo', () => {
  const forge = createForge({ sword: true, bow: true, staff: false });
  assert.deepEqual(forge.weaponsUnlocked, { sword: true, bow: true, staff: false });
  assert.deepEqual(forge.weaponLevels, { sword: 1, bow: 1, staff: 1 });
  assert.deepEqual(forge.upgrades, { vitality: 0, boots: 0, siege: 0 });
});

test('una herrería guardada con datos dañados carga con valores válidos', () => {
  assert.deepEqual(sanitizeForge(undefined), createForge(swordOnly));
  assert.deepEqual(sanitizeForge('basura'), createForge(swordOnly));
  const forge = sanitizeForge({
    weaponsUnlocked: { sword: false, bow: 'sí', staff: true },
    weaponLevels: { sword: 40, bow: -3, staff: NaN },
    upgrades: { vitality: 99, boots: 2.7, siege: null },
  });
  assert.deepEqual(forge.weaponsUnlocked, { sword: true, bow: false, staff: true });
  assert.deepEqual(forge.weaponLevels, { sword: 5, bow: 1, staff: 1 });
  assert.deepEqual(forge.upgrades, { vitality: 5, boots: 2, siege: 0 });
});
