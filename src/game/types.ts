// ============================================================================
// BASTIÓN DEL ALBA — Core Type Definitions
// ============================================================================

export type BiomeId = 'emerald' | 'fjord' | 'crater';

export type DifficultyId = 'normal' | 'hard';

export type WeaponId = 'sword' | 'bow' | 'staff';

export type BuildingType =
  | 'farm'
  | 'mine'
  | 'market'
  | 'infirmary'
  | 'archer'
  | 'ballista_tower'
  | 'brazier_tower'
  | 'war_banner'
  | 'spike_trap'
  | 'cannon'
  | 'ice'
  | 'wall'
  | 'barracks'
  | 'archery_camp'
  | 'stables'
  | 'kennel'
  | 'sanctuary'
  | 'siege_workshop';

export type BuildingCategory = 'economy' | 'defense' | 'army';

export type AllyUnitType =
  | 'shield_infantry'
  | 'pikeman'
  | 'shock_swordsman'
  | 'archer'
  | 'crossbowman'
  | 'scout_rider'
  | 'heavy_knight'
  | 'war_dog'
  | 'war_bear'
  | 'cleric'
  | 'battle_mage'
  | 'mobile_ballista';

export interface AllyUnitConfig {
  type: AllyUnitType;
  label: string;
  roleTag: string;
  buildingType: BuildingType;
  maxHp: number;
  damage: number;
  speed: number;
  attackRange: number;
  attackCooldown: number;
  damageSource: EnemyDamageSource;
  supplyCost: number;
  isRanged: boolean;
  isHealer?: boolean;
  healAmount?: number;
  splashRadius?: number;
  rangedResistance?: number;
}

export type ChestTier = 'normal' | 'hard' | 'epic' | 'boss';

export type FactionId = 'fang_clans' | 'iron_legion' | 'ash_cult';

export type EnemyCombatRole =
  | 'melee'
  | 'skirmisher'
  | 'ranged'
  | 'vanguard'
  | 'assassin'
  | 'support'
  | 'siege'
  | 'boss';

export type EnemyDamageSource = 'melee' | 'ranged' | 'magic' | 'siege';

export type EnemyType =
  | 'goblin'
  | 'orc'
  | 'skirmisher'
  | 'crossbowman'
  | 'shieldbearer'
  | 'berserker'
  | 'lancer'
  | 'shaman'
  | 'pyromancer'
  | 'brute'
  | 'mage'
  | 'wraith'
  | 'boss_golem'
  | 'boss_titan'
  | 'boss_obsidian';

export interface FactionConfig {
  id: FactionId;
  name: string;
  tagline: string;
  accentColor: string;
  bossName: string;
  signatureUnits: EnemyType[];
}

export interface FactionAdaptationInfo {
  id: 'anti_archer' | 'anti_cannon' | 'anti_wall' | 'anti_army';
  counterReason: string;
  counterLabel: string;
  bonusUnits: EnemyType[];
}

export type UpgradeId =
  | 'vitality'
  | 'boots'
  | 'siege';

export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type DayNightPhase = 'day' | 'night' | 'dawn';

export type WorldZoneLocation =
  | { kind: 'main' }
  | { kind: 'cave'; caveId: string }
  | { kind: 'island'; islandId: string };

export type DangerZoneTier = 0 | 1 | 2 | 3;

export interface DangerZoneInfo {
  tier: DangerZoneTier;
  name: string;
  riskLabel: string;
  recommendedSquad: number;
  accentColor: string;
}

export type SquadOrder = 'follow' | 'charge' | 'hold' | 'retreat' | 'wall';
export type SquadFormation = 'block' | 'line' | 'wedge';

export interface Vec2 {
  x: number;
  z: number;
}

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  description: string;
  startingGoldMult: number;
  buildingCostMult: number;
  foundationCost: number;
  enemyHpMult: number;
  enemyDamageMult: number;
  enemySpeedMult: number;
  killGoldMult: number;
  dawnRepairRatio: number;
}

