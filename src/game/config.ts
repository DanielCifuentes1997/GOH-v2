// ============================================================================
// BASTIÓN DEL ALBA — Config & Data Module
// Difficulty, Biomes, Army Buildings (Infantry/Archers/Cavalry/Dogs->Bears),
// Massive Remote Islands, Large Multi-Room Caverns, Boss Chests & Missions
// ============================================================================

import type {
  AllyUnitConfig,
  AllyUnitType,
  BiomeConfig,
  BiomeId,
  BiomeMapLayout,
  BuildingConfig,
  BuildingType,
  CastleLevelStats,
  DifficultyConfig,
  DifficultyId,
  EnemyArchetypeConfig,
  EnemyType,
  FactionConfig,
  FactionId,
  MissionDefinition,
  UpgradeConfig,
  SaveData,
  UpgradeId,
  WeaponConfig,
  WeaponId,
} from './types';
import { buildBiomeMapLayout, getWorldShape } from './maps';
import { applyGuardedLootRules, type DangerRingRadii } from './maps/guardedLoot';

// ----------------------------------------------------------------------------
// 0. DIFFICULTY PRESETS & ARMY UNIT LABELS
// ----------------------------------------------------------------------------
export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  normal: {
    id: 'normal',
    name: 'Normal',
    description:
      'Economía exigente, defensas perdidas si son destruidas y hordas equilibradas. Requiere granjas, ejército y exploración.',
    startingGoldMult: 1.0,
    buildingCostMult: 1.0,
    foundationCost: 12,
    enemyHpMult: 1.35,
    enemyDamageMult: 1.25,
    enemySpeedMult: 1.04,
    killGoldMult: 0.72,
    dawnRepairRatio: 0.35,
  },
  hard: {
    id: 'hard',
    name: 'Difícil',
    description:
      'Oro muy escaso, enemigos temibles y mejoras costosas. Solo para estrategas que dominen ejército, cuevas e islas.',
    startingGoldMult: 0.78,
    buildingCostMult: 1.22,
    foundationCost: 16,
    enemyHpMult: 1.72,
    enemyDamageMult: 1.5,
    enemySpeedMult: 1.14,
    killGoldMult: 0.55,
    dawnRepairRatio: 0.2,
  },
};

export const ALLY_UNIT_ORDER: AllyUnitType[] = [
  'shield_infantry',
  'pikeman',
  'shock_swordsman',
  'archer',
  'crossbowman',
  'scout_rider',
  'heavy_knight',
  'war_dog',
  'war_bear',
  'cleric',
  'battle_mage',
  'mobile_ballista',
];

export const ALLY_UNIT_LABELS: Record<AllyUnitType, string> = {
  shield_infantry: 'Infantería con Escudo',
  pikeman: 'Lancero Piquero',
  shock_swordsman: 'Espadachín de Choque',
  archer: 'Arquero',
  crossbowman: 'Ballestero Perforante',
  scout_rider: 'Jinete Explorador',
  heavy_knight: 'Caballero Pesado',
  war_dog: 'Perro de Guerra',
  war_bear: 'Oso de Guerra',
  cleric: 'Clérigo Sanador',
  battle_mage: 'Mago de Batalla',
  mobile_ballista: 'Balista Móvil',
};

export const ALLY_UNITS: Record<AllyUnitType, AllyUnitConfig> = {
  shield_infantry: {
    type: 'shield_infantry',
    label: 'Infantería con Escudo',
    roleTag: 'Tanque · -40% daño a distancia',
    buildingType: 'barracks',
    maxHp: 215,
    damage: 16,
    speed: 7.8,
    attackRange: 2.0,
    attackCooldown: 0.96,
    damageSource: 'melee',
    supplyCost: 1,
    isRanged: false,
    rangedResistance: 0.4,
  },
  pikeman: {
    type: 'pikeman',
    label: 'Lancero Piquero',
    roleTag: 'Antipesado (+35% Brutos/Jefes)',
    buildingType: 'barracks',
    maxHp: 155,
    damage: 21,
    speed: 8.3,
    attackRange: 2.8,
    attackCooldown: 0.92,
    damageSource: 'melee',
    supplyCost: 1,
    isRanged: false,
  },
  shock_swordsman: {
    type: 'shock_swordsman',
    label: 'Espadachín de Choque',
    roleTag: 'Asalto DPS rápido',
    buildingType: 'barracks',
    maxHp: 175,
    damage: 30,
    speed: 9.4,
    attackRange: 2.1,
    attackCooldown: 0.72,
    damageSource: 'melee',
    supplyCost: 1,
    isRanged: false,
  },
  archer: {
    type: 'archer',
    label: 'Arquero',
    roleTag: 'Distancia (+30% ligeros/voladores)',
    buildingType: 'archery_camp',
    maxHp: 112,
    damage: 20,
    speed: 8.8,
    attackRange: 15.0,
    attackCooldown: 0.98,
    damageSource: 'ranged',
    supplyCost: 1,
    isRanged: true,
  },
  crossbowman: {
    type: 'crossbowman',
    label: 'Ballestero Perforante',
    roleTag: 'Perfora Escudos (+30% blindados)',
    buildingType: 'archery_camp',
    maxHp: 128,
    damage: 32,
    speed: 8.1,
    attackRange: 16.5,
    attackCooldown: 1.32,
    damageSource: 'siege',
    supplyCost: 1,
    isRanged: true,
  },
  scout_rider: {
    type: 'scout_rider',
    label: 'Jinete Explorador',
    roleTag: 'Flanqueo (+35% distancia/apoyo)',
    buildingType: 'stables',
    maxHp: 195,
    damage: 26,
    speed: 13.4,
    attackRange: 2.4,
    attackCooldown: 0.84,
    damageSource: 'melee',
    supplyCost: 1,
    isRanged: false,
  },
  heavy_knight: {
    type: 'heavy_knight',
    label: 'Caballero Pesado',
    roleTag: 'Carga blindada (+35% distancia)',
    buildingType: 'stables',
    maxHp: 345,
    damage: 42,
    speed: 12.2,
    attackRange: 2.6,
    attackCooldown: 1.02,
    damageSource: 'melee',
    supplyCost: 2,
    isRanged: false,
  },
  war_dog: {
    type: 'war_dog',
    label: 'Perro de Guerra',
    roleTag: 'Cazador veloz (+35% chamanes)',
    buildingType: 'kennel',
    maxHp: 115,
    damage: 17,
    speed: 12.8,
    attackRange: 1.8,
    attackCooldown: 0.66,
    damageSource: 'melee',
    supplyCost: 1,
    isRanged: false,
  },
  war_bear: {
    type: 'war_bear',
    label: 'Oso de Guerra',
    roleTag: 'Coloso acorazado cuerpo a cuerpo',
    buildingType: 'kennel',
    maxHp: 480,
    damage: 48,
    speed: 9.8,
    attackRange: 2.6,
    attackCooldown: 1.12,
    damageSource: 'melee',
    supplyCost: 2,
    isRanged: false,
  },
  cleric: {
    type: 'cleric',
    label: 'Clérigo Sanador',
    roleTag: 'Cura Héroe y tropas en combate',
    buildingType: 'sanctuary',
    maxHp: 130,
    damage: 14,
    speed: 8.5,
    attackRange: 13.5,
    attackCooldown: 2.15,
    damageSource: 'magic',
    supplyCost: 1,
    isRanged: true,
    isHealer: true,
    healAmount: 42,
  },
  battle_mage: {
    type: 'battle_mage',
    label: 'Mago de Batalla',
    roleTag: 'Orbes arcanos en área (Magia)',
    buildingType: 'sanctuary',
    maxHp: 118,
    damage: 34,
    speed: 8.3,
    attackRange: 15.5,
    attackCooldown: 1.48,
    damageSource: 'magic',
    supplyCost: 2,
    isRanged: true,
    splashRadius: 3.6,
  },
  mobile_ballista: {
    type: 'mobile_ballista',
    label: 'Balista Móvil',
    roleTag: 'Asedio móvil (+30% blindados/jefes)',
    buildingType: 'siege_workshop',
    maxHp: 260,
    damage: 62,
    speed: 7.4,
    attackRange: 19.5,
    attackCooldown: 1.85,
    damageSource: 'siege',
    supplyCost: 2,
    isRanged: true,
  },
};

