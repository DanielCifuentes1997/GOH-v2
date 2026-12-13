// Compara el balance actual con __snapshots__/balance.snapshot.json. Para un cambio intencional: UPDATE_SNAPSHOTS=1 npm test

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  ALLY_UNITS,
  ALLY_UNIT_ORDER,
  BIOMES,
  BIOME_ORDER,
  BUILDINGS,
  BUILDING_ORDER,
  CASTLE_LEVELS,
  DANGER_RING_RADII,
  DEFAULT_SAVE_DATA,
  DIFFICULTIES,
  ENEMIES,
  FACTIONS,
  MISSIONS,
  PERMANENT_UPGRADES,
  UPGRADE_ORDER,
  WEAPONS,
  WEAPON_ORDER,
  getBiomeMapLayout,
} from './config';
import {
  COMMANDERS,
  DAWN_EVENTS,
  LORD_UPGRADES,
  MAX_RELIC_SLOTS,
  RELICS,
  WEATHERS,
} from './phase4Data';
import {
  generateWaveDefinition,
  getAllyUnitStatsForLevel,
  getBuildingActionCost,
  getCastleUpgradeCost,
  getChestCycleScaling,
  getChestRespawnCycle,
  getFoundationCost,
  getNextUpgradeCost,
  getWeaponDamage,
  getWeaponUpgradeCost,
  getXpRequiredForLordLevel,
} from './rules';
import type { DifficultyId } from './types';

const SNAPSHOT_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  '__snapshots__',
  'balance.snapshot.json',
);

const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];

function collectBalance() {
  const levels = [0, 1, 2, 3];

  return {
    data: {
      difficulties: DIFFICULTIES,
      allyUnits: ALLY_UNITS,
      factions: FACTIONS,
      biomes: BIOMES,
      dangerRingRadii: DANGER_RING_RADII,
      castleLevels: CASTLE_LEVELS,
      buildings: BUILDINGS,
      weapons: WEAPONS,
      permanentUpgrades: PERMANENT_UPGRADES,
      enemies: ENEMIES,
      defaultSave: DEFAULT_SAVE_DATA,
      missions: MISSIONS,
      commanders: COMMANDERS,
      relics: RELICS,
      maxRelicSlots: MAX_RELIC_SLOTS,
      lordUpgrades: LORD_UPGRADES,
      weathers: WEATHERS,
      dawnEvents: DAWN_EVENTS,
    },

    mapLayouts: Object.fromEntries(BIOME_ORDER.map((b) => [b, getBiomeMapLayout(b)])),

    allyStatsByStar: Object.fromEntries(
      ALLY_UNIT_ORDER.map((u) => [u, [1, 2, 3].map((star) => getAllyUnitStatsForLevel(u, star))]),
    ),

    costs: Object.fromEntries(
      DIFFICULTY_IDS.map((d) => [
        d,
        {
          buildings: Object.fromEntries(
            BUILDING_ORDER.map((t) => [t, levels.map((lvl) => getBuildingActionCost(t, lvl, d))]),
          ),
          castle: levels.map((lvl) => getCastleUpgradeCost(lvl, d)),
          foundationsBuilt0to10: Array.from({ length: 11 }, (_, n) =>
            getFoundationCost(d, n),
          ),
        },
      ]),
    ),

    weapons: Object.fromEntries(
      WEAPON_ORDER.map((w) => [
        w,
        {
          damageByLevel: Array.from({ length: WEAPONS[w].maxLevel }, (_, i) => getWeaponDamage(w, i + 1)),
          upgradeCostFromLevel: Array.from({ length: WEAPONS[w].maxLevel }, (_, i) =>
            getWeaponUpgradeCost(w, i + 1),
          ),
        },
      ]),
    ),

    permanentUpgradeCosts: Object.fromEntries(
      UPGRADE_ORDER.map((u) => [
        u,
        Array.from({ length: PERMANENT_UPGRADES[u].maxLevel + 1 }, (_, lvl) => getNextUpgradeCost(u, lvl)),
      ]),
    ),

    lordXpLevels1to15: Array.from({ length: 15 }, (_, i) => getXpRequiredForLordLevel(i + 1)),

    chests: Array.from({ length: 13 }, (_, i) => {
      const day = i + 1;
      const cycle = getChestRespawnCycle(day);
      return { day, cycle, scaling: getChestCycleScaling(cycle) };
    }),

    waves: Object.fromEntries(
      BIOME_ORDER.map((b) => [
        b,
        Object.fromEntries(
          DIFFICULTY_IDS.map((d) => [
            d,
            {
              campaign: Array.from({ length: BIOMES[b].nights }, (_, i) =>
                generateWaveDefinition(b, i + 1, false, d),
              ),
              infinite1to10: Array.from({ length: 10 }, (_, i) =>
                generateWaveDefinition(b, i + 1, true, d),
              ),
              // Jugador que abusa de las torres de arqueros: activa la adaptación de la facción.
              adaptedArcherSpam: [2, 4].map((night) =>
                generateWaveDefinition(b, night, false, d, { archer: 6 }),
              ),
            },
          ]),
        ),
      ]),
    ),
  };
}

// JSON quita funciones y valores undefined; comparar en JSON evita falsos positivos.
function normalize(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

test('el balance del juego coincide con la foto guardada (balance.snapshot.json)', () => {
  const current = normalize(collectBalance());

  if (process.env.UPDATE_SNAPSHOTS === '1' || !existsSync(SNAPSHOT_FILE)) {
    mkdirSync(dirname(SNAPSHOT_FILE), { recursive: true });
    writeFileSync(SNAPSHOT_FILE, JSON.stringify(current, null, 2) + '\n', 'utf-8');
    console.log(`Foto de balance escrita en ${SNAPSHOT_FILE}`);
    return;
  }

  const saved = JSON.parse(readFileSync(SNAPSHOT_FILE, 'utf-8'));
  assert.deepStrictEqual(
    current,
    saved,
    'El balance cambió. Si fue intencional, regenera la foto con UPDATE_SNAPSHOTS=1 npm test.',
  );
});
