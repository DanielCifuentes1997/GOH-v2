// Quién le gana a quién. Una sola tabla para el daño, la adaptación enemiga y lo que muestra la ventana de construir.
import { ALLY_UNITS, BUILDINGS } from './config';
import type { AllyUnitType, BuildingType, EnemyType } from './types';

interface Matchup {
  strong: EnemyType[];
  weak: EnemyType[];
  bonus: number;
}

const BOSSES: EnemyType[] = ['boss_golem', 'boss_titan', 'boss_obsidian'];
const ARMORED: EnemyType[] = ['brute', 'shieldbearer', ...BOSSES];
const BACK_LINE: EnemyType[] = ['skirmisher', 'crossbowman', 'mage', 'shaman', 'pyromancer'];

export const MATCHUPS: Record<AllyUnitType, Matchup> = {
  shield_infantry: { strong: ['skirmisher', 'crossbowman'], weak: ['brute', 'pyromancer', 'mage'], bonus: 1.3 },
  pikeman: { strong: ARMORED, weak: ['skirmisher', 'crossbowman', 'wraith'], bonus: 1.35 },
  shock_swordsman: { strong: ['lancer', 'orc'], weak: ['brute', 'pyromancer', 'mage'], bonus: 1.3 },
  archer: { strong: ['goblin', 'berserker', 'wraith', 'lancer'], weak: ['shieldbearer', 'brute'], bonus: 1.3 },
  crossbowman: { strong: ARMORED, weak: ['berserker', 'goblin', 'wraith'], bonus: 1.3 },
  scout_rider: { strong: BACK_LINE, weak: ['lancer'], bonus: 1.35 },
  heavy_knight: { strong: BACK_LINE, weak: ['lancer'], bonus: 1.35 },
  war_dog: { strong: BACK_LINE, weak: ['lancer', 'brute'], bonus: 1.35 },
  war_bear: { strong: ['goblin', 'orc', 'berserker'], weak: ['lancer', 'skirmisher', 'crossbowman'], bonus: 1.25 },
  cleric: { strong: [], weak: ['berserker', 'wraith'], bonus: 1 },
  battle_mage: { strong: ['shieldbearer', 'orc'], weak: ['berserker', 'wraith'], bonus: 1.3 },
  mobile_ballista: { strong: ARMORED, weak: ['berserker', 'wraith'], bonus: 1.3 },
};

// Lo que recibe de más una tropa cuando la golpea su enemigo natural.
export const HUNTER_DAMAGE = 1.8;

export function hunterMultiplier(attacker: EnemyType | undefined, victim: AllyUnitType): number {
  return attacker && MATCHUPS[victim].weak.includes(attacker) ? HUNTER_DAMAGE : 1;
}

export const ENEMY_PLURALS: Record<EnemyType, string> = {
  goblin: 'Goblins',
  orc: 'Orcos',
  skirmisher: 'Hostigadores',
  crossbowman: 'Ballesteros',
  shieldbearer: 'Escuderos',
  berserker: 'Berserkers',
  lancer: 'Lanceros',
  shaman: 'Chamanes',
  pyromancer: 'Pirómanos',
  brute: 'Brutos',
  mage: 'Magos',
  wraith: 'Espectros',
  boss_golem: 'Jefes',
  boss_titan: 'Jefes',
  boss_obsidian: 'Jefes',
};

const names = (types: EnemyType[]) => [...new Set(types.map((t) => ENEMY_PLURALS[t]))];

// Fuerte y débil contra qué es un edificio de ejército, según las tropas que entrena en ese nivel.
export function buildingMatchup(type: BuildingType, level: number): { strong: string[]; weak: string[] } | null {
  const roster = BUILDINGS[type].levels[Math.max(0, Math.min(2, level - 1))].unitRoster;
  if (!roster) return null;
  const units = roster.map((r) => r.unitType);
  const strong = units.flatMap((u) => MATCHUPS[u].strong);
  // Si otra tropa del mismo edificio vence a ese enemigo, el edificio no es débil contra él.
  const weak = units.flatMap((u) => MATCHUPS[u].weak).filter((e) => !strong.includes(e));
  return { strong: names(strong), weak: names(weak) };
}

export type ArmyCount = Partial<Record<AllyUnitType, number>>;

const MIN_ARMY_SUPPLIES = 4;
const RELIANCE = 0.5;
const MAX_HUNTERS = 2;

// Enemigos que le ganan a la mayor parte del ejército; vacío si es variado o todavía muy pequeño.
export function huntersOf(army: ArmyCount, inFaction: ReadonlySet<EnemyType>): { mainTroop: AllyUnitType; hunters: EnemyType[] } | null {
  const troops = (Object.keys(army) as AllyUnitType[])
    .map((type) => ({ type, supplies: (army[type] ?? 0) * ALLY_UNITS[type].supplyCost }))
    .filter((t) => t.supplies > 0)
    .sort((a, b) => b.supplies - a.supplies);
  const total = troops.reduce((sum, t) => sum + t.supplies, 0);
  if (total < MIN_ARMY_SUPPLIES) return null;

  const beaten = new Map<EnemyType, number>();
  const add = (enemy: EnemyType, supplies: number) => beaten.set(enemy, (beaten.get(enemy) ?? 0) + supplies);
  for (const t of troops) {
    for (const e of MATCHUPS[t.type].weak) add(e, t.supplies);
    // Las tropas que frenan a ese enemigo cubren a las demás.
    for (const e of MATCHUPS[t.type].strong) add(e, -t.supplies);
  }
  const hunters = [...beaten]
    .filter(([, supplies]) => supplies / total >= RELIANCE)
    .sort((a, b) => b[1] - a[1] || Number(inFaction.has(b[0])) - Number(inFaction.has(a[0])))
    .slice(0, MAX_HUNTERS)
    .map(([type]) => type);
  if (hunters.length === 0) return null;
  const mainTroop = troops.find((t) => MATCHUPS[t.type].weak.includes(hunters[0]))!.type;
  return { mainTroop, hunters };
}