// ----------------------------------------------------------------------------
// 0B. THREE ENEMY FACTIONS (Mapped to the 3 Biomes)
// ----------------------------------------------------------------------------
export const FACTIONS: Record<FactionId, FactionConfig> = {
  fang_clans: {
    id: 'fang_clans',
    name: 'Clanes del Colmillo',
    tagline: 'Hostigadores ágiles, berserkers cazadores, chamanes y fuerza bruta.',
    accentColor: '#fb923c',
    bossName: 'Gorr, el Rey Colmillo',
    signatureUnits: ['skirmisher', 'berserker', 'lancer', 'shaman', 'orc', 'brute'],
  },
  iron_legion: {
    id: 'iron_legion',
    name: 'Legión de Hierro',
    tagline: 'Escuderos blindados contra flechas, ballesteros de precisión y asedio pesado.',
    accentColor: '#93c5fd',
    bossName: 'El Tribuno de Hierro',
    signatureUnits: ['shieldbearer', 'crossbowman', 'lancer', 'brute', 'orc', 'shaman'],
  },
  ash_cult: {
    id: 'ash_cult',
    name: 'Culto de la Ceniza',
    tagline: 'Pirómanos con bombas ígneas, magos oscuros, espectros y chamanes abisales.',
    accentColor: '#f87171',
    bossName: 'La Señora de la Ceniza',
    signatureUnits: ['pyromancer', 'mage', 'wraith', 'lancer', 'shaman', 'berserker'],
  },
};

// ----------------------------------------------------------------------------
// 1. BIOMES (Massive Open-World Main Island + Huge Sea Islands)
// ----------------------------------------------------------------------------
export const BIOMES: Record<BiomeId, BiomeConfig> = {
  emerald: {
    id: 'emerald',
    name: 'Isla Esmeralda',
    subtitle: 'Clanes del Colmillo · Batalla final desde el día 9',
    factionId: 'fang_clans',
    nights: 9,
    bossType: 'boss_golem',
    bossName: 'Gorr, el Rey Colmillo',
    description:
      'Territorio de los Clanes del Colmillo: hostigadores de jabalinas, berserkers salvajes y chamanes curadores. Destruye la fortaleza de Gorr, el Rey Colmillo, para conquistar la isla.',
    palette: {
      skyDay: 0x5da4dc,
      skyNight: 0x091120,
      fogDay: 0x7ab6e2,
      fogNight: 0x0a1324,
      sunDay: 0xffebba,
      moonNight: 0x6296e0,
      hemiSkyDay: 0x8bc7f5,
      hemiGroundDay: 0x355228,
      hemiSkyNight: 0x223b66,
      hemiGroundNight: 0x0d141f,
      groundPrimary: 0x458234,
      groundSecondary: 0x579440,
      groundCliff: 0x61594f,
      waterColor: 0x1d77ad,
      waterEmissive: 0x061d2e,
      foliagePrimary: 0x23592d,
      foliageSecondary: 0x2f7039,
      rockColor: 0x736e66,
      accentGlow: 0xffc857,
      minimapLand: '#4c7e3b',
      minimapWater: '#1b5f88',
      minimapRoad: '#a68756',
    },
    liquidType: 'water',
    islandRadius: 138,
    playableRadius: 128,
  },
  fjord: {
    id: 'fjord',
    name: 'Fiordo Helado',
    subtitle: 'Legión de Hierro · Batalla final desde el día 9',
    factionId: 'iron_legion',
    nights: 9,
    bossType: 'boss_titan',
    bossName: 'El Tribuno de Hierro',
    description:
      'Bastión de la Legión de Hierro: escuderos que bloquean flechas, ballesteros disciplinados y arietes de asedio. Destruye la fortaleza de El Tribuno de Hierro para conquistar el fiordo.',
    palette: {
      skyDay: 0x8ebde0,
      skyNight: 0x0a1222,
      fogDay: 0xa6cde8,
      fogNight: 0x0c1629,
      sunDay: 0xfff0d6,
      moonNight: 0x75baff,
      hemiSkyDay: 0xb0d9fa,
      hemiGroundDay: 0x5d7087,
      hemiSkyNight: 0x2c4b78,
      hemiGroundNight: 0x111a29,
      groundPrimary: 0xc5d8e8,
      groundSecondary: 0xaec6db,
      groundCliff: 0x526070,
      waterColor: 0x5ba3c9,
      waterEmissive: 0x0f2f45,
      foliagePrimary: 0x264d57,
      foliageSecondary: 0x3b6873,
      rockColor: 0x617182,
      accentGlow: 0x7ae3ff,
      minimapLand: '#b7cee0',
      minimapWater: '#4b8fb5',
      minimapRoad: '#8598ab',
    },
    liquidType: 'ice',
    islandRadius: 142,
    playableRadius: 132,
  },
  crater: {
    id: 'crater',
    name: 'Cráter Ceniza',
    subtitle: 'Culto de la Ceniza · Batalla final desde el día 10',
    factionId: 'ash_cult',
    nights: 10,
    bossType: 'boss_obsidian',
    bossName: 'La Señora de la Ceniza',
    description:
      'Dominio del Culto de la Ceniza: pirómanos explosivos, magos oscuros, espectros y chamanes abisales. Destruye la fortaleza de La Señora de la Ceniza para conquistar el cráter.',
    palette: {
      skyDay: 0x6b483e,
      skyNight: 0x170a0f,
      fogDay: 0x7d5342,
      fogNight: 0x1c0b12,
      sunDay: 0xffab5e,
      moonNight: 0xc95e49,
      hemiSkyDay: 0xcf7c5d,
      hemiGroundDay: 0x332420,
      hemiSkyNight: 0x4f2020,
      hemiGroundNight: 0x170b0d,
      groundPrimary: 0x362f32,
      groundSecondary: 0x473a39,
      groundCliff: 0x241e21,
      waterColor: 0xd43e11,
      waterEmissive: 0xff540f,
      foliagePrimary: 0x302426,
      foliageSecondary: 0x4d2c24,
      rockColor: 0x3f3538,
      accentGlow: 0xff702b,
      minimapLand: '#44383a',
      minimapWater: '#cc4414',
      minimapRoad: '#6b534c',
    },
    liquidType: 'lava',
    islandRadius: 146,
    playableRadius: 136,
  },
};

