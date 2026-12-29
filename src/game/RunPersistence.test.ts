import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BuildingSystem } from './BuildingSystem';
import { createForge } from './Forge';
import { chooseRunToPersist, readRunProgress, readRunStats, type RunMeta } from './RunPersistence';
import { fakeAudio as audio, fakeCombat as combat, installCanvasStub } from './testing/browserStubs';
import type { DayCheckpoint, DayCheckpointFoundation, SavedActiveRun } from './types';

installCanvasStub();

const meta: RunMeta = {
  biomeId: 'fjord',
  difficulty: 'hard',
  isInfinite: false,
  runElapsed: 312.6,
};

function dayCheckpoint(overrides: Partial<SavedActiveRun> = {}): SavedActiveRun {
  return {
    biomeId: 'emerald',
    difficulty: 'normal',
    isInfinite: false,
    savedAt: 0,
    runElapsed: 200,
    runEnemiesDefeated: 40,
    runChestsOpened: 3,
    runGoldEarned: 500,
    night: 3,
    gold: 120,
    castleLevel: 2,
    castleHp: 800,
    foundations: [{ x: 10, z: 4, buildingType: 'farm', level: 1, hp: 140 }],
    squadByType: {} as DayCheckpoint['squadByType'],
    openedChestIds: ['chest_0'],
    completedMissionIds: [],
    chestRespawnCycle: 0,
    ...overrides,
  };
}

test('de noche se guarda el checkpoint del inicio del día y solo sigue contando el tiempo jugado', () => {
  let builtCurrent = false;
  const saved = chooseRunToPersist(
    'night',
    dayCheckpoint(),
    () => {
      builtCurrent = true;
      return {} as SavedActiveRun;
    },
    meta,
    1_700_000_000_000,
  );

  assert.equal(builtCurrent, false);
  assert.equal(saved.night, 3);
  assert.equal(saved.gold, 120);
  assert.deepEqual(saved.foundations, dayCheckpoint().foundations);
  assert.equal(saved.biomeId, 'fjord');
  assert.equal(saved.difficulty, 'hard');
  assert.equal(saved.savedAt, 1_700_000_000_000);
  assert.equal(saved.runElapsed, 313);
  assert.equal(saved.runEnemiesDefeated, 40);
});

test('de día se guarda el estado actual junto con el inicio del día, para poder repetirlo', () => {
  const current = { night: 5, gold: 999 } as SavedActiveRun;
  const dawn = dayCheckpoint();
  assert.deepEqual(chooseRunToPersist('day', dawn, () => current, meta, 0), { ...current, dawn });
  assert.equal(chooseRunToPersist('day', null, () => current, meta, 0), current);
  assert.equal(chooseRunToPersist('night', null, () => current, meta, 0), current);
});

test('una partida antigua sin datos de comandante, reliquias ni Señor carga con valores por defecto', () => {
  const progress = readRunProgress(dayCheckpoint(), 'aldric');
  assert.deepEqual(progress, {
    commanderId: 'aldric',
    relics: [],
    lordLevel: 1,
    lordXp: 0,
    lordUpgrades: {},
    pendingLordChoices: [],
    queuedLordLevelUps: 0,
    weatherId: 'clear',
    battleAtNight: true,
    squadFormation: 'block',
    eventBonuses: { supplies: 0, heroMaxHp: 0, allyDamage: 0, allyHp: 0, towerDamage: 0 },
    nextWaveHpReduction: 0,
    forge: createForge({ sword: true, bow: false, staff: false }),
    lakeAmbushTriggeredCycle: -1,
    equippedWeapon: null,
  });
  assert.deepEqual(readRunStats({ night: 3 } as SavedActiveRun), {
    runElapsed: 0,
    runEnemiesDefeated: 0,
    runChestsOpened: 0,
    runGoldEarned: 0,
  });
});

test('el progreso leído es una copia: cambiarlo no altera la partida guardada', () => {
  const saved = dayCheckpoint({ relics: ['iron_banner' as never], pendingLordChoices: ['vitality' as never] });
  const progress = readRunProgress(saved, 'aldric');
  progress.relics.push('otra' as never);
  progress.pendingLordChoices.length = 0;
  assert.equal(saved.relics?.length, 1);
  assert.equal(saved.pendingLordChoices?.length, 1);
});

test('exportar y restaurar los edificios del día deja la aldea igual', () => {
  const original = new BuildingSystem('emerald');
  original.phase4Mods.extraSupplies = 100;
  const build = (x: number, z: number, type: Parameters<BuildingSystem['buildOrUpgrade']>[1], levels: number) => {
    const slot = original.placeNewFoundation(x, z, combat, audio, true);
    for (let i = 0; i < levels; i++) {
      original.buildOrUpgrade(slot.id, type, 99999, 'normal', combat, audio, true);
    }
    return slot;
  };
  build(14, 0, 'farm', 2);
  const barracks = build(-14, 0, 'barracks', 1);
  barracks.hp = Math.round(barracks.maxHp / 2);
  build(0, 14, 'archer', 3);
  original.placeNewFoundation(0, -14, combat, audio, true);
  const exported = original.exportCheckpointFoundations();

  const restored = new BuildingSystem('emerald');
  restored.phase4Mods.extraSupplies = 100;
  restored.restoreFromCheckpoint(2, 700, exported, original.squadDesiredByType, combat, audio, 'charge');

  // Al restaurar, las granjas se crean primero (para tener suministros), así que se compara sin importar el orden.
  const byPosition = (list: DayCheckpointFoundation[]) => [...list].sort((a, b) => a.x - b.x || a.z - b.z);
  assert.deepEqual(byPosition(restored.exportCheckpointFoundations()), byPosition(exported));
  assert.equal(restored.castleLevel, 2);
  assert.equal(restored.castleHp, 700);
  assert.equal(restored.squadOrder, 'charge');
  assert.equal(restored.getAllAliveSoldiers().length, original.getAllAliveSoldiers().length);
});

test('al reintentar o continuar, la batalla sigue siendo de día o de noche como se anunció', () => {
  assert.equal(readRunProgress(dayCheckpoint({ battleAtNight: false }), 'aldric').battleAtNight, false);
  assert.equal(readRunProgress(dayCheckpoint({ battleAtNight: true }), 'aldric').battleAtNight, true);
});

test('Restaurar el castillo conserva la vida extra del comandante y las reliquias', () => {
  const castle = new BuildingSystem('emerald');
  const base = castle.castleMaxHp;
  castle.phase4Mods.castleHpBonus = 150;
  castle.restoreFromCheckpoint(1, base + 150, [], castle.squadDesiredByType, combat, audio);
  assert.equal(castle.castleMaxHp, base + 150);
  assert.equal(castle.castleHp, base + 150);
});