export interface BiomeConfig {
  id: BiomeId;
  name: string;
  subtitle: string;
  factionId: FactionId;
  nights: number;
  bossType: EnemyType;
  bossName: string;
  description: string;
  palette: {
    skyDay: number;
    skyNight: number;
    fogDay: number;
    fogNight: number;
    sunDay: number;
    moonNight: number;
    hemiSkyDay: number;
    hemiGroundDay: number;
    hemiSkyNight: number;
    hemiGroundNight: number;
    groundPrimary: number;
    groundSecondary: number;
    groundCliff: number;
    waterColor: number;
    waterEmissive: number;
    foliagePrimary: number;
    foliageSecondary: number;
    rockColor: number;
    accentGlow: number;
    minimapLand: string;
    minimapWater: string;
    minimapRoad: string;
  };
  liquidType: 'water' | 'ice' | 'lava';
  islandRadius: number;
  playableRadius: number;
}

export interface BuildingLevelStats {
  cost: number;
  maxHp: number;
  income?: number;
  supplyProvided?: number;
  healAuraPerSec?: number;
  damageAuraBonus?: number;
  killBonusGold?: number;
  damage?: number;
  range?: number;
  fireRate?: number;
  splashRadius?: number;
  slowFactor?: number;
  slowDuration?: number;
  unitRoster?: Array<{ unitType: AllyUnitType; count: number }>;
  unitType?: AllyUnitType;
  soldierCount?: number;
  soldierHp?: number;
  soldierDamage?: number;
  unitSpeed?: number;
  unitRange?: number;
}

export interface BuildingConfig {
  type: BuildingType;
  name: string;
  category: BuildingCategory;
  shortRole: string;
  description: string;
  // Está cerrado hasta que una misión lo entrega.
  missionReward?: boolean;
  levels: [BuildingLevelStats, BuildingLevelStats, BuildingLevelStats];
}

export interface CastleLevelStats {
  cost: number;
  maxHp: number;
  passiveIncome: number;
  supplyProvided: number;
  turretDamage: number;
  turretRange: number;
  turretFireRate: number;
}

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  keyHint: string;
  role: string;
  description: string;
  unlockCost: number;
  upgradeBaseCost: number;
  maxLevel: number;
  baseDamage: number;
  damagePerLevel: number;
  attackCooldown: number;
  range: number;
  specialName: string;
  specialDesc: string;
  specialCooldown: number;
  specialDamageMult: number;
  specialRadius: number;
}

export interface UpgradeConfig {
  id: UpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  costs: number[];
  effectLabel: (level: number) => string;
}

export interface EnemyArchetypeConfig {
  type: EnemyType;
  name: string;
  role: EnemyCombatRole;
  maxHp: number;
  speed: number;
  damage: number;
  attackRange: number;
  attackCooldown: number;
  goldReward: number;
  radius: number;
  isFlying: boolean;
  isBoss: boolean;
  targetPriority: 'economy' | 'balanced' | 'walls' | 'ranged' | 'castle';
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  scale: number;
  rangedResistance?: number;
  projectileKind?: 'javelin' | 'arrow' | 'darkBolt' | 'fireBomb';
  splashRadius?: number;
  healAmount?: number;
  healRadius?: number;
  preferredRange?: number;
}

export interface WaveGroup {
  type: EnemyType;
  count: number;
  portalIndex: number;
  delayBetween: number;
}

export interface WaveDefinition {
  night: number;
  factionId: FactionId;
  groups: WaveGroup[];
  isBossNight: boolean;
  adaptation: FactionAdaptationInfo | null;
}

export type CommanderId = 'aldric' | 'lyra' | 'torvald' | 'valerius' | 'kaelen';

export type RelicRarity = 'common' | 'rare' | 'legendary';

export type RelicId =
  | 'royal_supply_ring'
  | 'vaelor_whetstone'
  | 'tempered_brooch'
  | 'merchant_satchel'
  | 'arcane_hourglass'
  | 'flank_pennant'
  | 'vitality_amulet'
  | 'gunpowder_grimoire'
  | 'beast_king_fang'
  | 'tribune_shield'
  | 'ash_ember'
  | 'dawn_crown';

export type LordUpgradeBranch = 'command' | 'fortress' | 'hero';

export type LordUpgradeId =
  | 'banner_of_valor'
  | 'granary_charter'
  | 'steel_garrison'
  | 'swift_march'
  | 'master_mason'
  | 'siege_engineers'
  | 'royal_treasury'
  | 'watchtower_optics'
  | 'champion_vigor'
  | 'keen_edge'
  | 'arcane_reflexes'
  | 'warlord_wrath';