// Concentric Danger Ring Radii on the Massive Main Island
export const DANGER_RING_RADII = {
  safeEnd: 42,      // 0..42m: Tierras del Bastión (Safe Zone & Village)
  frontierEnd: 76,  // 42..76m: Frontera (Low-Mid Danger)
  wildsEnd: 106,    // 76..106m: Tierras Salvajes (High Danger - Bring Army!)
} as const;

export const BIOME_ORDER: BiomeId[] = ['emerald', 'fjord', 'crater'];

// ----------------------------------------------------------------------------
// 2. CASTLE LEVELS (1 - 3)
// ----------------------------------------------------------------------------
export const CASTLE_LEVELS: [CastleLevelStats, CastleLevelStats, CastleLevelStats] = [
  {
    cost: 0,
    maxHp: 540,
    passiveIncome: 8,
    supplyProvided: 4,
    turretDamage: 0,
    turretRange: 0,
    turretFireRate: 0,
  },
  {
    cost: 75,
    maxHp: 900,
    passiveIncome: 15,
    supplyProvided: 6,
    turretDamage: 24,
    turretRange: 20,
    turretFireRate: 1.05,
  },
  {
    cost: 135,
    maxHp: 1450,
    passiveIncome: 24,
    supplyProvided: 8,
    turretDamage: 38,
    turretRange: 24,
    turretFireRate: 1.5,
  },
];

