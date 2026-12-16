import { getXpRequiredForLordLevel, type Phase4EventAccumulatedBonuses } from './rules';
import type { DawnEventOption } from './types';

export interface LordXpResult {
  level: number;
  xp: number;
  leveledUp: boolean;
}

// Suma XP al Señor y sube todos los niveles que alcance; el XP sobrante queda para el siguiente nivel.
export function addLordXp(level: number, xp: number, amount: number): LordXpResult {
  let nextLevel = level;
  let nextXp = xp + Math.round(amount);
  let leveledUp = false;
  while (nextXp >= getXpRequiredForLordLevel(nextLevel)) {
    nextXp -= getXpRequiredForLordLevel(nextLevel);
    nextLevel += 1;
    leveledUp = true;
  }
  return { level: nextLevel, xp: nextXp, leveledUp };
}

// Cola de mejoras del Señor: cada nivel subido da una elección. Si no hay una elección a la vista se muestra
// una ya y el resto queda en cola; si ya hay una, todos los niveles nuevos van a la cola.
export function queueLordLevelUps(
  hasChoiceShown: boolean,
  queued: number,
  levelsGained: number,
): { showNewChoice: boolean; queued: number } {
  if (levelsGained <= 0) return { showNewChoice: false, queued };
  if (!hasChoiceShown) return { showNewChoice: true, queued: queued + levelsGained - 1 };
  return { showNewChoice: false, queued: queued + levelsGained };
}

export interface DawnOptionBonuses {
  bonuses: Phase4EventAccumulatedBonuses;
  nextWaveHpReduction: number;
}

// Bonos que acumula una decisión del amanecer. La reducción de vida de la próxima oleada tiene tope de 35%.
export function applyDawnOptionBonuses(
  bonuses: Phase4EventAccumulatedBonuses,
  nextWaveHpReduction: number,
  option: DawnEventOption,
): DawnOptionBonuses {
  const next = { ...bonuses };
  if (option.suppliesDelta) next.supplies += option.suppliesDelta;
  if (option.heroMaxHpDelta) next.heroMaxHp += option.heroMaxHpDelta;
  if (option.allyDamageBonus) next.allyDamage += option.allyDamageBonus;
  if (option.allyHpBonus) next.allyHp += option.allyHpBonus;
  if (option.towerDamageBonus) next.towerDamage += option.towerDamageBonus;
  const reduction = option.weakenNextWavePct
    ? Math.min(0.35, nextWaveHpReduction + option.weakenNextWavePct)
    : nextWaveHpReduction;
  return { bonuses: next, nextWaveHpReduction: reduction };
}