export type WeatherId = 'clear' | 'rain' | 'fog' | 'blood_moon' | 'golden_dawn';

export type TerrainRegionId =
  | 'village'
  | 'mountains'
  | 'swamp'
  | 'forest'
  | 'battlefield'
  | 'glacier'
  | 'ash'
  | 'ruins'
  | 'cave'
  | 'remote_island';

export interface TerrainRegionInfo {
  id: TerrainRegionId;
  name: string;
  accentColor: string;
  moveSpeedMult: number;
  description: string;
}

export type MusicMood = 'title' | 'day' | 'night' | 'boss' | 'cave';

export interface CommanderConfig {
  id: CommanderId;
  name: string;
  title: string;
  roleTag: string;
  passiveLabel: string;
  passiveDesc: string;
  skillName: string;
  skillDesc: string;
  skillCooldown: number;
  accentColor: string;
  capeColor: number;
  crestColor: number;
}

export interface RelicConfig {
  id: RelicId;
  name: string;
  rarity: RelicRarity;
  shortEffect: string;
  description: string;
  accentColor: string;
}

export interface LordUpgradeConfig {
  id: LordUpgradeId;
  name: string;
  branch: LordUpgradeBranch;
  maxStacks: number;
  shortEffect: string;
  description: string;
}

export interface WeatherConfig {
  id: WeatherId;
  name: string;
  effectSummary: string;
  accentColor: string;
}

export interface DawnEventOption {
  id: string;
  label: string;
  effectSummary: string;
  goldCost?: number;
  goldDelta?: number;
  xpDelta?: number;
  suppliesDelta?: number;
  heroMaxHpDelta?: number;
  healAllBuildings?: boolean;
  allyDamageBonus?: number;
  allyHpBonus?: number;
  towerDamageBonus?: number;
  grantRelic?: boolean;
  setWeather?: WeatherId;
  weakenNextWavePct?: number;
}

export interface DawnEventConfig {
  id: string;
  title: string;
  flavor: string;
  tag: string;
  options: DawnEventOption[];
}

export interface Phase4RuntimeModifiers {
  heroDamageMult: number;
  heroMaxHpBonus: number;
  heroRegenBonus: number;
  heroCritBonus: number;
  heroLifesteal: number;
  cooldownMult: number;
  allyDamageMult: number;
  allyHpMult: number;
  allySpeedMult: number;
  allyRangedBlockBonus: number;
  towerDamageMult: number;
  towerRangeMult: number;
  buildingCostMult: number;
  goldRewardMult: number;
  extraSupplies: number;
  castleHpBonus: number;
  enemySpeedMult: number;
  enemyDamageMult: number;
  flankBonusExtra: number;
  magicDamageMult: number;
  rangedDamageMult: number;
  beastCavalryDamageMult: number;
  splashBurnDamage: number;
}

export type ControlScheme = 'wasd' | 'classic';

export interface ViewInfo {
  // Vista que eligió el jugador.
  close: boolean;
  // La vista cercana está en pantalla ahora; al construir o abrir el mapa se pasa sola a la de arriba.
  active: boolean;
  firstPerson: boolean;
  // Falta un clic en el juego para volver a mirar con el ratón.
  mouseReleased: boolean;
}

export interface ControlKeyLabels {
  scheme: ControlScheme;
  schemeName: string;
  move: string;
  moveShort: string;
  attack: string;
  special: string;
  dash: string;
  commander: string;
  interact: string;
  foundation: string;
  confirmFoundation: string;
  army: string;
  missions: string;
  smithy: string;
  codex: string;
  night: string;
  mute: string;
  camera: string;
  view: string;
  dismiss: string;
  wallButton: string;
  speed: string;
  assault: string;
  orders: Record<SquadOrder, string>;
  summaryLine: string;
}

// Lo que el héroe lleva comprado en la Herrería durante esta campaña.
export interface ForgeState {
  weaponsUnlocked: Record<WeaponId, boolean>;
  weaponLevels: Record<WeaponId, number>;
  upgrades: Record<UpgradeId, number>;
}

