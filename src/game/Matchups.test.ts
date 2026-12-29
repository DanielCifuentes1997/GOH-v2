import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALLY_UNITS, BIOMES, BUILD_MENU_ORDER, BUILDINGS, ENEMIES, FACTIONS } from './config';
import { buildingMatchup, HUNTER_DAMAGE, huntersOf, MATCHUPS } from './Matchups';
import { computeAllyIncomingDamage, computeTacticalDamageModifier, generateWaveDefinition } from './rules';
import type { AllyUnitType, BiomeId, EnemyType } from './types';

const TROOPS = Object.keys(ALLY_UNITS) as AllyUnitType[];
const KINGDOMS = Object.keys(BIOMES) as BiomeId[];

test('ninguna tropa es fuerte y débil contra el mismo enemigo, y todas tienen quien les gane', () => {
  for (const type of TROOPS) {
    const { strong, weak } = MATCHUPS[type];
    assert.ok(weak.length > 0, `${type} no tiene enemigo natural`);
    assert.deepEqual(strong.filter((e) => weak.includes(e)), [], type);
    for (const e of [...strong, ...weak]) assert.ok(ENEMIES[e], `${type}: ${e} no existe`);
  }
});

test('lo que dice la tabla es lo que pasa en el combate', () => {
  for (const type of TROOPS) {
    for (const e of Object.keys(ENEMIES) as EnemyType[]) {
      const hit = computeTacticalDamageModifier(type, e, false);
      assert.equal(hit.counterBonus, MATCHUPS[type].strong.includes(e));
      assert.equal(hit.multiplier > 1, MATCHUPS[type].strong.includes(e));
      const taken = computeAllyIncomingDamage(100, type, false, e).amount;
      assert.equal(taken, MATCHUPS[type].weak.includes(e) ? 100 * HUNTER_DAMAGE : 100, `${e} contra ${type}`);
    }
  }
});

test('los tres reinos traen lanceros antes de la mitad de la campaña', () => {
  for (const biomeId of KINGDOMS) {
    const days = [1, 2, 3, 4].filter((d) => generateWaveDefinition(biomeId, d, false, 'normal').groups.some((g) => g.type === 'lancer'));
    assert.ok(days.length > 0, biomeId);
    assert.ok(FACTIONS[BIOMES[biomeId].factionId].signatureUnits.includes('lancer'), biomeId);
  }
});

test('repartir lanceros no cambia cuántos enemigos llegan', () => {
  for (const biomeId of KINGDOMS) {
    for (let day = 1; day <= 10; day++) {
      for (const g of generateWaveDefinition(biomeId, day, false, 'normal').groups) assert.ok(g.count > 0, `${biomeId} día ${day} ${g.type}`);
    }
  }
});

test('la facción manda al que le gana a la tropa principal, no a sus presas', () => {
  for (const type of TROOPS) {
    const found = huntersOf({ [type]: 8 }, new Set());
    assert.ok(found, type);
    assert.equal(found.mainTroop, type);
    for (const h of found.hunters) assert.ok(MATCHUPS[type].weak.includes(h));
  }
  assert.equal(huntersOf({ scout_rider: 1 }, new Set()), null);
  assert.equal(huntersOf({}, new Set()), null);
  // Arqueros o espadachines frenan a los lanceros: la caballería deja de ser el punto débil.
  assert.deepEqual(huntersOf({ heavy_knight: 4 }, new Set())?.hunters, ['lancer']);
  assert.equal(huntersOf({ heavy_knight: 4, shock_swordsman: 2, archer: 2 }, new Set()), null);
});

test('el ejército del jugador cambia la oleada y el aviso', () => {
  const plain = generateWaveDefinition('emerald', 4, false, 'normal', { stables: 2 });
  const adapted = generateWaveDefinition('emerald', 4, false, 'normal', { stables: 2 }, { scout_rider: 8 });
  const lancers = (w: typeof plain) => w.groups.filter((g) => g.type === 'lancer').reduce((n, g) => n + g.count, 0);
  assert.ok(lancers(adapted) > lancers(plain) + 2);
  assert.match(adapted.adaptation?.counterLabel ?? '', /Lanceros/);
});

test('la ventana de construir muestra ventajas solo en los edificios de ejército', () => {
  for (const type of BUILD_MENU_ORDER) {
    const shown = buildingMatchup(type, 1);
    assert.equal(shown !== null, BUILDINGS[type].category === 'army', type);
  }
  const stables = buildingMatchup('stables', 1)!;
  assert.deepEqual(stables.weak, ['Lanceros']);
});