// ----------------------------------------------------------------------------
// 3. BUILDINGS (18 Types: 4 Economy, 8 Defense Towers/Traps/Banners, 6 Army!)
// ----------------------------------------------------------------------------
export const BUILDINGS: Record<BuildingType, BuildingConfig> = {
  // --- ECONOMY ---
  farm: {
    type: 'farm',
    name: 'Granja con Molino',
    category: 'economy',
    shortRole: 'Oro + Suministros (+4/+7/+10)',
    description: 'Esencial para sostener un gran ejército: aporta Suministros de tropas y oro cada amanecer.',
    levels: [
      { cost: 22, maxHp: 140, income: 16, supplyProvided: 4 },
      { cost: 42, maxHp: 215, income: 30, supplyProvided: 7 },
      { cost: 72, maxHp: 310, income: 50, supplyProvided: 10 },
    ],
  },
  mine: {
    type: 'mine',
    name: 'Mina y Taller',
    category: 'economy',
    shortRole: 'Alta producción de oro',
    description: 'Inversión exigente, pero produce gran riqueza al amanecer si logras protegerla.',
    levels: [
      { cost: 44, maxHp: 185, income: 30 },
      { cost: 74, maxHp: 280, income: 54 },
      { cost: 115, maxHp: 410, income: 86 },
    ],
  },
  market: {
    type: 'market',
    name: 'Mercado Real',
    category: 'economy',
    shortRole: 'Oro base + botín cercano',
    description: 'Otorga oro al amanecer y monedas extra por cada enemigo derrotado cerca.',
    levels: [
      { cost: 36, maxHp: 155, income: 12, range: 18, killBonusGold: 2 },
      { cost: 60, maxHp: 235, income: 22, range: 22, killBonusGold: 4 },
      { cost: 92, maxHp: 330, income: 34, range: 26, killBonusGold: 6 },
    ],
  },
  infirmary: {
    type: 'infirmary',
    name: 'Enfermería Real',
    category: 'economy',
    shortRole: 'Cura Héroe/tropas + reparación',
    description: 'Regenera la vida del Héroe y tropas aliadas cercanas y acelera la reparación al amanecer.',
    levels: [
      { cost: 34, maxHp: 185, range: 16, healAuraPerSec: 7 },
      { cost: 58, maxHp: 280, range: 19, healAuraPerSec: 12 },
      { cost: 90, maxHp: 400, range: 22, healAuraPerSec: 18 },
    ],
  },

  // --- DEFENSIVE TOWERS, BANNERS, TRAPS & WALLS ---
  wall: {
    type: 'wall',
    name: 'Muralla Fortificada',
    category: 'defense',
    shortRole: 'Bloquea y frena asaltos',
    description: 'Gran resistencia para frenar tropas terrestres en cuellos de botella.',
    levels: [
      { cost: 18, maxHp: 440 },
      { cost: 34, maxHp: 780 },
      { cost: 58, maxHp: 1280 },
    ],
  },
  spike_trap: {
    type: 'spike_trap',
    name: 'Trampa de Pinchos',
    category: 'defense',
    shortRole: 'Daña y frena al cruzar',
    description: 'Estacas metálicas económicas que hieren y ralentizan a enemigos terrestres al pisarlas.',
    levels: [
      { cost: 16, maxHp: 170, damage: 22, range: 3.6, fireRate: 1.1, slowFactor: 0.65, slowDuration: 2.0 },
      { cost: 28, maxHp: 250, damage: 38, range: 4.0, fireRate: 1.25, slowFactor: 0.58, slowDuration: 2.4 },
      { cost: 46, maxHp: 360, damage: 60, range: 4.4, fireRate: 1.4, slowFactor: 0.52, slowDuration: 2.8 },
    ],
  },
  archer: {
    type: 'archer',
    name: 'Torre de Arqueros',
    category: 'defense',
    shortRole: 'Disparo rápido y alcance',
    description: 'Lanza flechas veloces contra enemigos terrestres y voladores.',
    levels: [
      { cost: 30, maxHp: 185, damage: 15, range: 20, fireRate: 1.45 },
      { cost: 52, maxHp: 280, damage: 24, range: 23, fireRate: 1.85 },
      { cost: 86, maxHp: 400, damage: 37, range: 26, fireRate: 2.35 },
    ],
  },
  ballista_tower: {
    type: 'ballista_tower',
    name: 'Balista Perforante',
    category: 'defense',
    shortRole: 'Perfora Escudos y Jefes',
    description: 'Virotes pesados de largo alcance que ignoran escudos e infligen +40% a Brutos y Jefes.',
    levels: [
      { cost: 44, maxHp: 210, damage: 46, range: 26, fireRate: 0.72 },
      { cost: 72, maxHp: 320, damage: 76, range: 29, fireRate: 0.85 },
      { cost: 112, maxHp: 450, damage: 118, range: 32, fireRate: 1.0 },
    ],
  },
  brazier_tower: {
    type: 'brazier_tower',
    name: 'Brasero de Fuego',
    category: 'defense',
    shortRole: 'Fuego mágico en área',
    description: 'Arroja bombas de brea ardiente que abrasan grupos de enemigos y atraviesan escudos.',
    levels: [
      { cost: 42, maxHp: 195, damage: 26, range: 18, fireRate: 0.78, splashRadius: 4.4 },
      { cost: 68, maxHp: 295, damage: 44, range: 21, fireRate: 0.92, splashRadius: 5.2 },
      { cost: 105, maxHp: 420, damage: 68, range: 24, fireRate: 1.08, splashRadius: 6.0 },
    ],
  },
  war_banner: {
    type: 'war_banner',
    name: 'Estandarte de Guerra',
    category: 'defense',
    shortRole: 'Aura +22%/+35%/+50% daño',
    description: 'Estandarte de Casa Vaelor que potencia el daño del Héroe y todas las tropas aliadas cercanas.',
    levels: [
      { cost: 34, maxHp: 210, range: 16, damageAuraBonus: 0.22 },
      { cost: 58, maxHp: 310, range: 19, damageAuraBonus: 0.35 },
      { cost: 92, maxHp: 440, range: 23, damageAuraBonus: 0.5 },
    ],
  },
  cannon: {
    type: 'cannon',
    name: 'Torre de Cañón',
    category: 'defense',
    shortRole: 'Explosión parabólica en área',
    description: 'Artillería pesada y costosa con daño explosivo de área. Si cae, se pierde.',
    levels: [
      { cost: 54, maxHp: 215, damage: 32, range: 19, fireRate: 0.56, splashRadius: 4.5 },
      { cost: 88, maxHp: 325, damage: 52, range: 21, fireRate: 0.7, splashRadius: 5.4 },
      { cost: 135, maxHp: 455, damage: 78, range: 24, fireRate: 0.85, splashRadius: 6.3 },
    ],
  },
  ice: {
    type: 'ice',
    name: 'Torre de Hielo',
    category: 'defense',
    shortRole: 'Ralentiza 45% en área',
    description: 'Lanza cristales gélidos que dañan y frenan un 45% a los enemigos cercanos.',
    missionReward: true,
    levels: [
      { cost: 46, maxHp: 195, damage: 13, range: 18, fireRate: 0.98, splashRadius: 4.8, slowFactor: 0.55, slowDuration: 2.9 },
      { cost: 74, maxHp: 295, damage: 22, range: 21, fireRate: 1.2, splashRadius: 5.8, slowFactor: 0.55, slowDuration: 3.4 },
      { cost: 112, maxHp: 420, damage: 34, range: 23, fireRate: 1.48, splashRadius: 6.8, slowFactor: 0.55, slowDuration: 4.0 },
    ],
  },

  // --- ARMY BUILDINGS (6 Buildings -> 12 Iconic Casa Vaelor Troops with 1★-3★ Evolution!) ---
  barracks: {
    type: 'barracks',
    name: 'Cuartel de Infantería',
    category: 'army',
    shortRole: 'Escudo · Lancero · Espadachín',
    description: 'Entrena vanguardia de Casa Vaelor (1★-3★): Escuderos, Lanceros antipesados y Espadachines de Choque.',
    levels: [
      {
        cost: 36,
        maxHp: 240,
        range: 17,
        unitType: 'shield_infantry',
        soldierCount: 3,
        unitRoster: [
          { unitType: 'shield_infantry', count: 2 },
          { unitType: 'pikeman', count: 1 },
        ],
      },
      {
        cost: 64,
        maxHp: 350,
        range: 19,
        unitType: 'pikeman',
        soldierCount: 5,
        unitRoster: [
          { unitType: 'shield_infantry', count: 2 },
          { unitType: 'pikeman', count: 2 },
          { unitType: 'shock_swordsman', count: 1 },
        ],
      },
      {
        cost: 98,
        maxHp: 490,
        range: 21,
        unitType: 'shock_swordsman',
        soldierCount: 6,
        unitRoster: [
          { unitType: 'shield_infantry', count: 2 },
          { unitType: 'pikeman', count: 2 },
          { unitType: 'shock_swordsman', count: 2 },
        ],
      },
    ],
  },
  archery_camp: {
    type: 'archery_camp',
    name: 'Campo de Tiro',
    category: 'army',
    shortRole: 'Arqueros · Ballesteros Perfor.',
    description: 'Entrena Arqueros rápidos y, desde Nv.2, Ballesteros que perforan armaduras y escudos enemigos.',
    levels: [
      {
        cost: 40,
        maxHp: 205,
        range: 19,
        unitType: 'archer',
        soldierCount: 2,
        unitRoster: [{ unitType: 'archer', count: 2 }],
      },
      {
        cost: 68,
        maxHp: 305,
        range: 21,
        unitType: 'crossbowman',
        soldierCount: 3,
        unitRoster: [
          { unitType: 'archer', count: 2 },
          { unitType: 'crossbowman', count: 1 },
        ],
      },
      {
        cost: 104,
        maxHp: 425,
        range: 23,
        unitType: 'crossbowman',
        soldierCount: 4,
        unitRoster: [
          { unitType: 'archer', count: 2 },
          { unitType: 'crossbowman', count: 2 },
        ],
      },
    ],
  },
  stables: {
    type: 'stables',
    name: 'Establos de Caballería',
    category: 'army',
    shortRole: 'Jinetes · Caballeros Pesados',
    description: 'Entrena Jinetes Exploradores veloces y, desde Nv.2, Caballeros Pesados de carga devastadora.',
    levels: [
      {
        cost: 50,
        maxHp: 250,
        range: 19,
        unitType: 'scout_rider',
        soldierCount: 2,
        unitRoster: [{ unitType: 'scout_rider', count: 2 }],
      },
      {
        cost: 86,
        maxHp: 380,
        range: 21,
        unitType: 'heavy_knight',
        soldierCount: 3,
        unitRoster: [
          { unitType: 'scout_rider', count: 2 },
          { unitType: 'heavy_knight', count: 1 },
        ],
      },
      {
        cost: 128,
        maxHp: 530,
        range: 23,
        unitType: 'heavy_knight',
        soldierCount: 4,
        unitRoster: [
          { unitType: 'scout_rider', count: 2 },
          { unitType: 'heavy_knight', count: 2 },
        ],
      },
    ],
  },
  kennel: {
    type: 'kennel',
    name: 'Cubil de Bestias',
    category: 'army',
    shortRole: 'Perros · Nv.2-3 Osos Blindados',
    description: 'Nivel 1 entrena Perros de Guerra cazadores. En Nv.2-3 suma Osos de Guerra acorazados.',
    levels: [
      {
        cost: 34,
        maxHp: 215,
        range: 17,
        unitType: 'war_dog',
        soldierCount: 3,
        unitRoster: [{ unitType: 'war_dog', count: 3 }],
      },
      {
        cost: 72,
        maxHp: 355,
        range: 19,
        unitType: 'war_bear',
        soldierCount: 3,
        unitRoster: [
          { unitType: 'war_dog', count: 2 },
          { unitType: 'war_bear', count: 1 },
        ],
      },
      {
        cost: 118,
        maxHp: 515,
        range: 21,
        unitType: 'war_bear',
        soldierCount: 4,
        unitRoster: [
          { unitType: 'war_dog', count: 2 },
          { unitType: 'war_bear', count: 2 },
        ],
      },
    ],
  },
  sanctuary: {
    type: 'sanctuary',
    name: 'Capilla Arcana',
    category: 'army',
    shortRole: 'Clérigo Sanador · Mago Batalla',
    description: 'Entrena Clérigos que curan al Héroe y tropas en plena batalla, y Magos de Batalla de área.',
    levels: [
      {
        cost: 46,
        maxHp: 210,
        range: 19,
        unitType: 'cleric',
        soldierCount: 1,
        unitRoster: [{ unitType: 'cleric', count: 1 }],
      },
      {
        cost: 78,
        maxHp: 320,
        range: 21,
        unitType: 'battle_mage',
        soldierCount: 2,
        unitRoster: [
          { unitType: 'cleric', count: 1 },
          { unitType: 'battle_mage', count: 1 },
        ],
      },
      {
        cost: 118,
        maxHp: 450,
        range: 23,
        unitType: 'battle_mage',
        soldierCount: 4,
        unitRoster: [
          { unitType: 'cleric', count: 2 },
          { unitType: 'battle_mage', count: 2 },
        ],
      },
    ],
  },
  siege_workshop: {
    type: 'siege_workshop',
    name: 'Taller de Asedio',
    category: 'army',
    shortRole: 'Balista Móvil de Expedición',
    description: 'Construye Balistas Móviles con ruedas que acompañan tu ejército y perforan escudos y jefes.',
    levels: [
      {
        cost: 62,
        maxHp: 260,
        range: 22,
        unitType: 'mobile_ballista',
        soldierCount: 1,
        unitRoster: [{ unitType: 'mobile_ballista', count: 1 }],
      },
      {
        cost: 96,
        maxHp: 390,
        range: 24,
        unitType: 'mobile_ballista',
        soldierCount: 1,
        unitRoster: [{ unitType: 'mobile_ballista', count: 1 }],
      },
      {
        cost: 145,
        maxHp: 540,
        range: 26,
        unitType: 'mobile_ballista',
        soldierCount: 2,
        unitRoster: [{ unitType: 'mobile_ballista', count: 2 }],
      },
    ],
  },
};