export interface SaveData {
  version: number;
  weaponsUnlocked: Record<WeaponId, boolean>;
  // Edificios que ya entregó una misión; quedan abiertos para siempre.
  buildingsUnlocked: BuildingType[];
  biomesUnlocked: Record<BiomeId, boolean>;
  biomesCompleted: Record<BiomeId, boolean>;
  infiniteUnlocked: boolean;
  bestInfiniteNight: number;
  totalEnemiesDefeated: number;
  settings: {
    muted: boolean;
    autoAttack: boolean;
    difficulty: DifficultyId;
    commanderId: CommanderId;
    controlScheme: ControlScheme;
    // Cámara cerca del héroe en vez de la vista de arriba.
    closeView: boolean;
  };
}

export interface ObstacleCircle {
  x: number;
  z: number;
  radius: number;
  kind: 'tree' | 'rock' | 'cave' | 'dock' | 'portal' | 'chest';
}

export interface ChestLayoutDef {
  id: string;
  localPos: Vec2;
  gold: number;
  tier: ChestTier;
  label?: string;
}

export interface GuardianSpawnDef {
  type: EnemyType;
  localPos: Vec2;
  scaleMult: number;
  leashRadius?: number;
  customName?: string;
}

export interface OuterZoneLayout {
  id: string;
  name: string;
  tier: 'low' | 'mid' | 'high' | 'boss';
  center: Vec2;
  chestPos: Vec2;
  chestGold: number;
  chestTier: ChestTier;
  resourceNodes: Array<{ pos: Vec2; kind: 'gold' | 'crystal'; hits: number; goldPerHit: number }>;
  guardians: Array<{ type: EnemyType; pos: Vec2; scaleMult: number; customName?: string }>;
}

export interface CaveEntranceLayout {
  id: string;
  name: string;
  parentLocation: 'main' | string; // 'main' or remote boat islandId
  unlockNight: number;
  entrancePos: Vec2; // World pos on main, or local offset on remote island
  difficultyLabel: string;
  roomRadius: number;
  chests: ChestLayoutDef[];
  resourceNodes: Array<{ localPos: Vec2; kind: 'gold' | 'crystal'; hits: number; goldPerHit: number }>;
  monsters: GuardianSpawnDef[];
  // Cueva de varias salas unidas por pasillos; sin esto es la sala redonda clásica de radio roomRadius.
  system?: CaveSystemLayout;
}

// Sala de forma irregular: elipse girada con el borde deformado (nunca redonda ni cuadrada).
export interface CaveChamber {
  name: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
  rot: number;
  seed: number;
  kind?: 'side' | 'boss';
}

export interface CaveTunnel {
  pts: Vec2[];
  width: number;
}

export interface CaveSystemLayout {
  theme: 'cenote' | 'crypt' | 'limestone' | 'seacave' | 'crevasse' | 'glacier' | 'mine' | 'sulfur' | 'lavatube' | 'magma';
  chambers: CaveChamber[];
  tunnels: CaveTunnel[];
  // Donde aparece el héroe al entrar; ahí mismo está la salida de regreso.
  spawn: Vec2;
  entranceExit: Vec2;
  // Salida al fondo, en la sala del jefe.
  exit: Vec2;
  pillars: Array<{ x: number; z: number; r: number }>;
  pools: Array<{ x: number; z: number; rx: number; rz: number; rot: number }>;
  river?: CaveTunnel;
}

export interface BoatIslandLayout {
  id: string;
  name: string;
  unlockNight: number;
  difficultyLabel: string;
  description: string;
  center: Vec2; // World coordinates out in the sea
  radius: number;
  dockPos: Vec2; // Local offset from center
  // Puntos por el mar entre el muelle principal y esta isla, para no cruzar tierra.
  seaRoute?: Vec2[];
  chests: ChestLayoutDef[];
  resourceNodes: Array<{ localPos: Vec2; kind: 'gold' | 'crystal'; hits: number; goldPerHit: number }>;
  guardians: GuardianSpawnDef[];
  caves: CaveEntranceLayout[];
}

export interface PortalLayout {
  id: string;
  index: number;
  pos: Vec2;
  waypoints: Vec2[];
  // Punto de la ruta donde el ejército se reúne y se forma antes de avanzar.
  musterIndex?: number;
}

export interface FortressLayout {
  name: string;
  pos: Vec2;
  // Medidas del recinto amurallado (ancho en x, fondo en z).
  width: number;
  depth: number;
}

