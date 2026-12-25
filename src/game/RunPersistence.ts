import type { Phase4EventAccumulatedBonuses } from './rules';
import type {
  BiomeId,
  CommanderId,
  DayCheckpoint,
  DayNightPhase,
  DifficultyId,
  LordUpgradeId,
  RelicId,
  SavedActiveRun,
  WeaponId,
  WeatherId,
  SquadFormation,
} from './types';

export interface RunMeta {
  biomeId: BiomeId;
  difficulty: DifficultyId;
  isInfinite: boolean;
  runElapsed: number;
  runEnemiesDefeated: number;
  runChestsOpened: number;
  runGoldEarned: number;
  runCrownsEarned: number;
}

// De noche se guarda el checkpoint del inicio del día, para que al continuar nunca se retome a mitad de una oleada.
export function chooseRunToPersist(
  phase: DayNightPhase,
  dayCheckpoint: DayCheckpoint | null,
  buildCurrent: () => SavedActiveRun,
  meta: RunMeta,
  now: number,
): SavedActiveRun {
  if (phase === 'night' && dayCheckpoint) {
    return {
      ...dayCheckpoint,
      biomeId: meta.biomeId,
      difficulty: meta.difficulty,
      isInfinite: meta.isInfinite,
      savedAt: now,
      runElapsed: Math.round(meta.runElapsed),
      runEnemiesDefeated: meta.runEnemiesDefeated,
      runChestsOpened: meta.runChestsOpened,
      runGoldEarned: meta.runGoldEarned,
      runCrownsEarned: meta.runCrownsEarned,
    };
  }
  return buildCurrent();
}

export interface RunProgress {
  commanderId: CommanderId;
  relics: RelicId[];
  lordLevel: number;
  lordXp: number;
  lordUpgrades: Partial<Record<LordUpgradeId, number>>;
  pendingLordChoices: LordUpgradeId[];
  queuedLordLevelUps: number;
  weatherId: WeatherId;
  battleAtNight: boolean;
  squadFormation: SquadFormation;
  eventBonuses: Phase4EventAccumulatedBonuses;
  nextWaveHpReduction: number;
  pendingCrowns: number;
  lakeAmbushTriggeredCycle: number;
  equippedWeapon: WeaponId | null;
}

// Progreso de la partida guardada con valores por defecto para los campos que no tienen las partidas antiguas.
export function readRunProgress(saved: DayCheckpoint, fallbackCommanderId: CommanderId): RunProgress {
  return {
    commanderId: saved.commanderId ?? fallbackCommanderId,
    relics: saved.relics ? [...saved.relics] : [],
    lordLevel: saved.lordLevel ?? 1,
    lordXp: saved.lordXp ?? 0,
    lordUpgrades: saved.lordUpgrades ? { ...saved.lordUpgrades } : {},
    pendingLordChoices: saved.pendingLordChoices ? [...saved.pendingLordChoices] : [],
    queuedLordLevelUps: saved.queuedLordLevelUps ?? 0,
    weatherId: saved.weatherId ?? 'clear',
    battleAtNight: saved.battleAtNight ?? true,
    squadFormation: saved.squadFormation ?? 'block',
    eventBonuses: {
      supplies: saved.eventSuppliesBonus ?? 0,
      heroMaxHp: saved.eventHeroMaxHpBonus ?? 0,
      allyDamage: saved.eventAllyDamageBonus ?? 0,
      allyHp: saved.eventAllyHpBonus ?? 0,
      towerDamage: saved.eventTowerDamageBonus ?? 0,
    },
    nextWaveHpReduction: saved.nextWaveHpReduction ?? 0,
    pendingCrowns: saved.pendingCrowns ?? 0,
    lakeAmbushTriggeredCycle: saved.lakeAmbushTriggeredCycle ?? -1,
    equippedWeapon: saved.equippedWeapon ?? null,
  };
}

export interface RunStatsProgress {
  runElapsed: number;
  runEnemiesDefeated: number;
  runChestsOpened: number;
  runGoldEarned: number;
  runCrownsEarned: number;
}

export function readRunStats(saved: SavedActiveRun): RunStatsProgress {
  return {
    runElapsed: saved.runElapsed ?? 0,
    runEnemiesDefeated: saved.runEnemiesDefeated ?? 0,
    runChestsOpened: saved.runChestsOpened ?? 0,
    runGoldEarned: saved.runGoldEarned ?? 0,
    runCrownsEarned: saved.runCrownsEarned ?? 0,
  };
}
