import { BIOMES, DIFFICULTIES } from './config';
import { computeDawnCrownReward, generateWaveDefinition } from './rules';
import type { BiomeId, BuildingType, DifficultyId, EnemyType, Vec2, WaveDefinition, WaveGroup } from './types';

// Batalla final: el ejército del señor enemigo sale al campo, se retira a su fortaleza si va perdiendo
// y se gana al destruir su castillo.

export interface EnemyLord {
  id: string;
  name: string;
  type: EnemyType;
  // Parte del ejército que baja por el centro con el señor; el resto ataca la muralla por los lados.
  centerShare: number;
  // Con esta parte de los suyos en pie, o menos, se retiran.
  retreatAt: number;
  // Se quedan cuidando el patio.
  reserve: EnemyType[];
}

// Un reino puede tener varios señores; hoy cada uno tiene uno.
export const ENEMY_LORDS: Record<BiomeId, EnemyLord[]> = {
  emerald: [
    {
      id: 'gorr',
      name: BIOMES.emerald.bossName,
      type: BIOMES.emerald.bossType,
      centerShare: 0.7,
      retreatAt: 0.35,
      reserve: ['orc', 'orc', 'berserker', 'shaman'],
    },
  ],
  fjord: [
    {
      id: 'tribuno',
      name: BIOMES.fjord.bossName,
      type: BIOMES.fjord.bossType,
      centerShare: 0.7,
      retreatAt: 0.35,
      reserve: ['shieldbearer', 'shieldbearer', 'crossbowman', 'crossbowman', 'shaman'],
    },
  ],
  crater: [
    {
      id: 'senora_ceniza',
      name: BIOMES.crater.bossName,
      type: BIOMES.crater.bossType,
      centerShare: 0.7,
      retreatAt: 0.35,
      reserve: ['berserker', 'berserker', 'pyromancer', 'pyromancer', 'mage', 'shaman'],
    },
  ],
};

export function getEnemyLord(biomeId: BiomeId): EnemyLord {
  return ENEMY_LORDS[biomeId][0];
}

export const FINAL_BATTLE = {
  // Vida base; la dificultad la multiplica como a cualquier enemigo.
  gateHp: { emerald: 12000, fjord: 14000, crater: 16000 } as Record<BiomeId, number>,
  castleHp: { emerald: 25000, fjord: 29000, crater: 33000 } as Record<BiomeId, number>,
  archerHp: { emerald: 80, fjord: 100, crater: 110 } as Record<BiomeId, number>,
  // Las flechas casi no dañan la piedra; las máquinas de asedio están hechas para eso.
  rangedOnStone: 0.35,
  magicOnStone: 0.7,
  siegeOnStone: 2.5,
  // Metros de muralla que caen a cada lado de la puerta.
  breachHalfWidth: 9,
  retreatSpeed: 8.5,
  // Parte de los que se retiran que se queda frenando a quien los persigue.
  rearGuardShare: 0.35,
  // El grueso arranca a estos metros de su punto de reunión, y nunca a la vista del jugador.
  departDistance: 150,
  departUnseen: 100,
  // Con el jugador así de cerca de la fortaleza cerrada, sus tiradores suben a la muralla.
  siegeAlert: 45,
  battlementCap: 6,
  // Desde lo alto llegan más lejos.
  battlementRange: 1.3,
  // Con la puerta caída salen a buscar a quien esté a esta distancia de la fortaleza.
  breachReach: 30,
  // Si el héroe y sus tropas se alejan más que esto del asedio, los de adentro salen a contraatacar.
  sallyDistance: 120,
  sallyDelay: 20,
  collapseSeconds: 3,
};

export type StructureKind = 'gate' | 'castle' | 'archer';

export function structureDamage(kind: StructureKind, damage: number, source: 'melee' | 'ranged' | 'magic' | 'siege'): number {
  if (kind === 'archer') return Math.max(1, Math.round(damage));
  const mult =
    source === 'ranged'
      ? FINAL_BATTLE.rangedOnStone
      : source === 'magic'
        ? FINAL_BATTLE.magicOnStone
        : source === 'siege'
          ? FINAL_BATTLE.siegeOnStone
          : 1;
  return Math.max(1, Math.round(damage * mult));
}

export function structureMaxHp(kind: StructureKind, biomeId: BiomeId, difficulty: DifficultyId): number {
  const base = kind === 'gate' ? FINAL_BATTLE.gateHp : kind === 'castle' ? FINAL_BATTLE.castleHp : FINAL_BATTLE.archerHp;
  return Math.round(base[biomeId] * DIFFICULTIES[difficulty].enemyHpMult);
}

// Día desde el que se puede atacar la fortaleza.
export function isAssaultOpen(biomeId: BiomeId, night: number, isInfinite: boolean): boolean {
  return !isInfinite && night >= BIOMES[biomeId].nights;
}

// El ejército del día con el señor al frente: la mayor parte por el centro y dos grupos por los lados.
export function generateFinalWave(
  biomeId: BiomeId,
  night: number,
  difficulty: DifficultyId,
  buildingCounts?: Partial<Record<BuildingType, number>>,
): WaveDefinition {
  const lord = getEnemyLord(biomeId);
  const base = generateWaveDefinition(biomeId, night, false, difficulty, buildingCounts);
  const totals = new Map<EnemyType, number>();
  for (const g of base.groups) totals.set(g.type, (totals.get(g.type) ?? 0) + g.count);

  const groups: WaveGroup[] = [];
  let side = 0;
  for (const [type, count] of totals) {
    const flanks = Math.floor(count * (1 - lord.centerShare));
    groups.push({ type, count: count - flanks, portalIndex: 0, delayBetween: 0.4 });
    // Los impares se turnan para que los dos lados queden parejos.
    const first = Math.ceil(flanks / 2);
    const west = side % 2 === 0 ? first : flanks - first;
    if (flanks % 2 === 1) side++;
    if (west > 0) groups.push({ type, count: west, portalIndex: 1, delayBetween: 0.8 });
    if (flanks - west > 0) groups.push({ type, count: flanks - west, portalIndex: 2, delayBetween: 0.8 });
  }
  groups.push({ type: lord.type, count: 1, portalIndex: 0, delayBetween: 1 });

  return { ...base, groups, isBossNight: true, crownReward: computeDawnCrownReward(night, biomeId, true, difficulty) };
}

export function shouldRetreat(lord: EnemyLord, initial: number, alive: number): boolean {
  return initial > 0 && alive / initial <= lord.retreatAt;
}

export type FinalStage = 'field' | 'siege' | 'breach' | 'won';

export function finalStage(s: { castleDown: boolean; gateDown: boolean; retreated: boolean }): FinalStage {
  if (s.castleDown) return 'won';
  if (s.gateDown) return 'breach';
  return s.retreated ? 'siege' : 'field';
}

// Distancia de un punto a una estructura (caja sin girar) y el punto más cercano de ella.
export function gapToBox(box: { hx: number; hz: number }, center: Vec2, x: number, z: number): { gap: number; x: number; z: number } {
  const nx = Math.max(center.x - box.hx, Math.min(center.x + box.hx, x));
  const nz = Math.max(center.z - box.hz, Math.min(center.z + box.hz, z));
  return { gap: Math.hypot(x - nx, z - nz), x: nx, z: nz };
}