export interface BiomeMapLayout {
  dockPos: Vec2;
  // Hacia dónde mira el muelle (0 = sur). Sin valor, mira lejos del centro de la isla.
  dockYaw?: number;
  outerZones: OuterZoneLayout[];
  caves: CaveEntranceLayout[];
  boatIslands: BoatIslandLayout[];
  // Rutas de ataque de la noche. Sin fortaleza son portales; con fortaleza son sus puertas.
  portals: PortalLayout[];
  fortress?: FortressLayout;
  // Sin barco: se planea a las islas desde un saliente y se vuelve por un portal que deja junto al castillo.
  glide?: { launch: Vec2; returnPoint: Vec2 };
}

export interface MissionDefinition {
  id: string;
  title: string;
  description: string;
  unlockNight: number;
  locationLabel: string;
  targetKind: 'chest' | 'camp_clear' | 'cave_clear' | 'island_clear';
  targetId: string;
  rewardGold: number;
  rewardBuilding?: BuildingType;
}

export interface MissionProgressItem {
  id: string;
  title: string;
  description: string;
  unlockNight: number;
  unlocked: boolean;
  locationLabel: string;
  rewardGold: number;
  rewardBuilding?: BuildingType;
  completed: boolean;
  steps: MissionStep[];
}

export interface MissionStep {
  text: string;
  done: boolean;
}

export interface ArmySquadSummary {
  type: AllyUnitType;
  label: string;
  roleTag: string;
  starLevel: number;
  available: number;
  selected: number;
}

export interface DayCheckpointFoundation {
  x: number;
  z: number;
  buildingType: BuildingType | null;
  level: number;
  hp: number;
}

export interface DayCheckpoint {
  night: number;
  gold: number;
  castleLevel: number;
  castleHp: number;
  foundations: DayCheckpointFoundation[];
  squadByType: Record<AllyUnitType, number>;
  openedChestIds: string[];
  completedMissionIds: string[];
  chestRespawnCycle: number;
  squadOrder?: SquadOrder;
  squadFormation?: SquadFormation;
  commanderId?: CommanderId;
  relics?: RelicId[];
  lordLevel?: number;
  lordXp?: number;
  lordUpgrades?: Partial<Record<LordUpgradeId, number>>;
  pendingLordChoices?: LordUpgradeId[];
  queuedLordLevelUps?: number;
  weatherId?: WeatherId;
  // La batalla de ese día es de noche (true) o de día.
  battleAtNight?: boolean;
  eventSuppliesBonus?: number;
  eventHeroMaxHpBonus?: number;
  eventAllyDamageBonus?: number;
  eventAllyHpBonus?: number;
  eventTowerDamageBonus?: number;
  nextWaveHpReduction?: number;
  forge?: ForgeState;
  lakeAmbushTriggeredCycle?: number;
  equippedWeapon?: WeaponId;
  wall?: SavedWallState;
  // Guardianes muertos (por orden de aparición) y golpes que le quedan a cada mina.
  deadGuardians?: number[];
  nodeHits?: number[];
  // Decisión del amanecer que falta por tomar y las que ya salieron.
  pendingDawnEventId?: string;
  seenDawnEventIds?: string[];
}

export interface SavedWallState {
  gate: Vec2;
  path: Vec2[];
  level: number;
  ownedSegments: number;
  gateOwned: boolean;
  // Vida de cada tramo como fracción de su máximo (0 a 1), para que cambiar el balance no dañe partidas guardadas.
  segmentHealth: number[];
  turrets?: SavedWallTurret[];
}

export interface SavedWallTurret {
  segmentIndex: number | null;
  weapon: BuildingType | null;
  level: number;
}

export interface SavedActiveRun extends DayCheckpoint {
  biomeId: BiomeId;
  difficulty: DifficultyId;
  isInfinite: boolean;
  savedAt: number;
  runElapsed: number;
  runEnemiesDefeated: number;
  runChestsOpened: number;
  runGoldEarned: number;
  // Cómo empezó el día, para poder repetirlo después de cerrar el juego.
  dawn?: SavedActiveRun;
}

export interface SavedRunSummary {
  biomeId: BiomeId;
  biomeName: string;
  difficulty: DifficultyId;
  isInfinite: boolean;
  night: number;
  gold: number;
}