export const BUILDING_ORDER: BuildingType[] = [
  'farm',
  'mine',
  'market',
  'infirmary',
  'wall',
  'spike_trap',
  'archer',
  'ballista_tower',
  'brazier_tower',
  'war_banner',
  'cannon',
  'ice',
  'barracks',
  'archery_camp',
  'stables',
  'kennel',
  'sanctuary',
  'siege_workshop',
];

// Edificios del menú de construcción. La muralla sobre cimiento ya no se ofrece: la reemplaza la muralla por tramos.
export const BUILD_MENU_ORDER: BuildingType[] = BUILDING_ORDER.filter((type) => type !== 'wall');

// ----------------------------------------------------------------------------
// 4. WEAPONS
// ----------------------------------------------------------------------------
export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  sword: {
    id: 'sword',
    name: 'Espada Real',
    keyHint: '1',
    role: 'Cuerpo a cuerpo · Arco amplio',
    description: 'Golpes cortantes en abanico que alcanzan a varios enemigos a la vez.',
    unlockCost: 0,
    upgradeBaseCost: 30,
    maxLevel: 5,
    baseDamage: 26,
    damagePerLevel: 5,
    attackCooldown: 0.44,
    range: 4.5,
    specialName: 'Torbellino de Acero',
    specialDesc: 'Giro circular 360° con gran daño y empuje.',
    specialCooldown: 6.5,
    specialDamageMult: 2.35,
    specialRadius: 6.6,
  },
  bow: {
    id: 'bow',
    name: 'Arco de Cazador',
    keyHint: '2',
    role: 'Distancia rápida · Móvil',
    description: 'Dispara flechas ágiles mientras te desplazas por el campo de batalla.',
    unlockCost: 48,
    upgradeBaseCost: 36,
    maxLevel: 5,
    baseDamage: 21,
    damagePerLevel: 4,
    attackCooldown: 0.3,
    range: 19.5,
    specialName: 'Lluvia de Flechas',
    specialDesc: 'Bombardeo continuo de flechas sobre la zona objetivo.',
    specialCooldown: 7.5,
    specialDamageMult: 0.85,
    specialRadius: 6.8,
  },
  staff: {
    id: 'staff',
    name: 'Báculo Arcano',
    keyHint: '3',
    role: 'Orbes explosivos · Control',
    description: 'Proyecta esferas arcanas que estallan al impactar contra grupos.',
    unlockCost: 75,
    upgradeBaseCost: 44,
    maxLevel: 5,
    baseDamage: 26,
    damagePerLevel: 5,
    attackCooldown: 0.56,
    range: 17.0,
    specialName: 'Nova Elemental',
    specialDesc: 'Explosión de fuego y escarcha que daña y ralentiza en gran radio.',
    specialCooldown: 8.5,
    specialDamageMult: 2.45,
    specialRadius: 8.6,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['sword', 'bow', 'staff'];

// ----------------------------------------------------------------------------
// 5. HERO & TOWER UPGRADES (Smithy, paid with campaign gold)
// ----------------------------------------------------------------------------
export const UPGRADES: Record<UpgradeId, UpgradeConfig> = {
  vitality: {
    id: 'vitality',
    name: 'Vitalidad del Héroe',
    description: 'Aumenta la vida máxima del héroe y su regeneración pasiva de forma equilibrada.',
    maxLevel: 5,
    costs: [28, 55, 88, 128, 175],
    effectLabel: (lv) => `+${lv * 20} Vida · +${(lv * 0.8).toFixed(1)}/s Regen`,
  },
  boots: {
    id: 'boots',
    name: 'Botas de Explorador',
    description: 'Incrementa la velocidad de movimiento y reduce el enfriamiento del Dash.',
    maxLevel: 5,
    costs: [28, 55, 88, 128, 175],
    effectLabel: (lv) => `+${lv * 5}% Vel. · -${(lv * 0.18).toFixed(2)}s Dash`,
  },
  siege: {
    id: 'siege',
    name: 'Ingeniería de Asedio',
    description: 'Potencia el daño y el alcance de todas las torres y la torreta del Castillo.',
    maxLevel: 5,
    costs: [42, 74, 115, 165, 220],
    effectLabel: (lv) => `+${lv * 7}% Daño · +${lv * 4}% Alcance`,
  },
};

export const UPGRADE_ORDER: UpgradeId[] = [
  'vitality',
  'boots',
  'siege',
];

// ----------------------------------------------------------------------------
// 6. ENEMY ARCHETYPES & 3-PHASE BOSSES (True Combat Roles!)
// ----------------------------------------------------------------------------
export const ENEMIES: Record<EnemyType, EnemyArchetypeConfig> = {
  goblin: {
    type: 'goblin',
    name: 'Goblin Saqueador',
    role: 'melee',
    maxHp: 64,
    speed: 7.5,
    damage: 13,
    attackRange: 1.9,
    attackCooldown: 0.88,
    goldReward: 2,
    radius: 0.65,
    isFlying: false,
    isBoss: false,
    targetPriority: 'economy',
    primaryColor: 0x4ca644,
    secondaryColor: 0x6b4a33,
    accentColor: 0xffe066,
    scale: 0.85,
  },
  orc: {
    type: 'orc',
    name: 'Guerrero Orco',
    role: 'melee',
    maxHp: 145,
    speed: 5.2,
    damage: 22,
    attackRange: 2.2,
    attackCooldown: 1.12,
    goldReward: 4,
    radius: 0.85,
    isFlying: false,
    isBoss: false,
    targetPriority: 'balanced',
    primaryColor: 0x3b7a38,
    secondaryColor: 0x4f443d,
    accentColor: 0xc94132,
    scale: 1.05,
  },
  skirmisher: {
    type: 'skirmisher',
    name: 'Hostigador',
    role: 'skirmisher',
    maxHp: 94,
    speed: 6.4,
    damage: 17,
    attackRange: 9.8,
    preferredRange: 8.4,
    attackCooldown: 1.38,
    goldReward: 4,
    radius: 0.72,
    isFlying: false,
    isBoss: false,
    targetPriority: 'ranged',
    projectileKind: 'javelin',
    primaryColor: 0x9a5b32,
    secondaryColor: 0x473326,
    accentColor: 0xf59e0b,
    scale: 0.96,
  },
  crossbowman: {
    type: 'crossbowman',
    name: 'Ballestero',
    role: 'ranged',
    maxHp: 108,
    speed: 4.8,
    damage: 24,
    attackRange: 13.8,
    preferredRange: 11.8,
    attackCooldown: 1.65,
    goldReward: 5,
    radius: 0.76,
    isFlying: false,
    isBoss: false,
    targetPriority: 'ranged',
    projectileKind: 'arrow',
    primaryColor: 0x475569,
    secondaryColor: 0x1e293b,
    accentColor: 0x38bdf8,
    scale: 1.0,
  },
  shieldbearer: {
    type: 'shieldbearer',
    name: 'Escudero de Hierro',
    role: 'vanguard',
    maxHp: 265,
    speed: 4.1,
    damage: 20,
    attackRange: 2.2,
    attackCooldown: 1.25,
    goldReward: 6,
    radius: 0.96,
    isFlying: false,
    isBoss: false,
    targetPriority: 'balanced',
    rangedResistance: 0.45,
    primaryColor: 0x526071,
    secondaryColor: 0x263140,
    accentColor: 0x93c5fd,
    scale: 1.15,
  },
  berserker: {
    type: 'berserker',
    name: 'Berserker',
    role: 'assassin',
    maxHp: 132,
    speed: 8.2,
    damage: 29,
    attackRange: 2.1,
    attackCooldown: 0.76,
    goldReward: 5,
    radius: 0.8,
    isFlying: false,
    isBoss: false,
    targetPriority: 'economy',
    primaryColor: 0x8f2d2d,
    secondaryColor: 0x3b1f1c,
    accentColor: 0xf97316,
    scale: 1.02,
  },
  lancer: {
    type: 'lancer',
    name: 'Lancero de Guerra',
    role: 'melee',
    maxHp: 165,
    speed: 5.6,
    damage: 26,
    attackRange: 3.1,
    attackCooldown: 1.1,
    goldReward: 5,
    radius: 0.82,
    isFlying: false,
    isBoss: false,
    targetPriority: 'balanced',
    primaryColor: 0x7a5a3a,
    secondaryColor: 0x3f3a36,
    accentColor: 0xdc4a3d,
    scale: 1.08,
  },
  shaman: {
    type: 'shaman',
    name: 'Chamán Oscuro',
    role: 'support',
    maxHp: 112,
    speed: 4.7,
    damage: 16,
    attackRange: 11.5,
    preferredRange: 10.2,
    attackCooldown: 1.85,
    goldReward: 6,
    radius: 0.76,
    isFlying: false,
    isBoss: false,
    targetPriority: 'ranged',
    projectileKind: 'darkBolt',
    healAmount: 48,
    healRadius: 12.5,
    primaryColor: 0x22543d,
    secondaryColor: 0x1b2622,
    accentColor: 0x34d399,
    scale: 1.02,
  },
  pyromancer: {
    type: 'pyromancer',
    name: 'Pirómano',
    role: 'ranged',
    maxHp: 114,
    speed: 4.6,
    damage: 25,
    attackRange: 13.5,
    preferredRange: 11.5,
    attackCooldown: 2.05,
    goldReward: 6,
    radius: 0.78,
    isFlying: false,
    isBoss: false,
    targetPriority: 'ranged',
    projectileKind: 'fireBomb',
    splashRadius: 3.5,
    primaryColor: 0x7c2d12,
    secondaryColor: 0x291512,
    accentColor: 0xff6b2b,
    scale: 1.02,
  },
  brute: {
    type: 'brute',
    name: 'Bruto Ariete',
    role: 'siege',
    maxHp: 370,
    speed: 3.4,
    damage: 50,
    attackRange: 2.6,
    attackCooldown: 1.7,
    goldReward: 8,
    radius: 1.25,
    isFlying: false,
    isBoss: false,
    targetPriority: 'walls',
    primaryColor: 0x6b453a,
    secondaryColor: 0x362f33,
    accentColor: 0xe07a34,
    scale: 1.48,
  },
  mage: {
    type: 'mage',
    name: 'Mago Oscuro',
    role: 'ranged',
    maxHp: 105,
    speed: 4.6,
    damage: 22,
    attackRange: 13.5,
    preferredRange: 11.6,
    attackCooldown: 1.75,
    goldReward: 5,
    radius: 0.75,
    isFlying: false,
    isBoss: false,
    targetPriority: 'ranged',
    projectileKind: 'darkBolt',
    primaryColor: 0x4b296b,
    secondaryColor: 0x241733,
    accentColor: 0xc95cff,
    scale: 1.0,
  },
  wraith: {
    type: 'wraith',
    name: 'Espectro Volador',
    role: 'assassin',
    maxHp: 118,
    speed: 6.4,
    damage: 20,
    attackRange: 3.4,
    attackCooldown: 1.2,
    goldReward: 6,
    radius: 0.85,
    isFlying: true,
    isBoss: false,
    targetPriority: 'castle',
    primaryColor: 0x2f4b6e,
    secondaryColor: 0x1a2638,
    accentColor: 0x5ef2e6,
    scale: 1.05,
  },
  boss_golem: {
    type: 'boss_golem',
    name: 'Gorr, el Rey Colmillo',
    role: 'boss',
    maxHp: 2250,
    speed: 3.0,
    damage: 64,
    attackRange: 3.6,
    attackCooldown: 1.95,
    goldReward: 34,
    radius: 2.1,
    isFlying: false,
    isBoss: true,
    targetPriority: 'castle',
    primaryColor: 0x6d5846,
    secondaryColor: 0x3b2f28,
    accentColor: 0xfb923c,
    scale: 2.35,
  },
  boss_titan: {
    type: 'boss_titan',
    name: 'El Tribuno de Hierro',
    role: 'boss',
    maxHp: 3000,
    speed: 3.1,
    damage: 76,
    attackRange: 3.8,
    attackCooldown: 1.88,
    goldReward: 40,
    radius: 2.2,
    isFlying: false,
    isBoss: true,
    targetPriority: 'castle',
    primaryColor: 0x5b7c99,
    secondaryColor: 0x26384d,
    accentColor: 0x7cf4ff,
    scale: 2.45,
  },
  boss_obsidian: {
    type: 'boss_obsidian',
    name: 'La Señora de la Ceniza',
    role: 'boss',
    maxHp: 3900,
    speed: 3.3,
    damage: 90,
    attackRange: 4.0,
    attackCooldown: 1.78,
    goldReward: 50,
    radius: 2.3,
    isFlying: false,
    isBoss: true,
    targetPriority: 'castle',
    primaryColor: 0x2b1d26,
    secondaryColor: 0x140d14,
    accentColor: 0xff5917,
    scale: 2.55,
  },
};

// ----------------------------------------------------------------------------
// 7. DEFAULT SAVE DATA (Fresh v3 Reset!)
// ----------------------------------------------------------------------------
export const DEFAULT_SAVE_DATA: SaveData = {
  version: 4,
  weaponsUnlocked: {
    sword: true,
    bow: false,
    staff: false,
  },
  buildingsUnlocked: [],
  biomesUnlocked: {
    emerald: true,
    fjord: true,
    crater: true,
  },
  biomesCompleted: {
    emerald: false,
    fjord: false,
    crater: false,
  },
  infiniteUnlocked: true,
  bestInfiniteNight: 0,
  totalEnemiesDefeated: 0,
  settings: {
    muted: false,
    autoAttack: true,
    difficulty: 'normal',
    commanderId: 'aldric',
    controlScheme: 'wasd',
    closeView: false,
  },
};

// ----------------------------------------------------------------------------
// 8. PROGRESSIVE MISSIONS (Frontier -> Wilds -> Darklands -> Caverns & Islands)
// ----------------------------------------------------------------------------
export const MISSIONS: MissionDefinition[] = [
  {
    id: 'm_outer_camp',
    title: 'Patrulla de la Frontera Oeste',
    description: 'Limpia el primer campamento en la Frontera y abre su cofre.',
    unlockNight: 1,
    locationLabel: 'Frontera · Oeste',
    targetKind: 'chest',
    targetId: 'chest_0',
    rewardGold: 22,
  },
  {
    id: 'm_cave_north',
    title: 'Incursión a la Gran Gruta del Eco',
    description: 'Reúne un ejército, cruza a las Tierras Salvajes del Norte y limpia la Gruta del Eco.',
    unlockNight: 2,
    locationLabel: 'Cueva · Tierras Salvajes',
    targetKind: 'cave_clear',
    targetId: 'cave_north',
    rewardGold: 46,
  },
  {
    id: 'm_main_boss_chest',
    title: 'Asalto al Bastión del Coloso',
    description: 'Adéntrate con escolta en los Dominios Oscuros del Sureste, vence al Coloso y abre su Cofre de Jefe.',
    unlockNight: 3,
    locationLabel: 'Dominios Oscuros · Sureste',
    targetKind: 'chest',
    targetId: 'chest_5',
    rewardGold: 72,
  },
  {
    id: 'm_island_smuggler',
    title: 'Expedición: Isla del Contrabandista',
    description: 'Zarpa desde el puerto sur hacia la inmensa isla corsaria y conquista todos sus cofres.',
    unlockNight: 4,
    locationLabel: 'Barco · Isla del Contrabandista',
    targetKind: 'island_clear',
    targetId: 'island_smuggler',
    rewardGold: 80,
  },
  {
    id: 'm_cave_deep',
    title: 'Purga de la Fosa Profunda',
    description: 'Lleva ejército combinado a la Fosa Profunda en el Este y derrota a su Titán.',
    unlockNight: 5,
    locationLabel: 'Cueva · Fosa Profunda',
    targetKind: 'cave_clear',
    targetId: 'cave_east',
    rewardGold: 90,
  },
  {
    id: 'm_dark_citadel',
    title: 'Conquista de la Ciudadela del Abismo',
    description: 'Cruza hasta el extremo Noroeste de los Dominios Oscuros con tu ejército completo y derrota al Señor de Guerra.',
    unlockNight: 6,
    locationLabel: 'Dominios Oscuros · Noroeste',
    targetKind: 'chest',
    targetId: 'chest_6',
    rewardGold: 110,
  },
  {
    id: 'm_cave_abyss',
    title: 'Cámara del Soberano Oscuro',
    description: 'Incursiona en la colosal caverna abisal del borde sur-oeste y elimina a sus guardianes.',
    unlockNight: 7,
    locationLabel: 'Cueva · Dominios Oscuros',
    targetKind: 'cave_clear',
    targetId: 'cave_abyss',
    rewardGold: 125,
  },
  {
    id: 'm_island_relic',
    title: 'Conquista de la Isla de la Reliquia',
    description: 'Navega hacia la gran isla ancestral, vence a su Emperador y domina sus campamentos.',
    unlockNight: 8,
    locationLabel: 'Barco · Isla de la Reliquia',
    targetKind: 'island_clear',
    targetId: 'island_relic',
    rewardGold: 140,
  },
];

// Oro que recibe el jugador en Normal por cada 1.000 de vida de los guardianes que protegen un cofre.
export const GUARDED_CHEST_GOLD_PER_1000_HP = 28;
export const ISLAND_GUARDIAN_MULT = 1.4;
// Las minas dan una parte de lo que traen los mapas: la economía sale de granjas, misiones y batallas.
export const MINERAL_GOLD_MULT = 0.35;
// La marcha de ataque va al doble de rápido mientras está cerca de la fortaleza (o bajando el volcán).
export const FAST_MARCH_SPEED_MULT = 2;

// Segundos que tarda el héroe en volver al castillo si cae explorando y si cae en plena batalla.
export const HERO_RESPAWN = { exploring: 5.5, battle: 12 };
// Mientras se recupera de un golpe, los demás enemigos le pegan con esta parte de su daño.
export const HERO_CROWD_DAMAGE = 0.6;

// Anillos de peligro medidos desde el castillo; cada mapa propio trae los suyos.
export function getDangerRings(biomeId: BiomeId): DangerRingRadii {
  return getWorldShape(biomeId)?.rings ?? DANGER_RING_RADII;
}

// Misiones de Esmeralda con el mapa propio: la primera cueva es la Fosa, cerca del castillo.
const ESMERALDA_MISSION_CHANGES: Record<string, Partial<MissionDefinition>> = {
  m_cave_deep: {
    title: 'Purga de la Fosa Profunda',
    description: 'Baja al cenote al oeste del castillo con un pequeño ejército y derrota al Guardián del Cenote.',
    locationLabel: 'Cueva · Fosa Profunda',
  },
  m_main_boss_chest: {
    description: 'Adéntrate con escolta hasta el norte, al pie de la meseta enemiga, vence al Coloso y abre su Cofre de Jefe.',
    locationLabel: 'Dominios Oscuros · Norte',
  },
  m_cave_abyss: {
    title: 'Cámara del Soberano Oscuro',
    description: 'Entra a la cripta bajo las raíces del Pantano del Oeste y vence al Soberano Oscuro.',
    locationLabel: 'Cueva · Pantano del Oeste',
  },
  m_cave_north: {
    title: 'Incursión a la Gruta del Eco',
    description: 'Sube a la meseta del noroeste con tu ejército completo y limpia la Gruta del Eco, bajo la fortaleza enemiga.',
    locationLabel: 'Cueva · Meseta del Colmillo',
  },
};

const ESMERALDA_MISSION_ORDER = [
  'm_outer_camp',
  'm_cave_deep',
  'm_main_boss_chest',
  'm_island_smuggler',
  'm_cave_abyss',
  'm_dark_citadel',
  'm_cave_north',
  'm_island_relic',
];

// Misiones del Fiordo con el mapa propio: mismo orden, con los lugares del fiordo.
const FIORDO_MISSION_CHANGES: Record<string, Partial<MissionDefinition>> = {
  m_outer_camp: {
    title: 'Patrulla del Puerto Viejo',
    description: 'Limpia el campamento del Puerto Viejo, al sureste del castillo, y abre su cofre.',
    locationLabel: 'Frontera · Puerto Viejo',
  },
  m_cave_north: {
    title: 'Incursión a la Cueva del Acantilado',
    description: 'Reúne un pequeño ejército, entra a la cueva marina al este del castillo y vence al Señor de la Marea.',
    locationLabel: 'Cueva · Acantilado del Este',
    rewardBuilding: 'ice',
  },
  m_main_boss_chest: {
    title: 'Asalto a la Legión del Glaciar',
    description: 'Sube con escolta a los Montes Nevados, al este de la Fortaleza de la Legión, vence al Coloso y abre su Cofre de Jefe.',
    locationLabel: 'Dominios Oscuros · Montes Nevados',
  },
  m_island_smuggler: {
    description: 'Zarpa en el rompehielos desde el puerto del fiordo hacia la isla corsaria y conquista todos sus cofres.',
  },
  m_cave_deep: {
    title: 'Purga de la Grieta Azul',
    description: 'Baja a la grieta junto al Glaciar del Este y derrota al Guardián de la Grieta.',
    locationLabel: 'Cueva · Glaciar del Este',
  },
  m_dark_citadel: {
    title: 'Conquista de la Ciudadela de Hierro',
    description: 'Lleva tu ejército completo al noroeste, entre el Glaciar del Oeste y la costa, y derrota al Señor de Guerra.',
    locationLabel: 'Dominios Oscuros · Noroeste',
  },
  m_cave_abyss: {
    title: 'Corazón de la Cueva del Glaciar',
    description: 'Entra bajo el Glaciar del Oeste y destruye el Corazón de Hielo.',
    locationLabel: 'Cueva · Glaciar del Oeste',
  },
  m_island_relic: {
    description: 'Navega en el rompehielos hacia la gran isla ancestral, vence a su Emperador y domina sus campamentos.',
  },
};

const CRATER_MISSION_CHANGES: Record<string, Partial<MissionDefinition>> = {
  m_outer_camp: {
    title: 'Patrulla de la Aldea Quemada',
    description: 'Limpia el campamento de la Aldea Quemada, al oeste del castillo, y abre su cofre.',
    locationLabel: 'Frontera · Aldea Quemada',
  },
  m_cave_north: {
    title: 'Incursión a la Grieta de Azufre',
    description: 'Reúne un pequeño ejército, entra a la grieta de la costa oeste y vence al Señor del Azufre.',
    locationLabel: 'Cueva · Costa Oeste',
  },
  m_main_boss_chest: {
    title: 'Asalto al Fortín del Culto',
    description: 'Cruza con escolta al noreste del volcán, vence al Coloso del Fortín y abre su Cofre de Jefe.',
    locationLabel: 'Dominios Oscuros · Noreste del Volcán',
  },
  m_island_smuggler: {
    description: 'Sube al saliente del volcán y planea hasta la isla corsaria del este; conquista todos sus cofres.',
    locationLabel: 'Planeador · Isla del Contrabandista',
  },
  m_cave_deep: {
    title: 'Purga del Tubo de Lava del Oeste',
    description: 'Baja al tubo de lava de la ladera oeste y derrota al Gólem de Basalto.',
    locationLabel: 'Cueva · Ladera Oeste',
  },
  m_dark_citadel: {
    title: 'Conquista del Altar de la Ceniza',
    description: 'Lleva tu ejército completo al noroeste del volcán y derrota al Señor de Guerra del Altar.',
    locationLabel: 'Dominios Oscuros · Noroeste del Volcán',
  },
  m_cave_abyss: {
    title: 'El Río de Fuego',
    description: 'Entra al tubo de lava del este, cruza el río de fuego y vence a la Serpiente de Fuego.',
    locationLabel: 'Cueva · Ladera Este',
  },
  m_island_relic: {
    description: 'Planea hasta la gran isla ancestral del oeste, vence a su Emperador y domina sus campamentos.',
    locationLabel: 'Planeador · Isla de la Reliquia',
  },
};

// Misión propia del Cráter: la tercera isla, al norte del volcán.
const CRATER_ISLAND_MISSION: MissionDefinition = {
  id: 'm_island_ash',
  title: 'Conquista de la Isla de la Ceniza Negra',
  description: 'Planea hasta la isla del norte, vence al Sumo Sacerdote del Culto y toma sus reliquias.',
  unlockNight: 9,
  locationLabel: 'Planeador · Isla de la Ceniza Negra',
  targetKind: 'island_clear',
  targetId: 'island_ash',
  rewardGold: 150,
};

// Una misión por día: la primera de la lista es la del Día 1, la segunda la del Día 2...
export function getMissions(biomeId: BiomeId): MissionDefinition[] {
  return listMissions(biomeId).map((m, i) => ({ ...m, unlockNight: i + 1 }));
}

// En qué reino y qué día una misión entrega el edificio.
export function findBuildingReward(type: BuildingType): { biomeId: BiomeId; night: number } | null {
  for (const biomeId of BIOME_ORDER) {
    const mission = getMissions(biomeId).find((m) => m.rewardBuilding === type);
    if (mission) return { biomeId, night: mission.unlockNight };
  }
  return null;
}

function listMissions(biomeId: BiomeId): MissionDefinition[] {
  if (biomeId === 'fjord') return MISSIONS.map((m) => ({ ...m, ...FIORDO_MISSION_CHANGES[m.id] }));
  if (biomeId === 'crater') return [...MISSIONS.map((m) => ({ ...m, ...CRATER_MISSION_CHANGES[m.id] })), CRATER_ISLAND_MISSION];
  return ESMERALDA_MISSION_ORDER.map((id) => {
    const m = MISSIONS.find((x) => x.id === id);
    if (!m) throw new Error(`Falta la misión ${id}`);
    return { ...m, ...ESMERALDA_MISSION_CHANGES[id] };
  });
}

// Una cueva que no es misión se abre en un día cuya misión es un campamento.
const EXTRA_CAVE_DAY = 6;

// Cada cueva e isla se abre el día de su misión, sin importar el que traiga el mapa; las cuevas de una isla, junto con ella.
function openPlacesOnMissionDay(biomeId: BiomeId, layout: BiomeMapLayout): BiomeMapLayout {
  const days = new Map(getMissions(biomeId).map((m) => [m.targetId, m.unlockNight]));
  const dayOf = (id: string) => days.get(id) ?? EXTRA_CAVE_DAY;
  return {
    ...layout,
    caves: layout.caves.map((c) => ({ ...c, unlockNight: dayOf(c.id) })),
    boatIslands: layout.boatIslands.map((isl) => ({
      ...isl,
      unlockNight: dayOf(isl.id),
      caves: isl.caves.map((c) => ({ ...c, unlockNight: dayOf(isl.id) })),
    })),
  };
}

export function getBiomeMapLayout(biomeId: BiomeId): BiomeMapLayout {
  const normal = DIFFICULTIES.normal;
  return applyGuardedLootRules(openPlacesOnMissionDay(biomeId, buildBiomeMapLayout(biomeId)), {
    enemyMaxHp: (type) => ENEMIES[type].maxHp,
    dangerRings: getDangerRings(biomeId),
    baseGoldPerGuardianHp: (GUARDED_CHEST_GOLD_PER_1000_HP / 1000) * (normal.enemyHpMult / normal.killGoldMult),
    islandGuardianMult: ISLAND_GUARDIAN_MULT,
    mineralGoldMult: MINERAL_GOLD_MULT,
  });
}