export type SaveSlotId = 1 | 2 | 3;

export interface SaveSlotInfo {
  slot: SaveSlotId;
  active: boolean;
  empty: boolean;
  run: SavedRunSummary | null;
  savedAt: number | null;
  kingdoms: number;
}

export interface SelectedFoundationInfo {
  id: string;
  isCastle: boolean;
  buildingType: BuildingType | null;
  level: number;
  hp: number;
  maxHp: number;
  screenX: number;
  screenY: number;
  // Tropas vivas contra la plantilla del nivel; null si no es un edificio de ejército.
  troops: { alive: number; roster: number } | null;
}

export interface IncomingWaveSummaryItem {
  type: EnemyType;
  name: string;
  count: number;
}

export interface RunStats {
  victory: boolean;
  biomeId: BiomeId;
  biomeName: string;
  difficulty: DifficultyId;
  isInfinite: boolean;
  nightsSurvived: number;
  totalNights: number;
  enemiesDefeated: number;
  chestsOpened: number;
  missionsCompleted: number;
  totalGoldEarned: number;
  elapsedSeconds: number;
  castleHpPercent: number;
  retryDayNumber: number;
}

export interface FloatingNumberItem {
  id: number;
  text: string;
  kind: 'damage' | 'crit' | 'gold' | 'heal' | 'info';
  x: number;
  y: number;
}

export interface MinimapEntity {
  x: number;
  z: number;
  // Nombre del lugar; solo se dibuja en el mapa completo.
  label?: string;
  kind:
    | 'hero'
    | 'castle'
    | 'economy'
    | 'defense'
    | 'foundation'
    | 'chest'
    | 'boss_chest'
    | 'enemy'
    | 'boss'
    | 'portal'
    | 'soldier'
    | 'resource'
    | 'cave'
    | 'dock';
}

export interface MinimapSnapshot {
  islandRadius: number;
  biomeId: BiomeId;
  heroYaw: number;
  locationKind: 'main' | 'cave' | 'island';
  locationLabel: string;
  centerX: number;
  centerZ: number;
  entities: MinimapEntity[];
  dangerRings?: number[];
  holdFlag?: Vec2 | null;
  // Destino de la misión de hoy; si queda fuera de la vista se dibuja en el borde.
  missionTarget?: Vec2 | null;
  // Solo en un mapa con forma propia: costa real y fortaleza enemiga (coordenadas del mundo).
  coast?: Vec2[];
  fortress?: { name: string; x: number; z: number; width: number; depth: number; archerRange: number };
  // Fiordos (agua que entra en la isla) y puentes que los cruzan.
  waterways?: Array<{ pts: Vec2[]; width: number }>;
  bridges?: Array<{ a: Vec2; b: Vec2; width: number }>;
  // Ríos y lago de lava del volcán.
  lavaways?: Array<{ pts: Vec2[]; width: number }>;
  lavaLake?: { x: number; z: number; radius: number };
  // Solo en una cueva de varias salas: contorno de cada sala y pasillos.
  caveMap?: { chambers: Vec2[][]; tunnels: CaveTunnel[] };
}

export interface BoatTravelOption {
  id: string;
  name: string;
  unlockNight: number;
  unlocked: boolean;
  difficultyLabel: string;
  description: string;
  isHome?: boolean;
}

export interface AssaultInfo {
  open: boolean;
  openDay: number;
  menuOpen: boolean;
  fortressName: string;
  lordName: string;
  enemies: IncomingWaveSummaryItem[];
  hasWall: boolean;
}

export interface FinalBattleInfo {
  stage: 'field' | 'siege' | 'breach' | 'won';
  objective: string;
  // Barra de lo que hay que derribar ahora: la puerta o el castillo.
  targetName: string;
  targetHp: number;
  targetMaxHp: number;
}

export interface HudSnapshot {
  screen: GameScreenState;
  biomeId: BiomeId;
  biomeName: string;
  factionId: FactionId;
  factionName: string;
  factionTagline: string;
  factionAccent: string;
  difficulty: DifficultyId;
  isInfinite: boolean;
  phase: DayNightPhase;
  night: number;
  totalNights: number;
  heroHp: number;
  heroMaxHp: number;
  heroRespawnTimer: number;
  castleHp: number;
  castleMaxHp: number;
  castleLevel: number;
  gold: number;
  forge: ForgeState;
  savedRunSummary: SavedRunSummary | null;
  saveFailed: boolean;
  foundationCost: number;
  placingFoundation: boolean;
  placementValid: boolean;
  placementReason: string | null;
  locationKind: 'main' | 'cave' | 'island';
  locationLabel: string;
  isSailing: boolean;
  boatMenuOpen: boolean;
  boatOptions: BoatTravelOption[];
  // Barco o planeador (el Cráter planea a las islas y vuelve por un portal).
  travelMode?: 'boat' | 'glide';
  squadCount: number;
  totalSoldiersAvailable: number;
  suppliesUsed: number;
  suppliesMax: number;
  warBannerBuffPct: number;
  armySquad: ArmySquadSummary[];
  squadOrder: SquadOrder;
  squadFormation: SquadFormation;
  hasHoldAnchor: boolean;
  dangerZone: DangerZoneInfo;
  soloDangerWarning: boolean;
  missions: MissionProgressItem[];
  // null en modo infinito y desde que se abre la fortaleza.
  // Misión obligatoria del día; mientras no se cumpla, no se puede iniciar la batalla.
  missionOfDay: MissionProgressItem | null;
  battleMenuOpen: boolean;
  view: ViewInfo;
  canRepeatDay: boolean;
  enemiesRemaining: number;
  incomingSummary: IncomingWaveSummaryItem[];
  battleAtNight: boolean;
  // Ataque a la fortaleza: null cuando no aplica (modo infinito).
  assault: AssaultInfo | null;
  finalBattle: FinalBattleInfo | null;
  adaptationNotice: string | null;
  equippedWeapon: WeaponId;
  specialCooldown: number;
  specialMaxCooldown: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  gameSpeed: 1 | 2;
  autoAttack: boolean;
  muted: boolean;
  bossActive: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: 1 | 2 | 3;
  nearbyInteractHint: string | null;
  selectedFoundation: SelectedFoundationInfo | null;
  bannerMessage: string | null;
  runStats: RunStats | null;
  chestRespawnInDays: number;
  // Phase 4: Commander, Relics (6 slots), Lord Level-Up & Dawn Events/Weather
  commanderId: CommanderId;
  commanderName: string;
  commanderSkillName: string;
  commanderSkillCooldown: number;
  commanderSkillMaxCooldown: number;
  commanderBuffTimer: number;
  relics: RelicId[];
  lordLevel: number;
  lordXp: number;
  lordXpToNext: number;
  pendingLordChoices: LordUpgradeId[];
  pendingLordUpgrades: number;
  lordUpgrades: Partial<Record<LordUpgradeId, number>>;
  weatherId: WeatherId;
  weatherName: string;
  weatherSummary: string;
  activeDawnEvent: DawnEventConfig | null;
  buildingCostMult: number;
  // Phase 5: Music toggle & live Terrain Region readout
  musicMuted: boolean;
  terrainRegion: TerrainRegionInfo;
  controlScheme: ControlScheme;
  wallDraft: WallDraftInfo | null;
  wall: WallInfo;
}

export interface WallDraftInfo {
  stage: 'gate' | 'path';
  segments: number;
  cap: number;
  cost: number;
  ownedSegments: number;
  closed: boolean;
  valid: boolean;
  canAfford: boolean;
  reason: string | null;
  rebuilding: boolean;
}

export interface WallInfo {
  exists: boolean;
  level: number;
  segments: number;
  ownedSegments: number;
  segmentMaxHp: number;
  nextLevelSegmentHp: number | null;
  repairCost: number;
  upgradeCost: number | null;
  nextLevelCastleRequired: number | null;
  damagedSegments: number;
  destroyedSegments: number;
  menuOpen: boolean;
  turretCap: number;
  turretCost: number;
  turretPlacing: boolean;
  turretsInInventory: number;
  turrets: WallTurretInfo[];
  weaponOptions: TurretWeaponOption[];
}

export interface WallTurretInfo {
  id: number;
  placed: boolean;
  weapon: BuildingType | null;
  weaponName: string | null;
  level: number;
  upgradeCost: number | null;
  active: boolean;
}

export interface TurretWeaponOption {
  type: BuildingType;
  name: string;
  cost: number;
}
