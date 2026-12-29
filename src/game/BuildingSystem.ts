// ============================================================================
// BASTIÓN DEL ALBA — BuildingSystem
// Free-Placement Foundations, Permanent Loss on Building Destruction,
// 100% Castle Auto-Recovery at Dawn, Combined-Arms Army (Infantry, Archers,
// Cavalry, War Dogs -> War Bears) & Day Checkpoint Export/Restore
// ============================================================================

import * as THREE from 'three';
import { gapToBox } from './FinalBattle';
import { pointAlongPath, progressAlongPath, slotPosition } from './ArmyFormation';
import { allyCover, makeFadeable, type AllyFade } from './AllyFade';
import { SquadGuide, squadSlots } from './SquadFormation';
import type { AudioManager } from './AudioManager';
import type { CombatAndFX } from './CombatAndFX';
import { ALLY_UNITS, ALLY_UNIT_LABELS, ALLY_UNIT_ORDER, BUILDINGS, CASTLE_LEVELS } from './config';
import type { ActiveEnemy } from './EnemyManager';
import {
  createAllyUnitModel,
  createBuildingModel,
  createCastleModel,
  createFoundationPadModel,
} from './ProceduralModels';
import {
  computeAllyIncomingDamage,
  computeSuppliesCapacity,
  computeSuppliesUsed,
  computeSurvivingBuildingDawnHp,
  computeTacticalDamageModifier,
  getAllyUnitStatsForLevel,
  getBuildingActionCost,
  getCastleUpgradeCost,
  getSiegeDamageMultiplier,
  getSiegeRangeMultiplier,
  groundHeightAt,
} from './rules';
import type {
  AllyUnitType,
  ArmySquadSummary,
  BiomeId,
  BuildingType,
  DayCheckpointFoundation,
  DayNightPhase,
  DifficultyId,
  EnemyDamageSource,
  EnemyType,
  ForgeState,
  Phase4RuntimeModifiers,
  SquadFormation,
  SquadOrder,
  Vec2,
} from './types';
import { isTowerWeapon, type TowerWeapon } from './towers';
import {
  canMountWall,
  gateRallyPoints,
  hpAfterWallFall,
  nextStepAcrossWall,
  planWallPosts,
  threatPoint,
  wallRangedCap,
  type WallPost,
} from './WallGarrison';
import { WALL_TURRET_RANGE_BONUS, isPointInsideWall } from './WallPlan';
import { WallSystem, wallHeight } from './WallSystem';

function createDefaultPhase4Mods(): Phase4RuntimeModifiers {
  return {
    heroDamageMult: 1,
    heroMaxHpBonus: 0,
    heroRegenBonus: 0,
    heroCritBonus: 0,
    heroLifesteal: 0,
    cooldownMult: 1,
    allyDamageMult: 1,
    allyHpMult: 1,
    allySpeedMult: 1,
    allyRangedBlockBonus: 0,
    towerDamageMult: 1,
    towerRangeMult: 1,
    buildingCostMult: 1,
    goldRewardMult: 1,
    extraSupplies: 0,
    castleHpBonus: 0,
    enemySpeedMult: 1,
    enemyDamageMult: 1,
    flankBonusExtra: 0,
    magicDamageMult: 1,
    rangedDamageMult: 1,
    beastCavalryDamageMult: 1,
    splashBurnDamage: 0,
  };
}

const WALL_REPLAN_SECONDS = 2;

function samePost(a: WallPost, b: WallPost): boolean {
  return a.segmentIndex === b.segmentIndex && Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 0.01;
}

export interface AlliedSoldier {
  id: string;
  unitType: AllyUnitType;
  level: number;
  homeFoundationId: string;
  homePos: THREE.Vector3;
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackRange: number;
  attackCooldownMax: number;
  damageSource: EnemyDamageSource;
  isRanged: boolean;
  isHealer: boolean;
  healAmount: number;
  splashRadius: number;
  supplyCost: number;
  attackCooldown: number;
  alive: boolean;
  mesh: THREE.Group;
  patrolAngle: number;
  locationKey: string;
  isExpedition: boolean;
  // Orden "Defender muralla": puesto en el adarve (arqueros y ballesteros) o lugar tras la puerta.
  onWall: boolean;
  wallPost: WallPost | null;
  wallRally: Vec2 | null;
  fade: AllyFade;
}

export interface FoundationSlot {
  id: string;
  pos: THREE.Vector3;
  suggestedRole: 'economy' | 'defense';
  padGroup: THREE.Group;
  padRing: THREE.Mesh;
  hitProxy: THREE.Mesh;
  buildingType: BuildingType | null;
  level: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  model: THREE.Group | null;
  animPart?: THREE.Object3D;
  fireCooldown: number;
  popTimer: number;
  soldiers: AlliedSoldier[];
}

const _tmpVec = new THREE.Vector3();

// Lo mínimo que necesita una torre para disparar: posición, tipo, nivel, enfriamiento y la pieza que apunta.
export interface TowerShooter {
  pos: THREE.Vector3;
  buildingType: TowerWeapon;
  level: number;
  fireCooldown: number;
  animPart?: THREE.Object3D;
}

type EnemyHitCallback = (
  enemy: ActiveEnemy,
  dmg: number,
  isCrit: boolean,
  slowFactor?: number,
  slowDuration?: number,
  source?: EnemyDamageSource,
) => void;

function isArmyBuilding(type: BuildingType | null): boolean {
  return (
    type === 'barracks' ||
    type === 'archery_camp' ||
    type === 'stables' ||
    type === 'kennel' ||
    type === 'sanctuary' ||
    type === 'siege_workshop'
  );
}

function createEmptySquadMap(): Record<AllyUnitType, number> {
  return {
    shield_infantry: 0,
    pikeman: 0,
    shock_swordsman: 0,
    archer: 0,
    crossbowman: 0,
    scout_rider: 0,
    heavy_knight: 0,
    war_dog: 0,
    war_bear: 0,
    cleric: 0,
    battle_mage: 0,
    mobile_ballista: 0,
  };
}

const CASTLE_ALARM_RADIUS = 30;
const CASTLE_WALK_RADIUS = 8;

// Rodea el castillo cuando la línea recta hasta el enemigo lo atraviesa.
export function aroundCastle(from: Vec2, to: Vec2): Vec2 {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = dx * dx + dz * dz;
  const t = len > 0 ? -(from.x * dx + from.z * dz) / len : 0;
  if (t <= 0 || t >= 1) return to;
  const side = from.x * dz - from.z * dx;
  if (Math.abs(side) / Math.sqrt(len) >= CASTLE_WALK_RADIUS - 0.5) return to;
  const turn = side >= 0 ? 1 : -1;
  // Un paso sobre el círculo que rodea el castillo, por el lado más corto.
  const angle = Math.atan2(from.z, from.x) + turn * 0.7;
  return { x: Math.cos(angle) * CASTLE_WALK_RADIUS, z: Math.sin(angle) * CASTLE_WALK_RADIUS };
}

export class BuildingSystem {
  public root = new THREE.Group();
  public soldiersRoot = new THREE.Group();
  public wall: WallSystem;
  public clickProxies: THREE.Object3D[] = [];
  public torches: THREE.Mesh[] = [];

  // Central Castle state
  public castlePos = new THREE.Vector3(0, 1.6, 0);
  public castleLevel = 1;
  public castleHp = CASTLE_LEVELS[0].maxHp;
  public castleMaxHp = CASTLE_LEVELS[0].maxHp;
  public castleModel: THREE.Group;
  private castleHitProxy: THREE.Mesh;
  private castlePopTimer = 0;
  private castleTurretCooldown = 0;

  // Player-placed Foundations (starts empty!)
  public foundations: FoundationSlot[] = [];

  // Expedition Squad selection per unit type & real-time Tactical Order
  public squadDesiredByType: Record<AllyUnitType, number> = createEmptySquadMap();
  public squadOrder: SquadOrder = 'follow';
  public squadFormation: SquadFormation = 'block';
  private squadGuide = new SquadGuide();
  // Batalla final: las tropas que no van defienden la muralla, y las que están lejos caminan por esta ruta (castillo → fortaleza).
  public garrisonOnWall = false;
  public marchRoute: Vec2[] | null = null;
  // Paso obligado para entrar o salir de la fortaleza enemiga por la brecha.
  public fortressPass: ((from: Vec2, to: Vec2) => Vec2) | null = null;
  // Si la muralla enemiga cubre a alguien, y si ya hay una puerta caída.
  public fortressCover: { covered: (e: ActiveEnemy, x: number, z: number) => boolean; breached: () => boolean } | null = null;
  // En las cuevas no caben las filas: ahí siguen alrededor del héroe.
  public ranksAllowed = true;
  // En la vista cercana la escolta marcha detrás de la cámara, a esta distancia del héroe. Null en la de arriba.
  public closeViewGap: number | null = null;
  // Un puente cerca: las filas se estrechan para caber.
  public narrowPass: ((p: Vec2) => boolean) | null = null;
  // Posiciones de los portales de la isla principal: indican por dónde vendrá el peligro antes de que aparezca.
  public wallThreatPortals: Vec2[] = [];
  private wallPlanTimer = 0;
  private wallPlanKey = '';
  public holdAnchor: THREE.Vector3 | null = null;
  public holdLocationKey = 'main';
  private holdBannerGroup: THREE.Group;
  private holdBannerCloth: THREE.Mesh;
  private holdBannerRing: THREE.Mesh;

  private biomeId: BiomeId;
  private foundationIdCounter = 1;
  private soldierIdCounter = 1;
  public phase4Mods: Phase4RuntimeModifiers = createDefaultPhase4Mods();

  constructor(biomeId: BiomeId) {
    this.biomeId = biomeId;
    const castleY = groundHeightAt(0, 0, biomeId);
    this.castlePos.set(0, castleY, 0);

    // La muralla cuelga de la raíz de la aldea: se oculta junto con ella en cuevas e islas y se libera en dispose.
    this.wall = new WallSystem(biomeId);
    this.root.add(this.wall.root, this.wall.previewRoot);

    // Build Castle Lv 1
    this.castleModel = createCastleModel(1, this.torches);
    this.castleModel.position.copy(this.castlePos);
    this.root.add(this.castleModel);

    // Invisible click proxy for Castle
    this.castleHitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.2, 7.5, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.castleHitProxy.position.set(0, castleY + 3.5, 0);
    this.castleHitProxy.userData.foundationId = 'castle';
    this.root.add(this.castleHitProxy);
    this.clickProxies.push(this.castleHitProxy);

    // Procedural 3D Tactical Hold Position Banner + Ground Perimeter Ring
    this.holdBannerGroup = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6),
      new THREE.MeshStandardMaterial({ color: 0xd6b370, metalness: 0.45, roughness: 0.4, flatShading: true }),
    );
    pole.position.y = 1.8;
    const finial = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.9,
        flatShading: true,
      }),
    );
    finial.position.y = 3.72;
    this.holdBannerCloth = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.95, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.45,
        roughness: 0.55,
        flatShading: true,
      }),
    );
    this.holdBannerCloth.position.set(0.75, 2.95, 0);
    this.holdBannerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.35, 24),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        flatShading: true,
      }),
    );
    this.holdBannerRing.rotation.x = -Math.PI / 2;
    this.holdBannerRing.position.y = 0.12;
    this.holdBannerGroup.add(pole, finial, this.holdBannerCloth, this.holdBannerRing);
    this.holdBannerGroup.visible = false;
    this.soldiersRoot.add(this.holdBannerGroup);
  }

  public setSquadOrder(
    order: SquadOrder,
    heroPos: THREE.Vector3,
    locationKey: string,
    getGroundY: (x: number, z: number) => number,
    heroYaw = 0,
  ): void {
    this.squadOrder = order;
    if (order !== 'wall') this.releaseWallDefenders();
    if (order === 'hold') this.squadGuide.face(heroYaw);
    this.wallPlanTimer = 0;
    if (order === 'hold') {
      const gy = getGroundY(heroPos.x, heroPos.z);
      this.holdAnchor = new THREE.Vector3(heroPos.x, gy, heroPos.z);
      this.holdLocationKey = locationKey;
      this.holdBannerGroup.position.set(heroPos.x, gy, heroPos.z);
      this.holdBannerGroup.visible = true;
    } else {
      this.holdAnchor = null;
      this.holdBannerGroup.visible = false;
    }
  }

  public clearHoldIfLocationMismatch(currentLocationKey: string): void {
    if (this.squadOrder === 'hold' && this.holdLocationKey !== currentLocationKey) {
      this.squadOrder = 'follow';
      this.holdAnchor = null;
      this.holdBannerGroup.visible = false;
    }
  }

  public getHoldFlagPosition(currentLocationKey: string): Vec2 | null {
    if (this.squadOrder === 'hold' && this.holdAnchor && this.holdLocationKey === currentLocationKey) {
      return { x: this.holdAnchor.x, z: this.holdAnchor.z };
    }
    return null;
  }

  public get squadCount(): number {
    return this.getExpeditionSoldiers().length;
  }

  public getSuppliesCapacity(): number {
    return computeSuppliesCapacity(this.castleLevel, this.foundations) + this.phase4Mods.extraSupplies;
  }

  public applyPhase4Modifiers(mods: Phase4RuntimeModifiers): void {
    const prevCastleBonus = this.phase4Mods.castleHpBonus;
    const prevSupplies = this.phase4Mods.extraSupplies;
    const prevHpMult = this.phase4Mods.allyHpMult;
    this.phase4Mods = mods;

    // Update Castle Max HP cleanly if Commander/Relic/Lord bonus changed
    if (mods.castleHpBonus !== prevCastleBonus) {
      const baseMax = CASTLE_LEVELS[Math.min(2, this.castleLevel - 1)].maxHp;
      const nextMax = baseMax + mods.castleHpBonus;
      const diff = nextMax - this.castleMaxHp;
      this.castleMaxHp = nextMax;
      if (diff > 0) this.castleHp = Math.min(this.castleMaxHp, this.castleHp + diff);
      else this.castleHp = Math.min(this.castleMaxHp, this.castleHp);
    }

    // Rescale alive soldiers' maxHp & speed cleanly
    for (const f of this.foundations) {
      if (!f.buildingType || f.level <= 0) continue;
      for (const s of f.soldiers) {
        if (!s.alive) continue;
        const baseStats = getAllyUnitStatsForLevel(s.unitType, f.level);
        const nextMaxHp = Math.round(baseStats.maxHp * mods.allyHpMult);
        if (nextMaxHp > s.maxHp && mods.allyHpMult !== prevHpMult) {
          s.hp += nextMaxHp - s.maxHp;
        }
        s.maxHp = nextMaxHp;
        s.hp = Math.min(s.maxHp, s.hp);
        s.speed = baseStats.speed * mods.allySpeedMult;
      }
    }

    if (mods.extraSupplies > prevSupplies) {
      this.syncAllArmySupplies();
    }
  }

  public healAllLivingBuildings(ratio: number, combat: CombatAndFX): number {
    let healed = 0;
    for (const f of this.foundations) {
      if (!f.buildingType || f.destroyed || f.hp <= 0) continue;
      const gain = Math.round(f.maxHp * ratio);
      if (f.hp < f.maxHp) {
        f.hp = Math.min(f.maxHp, f.hp + gain);
        healed++;
        combat.spawnBurst(new THREE.Vector3(f.pos.x, f.pos.y + 1.8, f.pos.z), 0x4ade80, 10, 5, 0.8, 0.45);
      }
    }
    if (this.castleHp < this.castleMaxHp) {
      this.castleHp = Math.min(this.castleMaxHp, this.castleHp + Math.round(this.castleMaxHp * ratio));
    }
    return healed;
  }

  public healNearbySoldiers(
    origin: THREE.Vector3,
    locationKey: string,
    radius: number,
    hpRatio: number,
    combat: CombatAndFX,
  ): number {
    let count = 0;
    for (const s of this.getAllAliveSoldiers()) {
      if (s.locationKey !== locationKey) continue;
      if (Math.hypot(s.pos.x - origin.x, s.pos.z - origin.z) <= radius) {
        s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * hpRatio));
        count++;
        combat.spawnBurst(s.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 0x4ade80, 6, 4.2, 0.65, 0.35);
      }
    }
    return count;
  }

  public getSuppliesUsed(): number {
    return computeSuppliesUsed(this.getAllAliveSoldiers());
  }

  public getWarBannerDamageMultiplier(pos: THREE.Vector3, locationKey: string): number {
    if (locationKey !== 'main') return 1;
    let bestBonus = 0;
    for (const f of this.foundations) {
      if (f.buildingType !== 'war_banner' || f.level <= 0 || f.destroyed) continue;
      const stats = BUILDINGS.war_banner.levels[f.level - 1];
      const range = stats.range ?? 16;
      if (Math.hypot(pos.x - f.pos.x, pos.z - f.pos.z) <= range) {
        bestBonus = Math.max(bestBonus, stats.damageAuraBonus ?? 0.22);
      }
    }
    return 1 + bestBonus;
  }

  public placeNewFoundation(
    x: number,
    z: number,
    combat: CombatAndFX,
    audio: AudioManager,
    silent = false,
  ): FoundationSlot {
    const id = `fnd_${this.foundationIdCounter++}`;
    const fy = groundHeightAt(x, z, this.biomeId);
    const dist = Math.hypot(x, z);
    const role: 'economy' | 'defense' = dist < 21 ? 'economy' : 'defense';

    const pad = createFoundationPadModel(role);
    pad.group.position.set(x, fy, z);
    this.root.add(pad.group);

    const proxy = new THREE.Mesh(
      new THREE.CylinderGeometry(2.8, 2.8, 3.6, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    proxy.position.set(x, fy + 1.6, z);
    proxy.userData.foundationId = id;
    this.root.add(proxy);
    this.clickProxies.push(proxy);

    const slot: FoundationSlot = {
      id,
      pos: new THREE.Vector3(x, fy, z),
      suggestedRole: role,
      padGroup: pad.group,
      padRing: pad.ring,
      hitProxy: proxy,
      buildingType: null,
      level: 0,
      hp: 0,
      maxHp: 0,
      destroyed: false,
      model: null,
      fireCooldown: 0,
      popTimer: 0,
      soldiers: [],
    };
    this.foundations.push(slot);

    if (!silent) {
      combat.spawnBurst(new THREE.Vector3(x, fy + 0.8, z), 0xe2e8f0, 14, 6.0, 0.9, 0.45);
      audio.playBuild();
    }
    return slot;
  }

  public getFoundationById(id: string): FoundationSlot | undefined {
    return this.foundations.find((f) => f.id === id);
  }

  public getNearestFoundation(pos: THREE.Vector3, maxDist = 5.5): FoundationSlot | 'castle' | null {
    let best: FoundationSlot | 'castle' | null = null;
    let bestDist = maxDist;

    const castleDist = Math.hypot(pos.x - this.castlePos.x, pos.z - this.castlePos.z);
    if (castleDist < 8.6) {
      best = 'castle';
      bestDist = castleDist - 3.6;
    }

    for (const f of this.foundations) {
      const d = Math.hypot(pos.x - f.pos.x, pos.z - f.pos.z);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    return best;
  }

  public upgradeCastle(
    currentGold: number,
    difficulty: DifficultyId,
    combat: CombatAndFX,
    audio: AudioManager,
  ): { cost: number; newLevel: number } | null {
    const cost = getCastleUpgradeCost(this.castleLevel, difficulty, this.phase4Mods.buildingCostMult);
    if (cost === null || currentGold < cost) return null;

    this.castleLevel += 1;
    const stats = CASTLE_LEVELS[this.castleLevel - 1];
    const nextMax = stats.maxHp + this.phase4Mods.castleHpBonus;
    const hpDiff = nextMax - this.castleMaxHp;
    this.castleMaxHp = nextMax;
    this.castleHp = Math.min(this.castleMaxHp, this.castleHp + Math.max(0, hpDiff) + 150);

    this.root.remove(this.castleModel);
    this.castleModel = createCastleModel(this.castleLevel, this.torches);
    this.castleModel.position.copy(this.castlePos);
    this.castlePopTimer = 0.48;
    this.root.add(this.castleModel);

    combat.spawnBurst(new THREE.Vector3(0, this.castlePos.y + 4, 0), 0xffd24c, 24, 8.5, 1.3, 0.7);
    audio.playUpgrade();
    this.syncAllArmySupplies();
    return { cost, newLevel: this.castleLevel };
  }

  public buildOrUpgrade(
    foundationId: string,
    typeToBuild: BuildingType | null,
    currentGold: number,
    difficulty: DifficultyId,
    combat: CombatAndFX,
    audio: AudioManager,
    silent = false,
  ): { cost: number; type: BuildingType; newLevel: number; supplyCapped: boolean } | null {
    const slot = this.getFoundationById(foundationId);
    if (!slot) return null;

    const targetType = slot.buildingType ?? typeToBuild;
    if (!targetType) return null;

    const cost = getBuildingActionCost(targetType, slot.level, difficulty, this.phase4Mods.buildingCostMult);
    if (cost === null || currentGold < cost) return null;

    const isUpgrade = slot.level > 0;
    slot.buildingType = targetType;
    slot.level += 1;
    slot.destroyed = false;

    const stats = BUILDINGS[targetType].levels[slot.level - 1];
    slot.maxHp = stats.maxHp;
    slot.hp = stats.maxHp;

    if (slot.model) {
      this.root.remove(slot.model);
    }

    const built = createBuildingModel(targetType, slot.level, this.torches);
    built.group.position.copy(slot.pos);
    const outAngle = Math.atan2(slot.pos.x, slot.pos.z);
    built.group.rotation.y = outAngle;
    this.root.add(built.group);

    slot.model = built.group;
    slot.animPart = built.animPart;
    slot.popTimer = silent ? 0 : 0.45;
    slot.padRing.visible = false;

    let supplyCapped = false;
    if (isArmyBuilding(targetType)) {
      supplyCapped = this.refreshArmyUnits(slot);
    } else if (targetType === 'farm') {
      this.syncAllArmySupplies();
    }

    if (!silent) {
      combat.spawnBurst(
        new THREE.Vector3(slot.pos.x, slot.pos.y + 1.5, slot.pos.z),
        isUpgrade ? 0xffd24c : 0xe5e7eb,
        18,
        7.2,
        1.1,
        0.6,
      );
      if (isUpgrade) audio.playUpgrade();
      else audio.playBuild();
    }

    return { cost, type: targetType, newLevel: slot.level, supplyCapped };
  }

  private getExpectedRosterCount(slot: FoundationSlot): number {
    if (!slot.buildingType || !isArmyBuilding(slot.buildingType) || slot.level <= 0) return 0;
    const stats = BUILDINGS[slot.buildingType].levels[slot.level - 1];
    if (stats.unitRoster) {
      return stats.unitRoster.reduce((acc, r) => acc + r.count, 0);
    }
    return stats.soldierCount ?? 0;
  }

  public syncAllArmySupplies(): void {
    for (const f of this.foundations) {
      if (!f.buildingType || !isArmyBuilding(f.buildingType) || f.destroyed || f.level <= 0) continue;
      const aliveCount = f.soldiers.filter((s) => s.alive).length;
      if (aliveCount < this.getExpectedRosterCount(f)) {
        this.refreshArmyUnits(f);
      }
    }
  }

  // Rehace las tropas del edificio con la plantilla de su nivel. Las tropas vivas se conservan siempre y siguen donde están, aunque
  // falten suministros; las que faltan solo se crean si hay suministros libres. Devuelve true si faltaron.
  private refreshArmyUnits(slot: FoundationSlot): boolean {
    const survivors = slot.soldiers.filter((s) => s.alive);
    const aliveTypes = survivors.map((s) => s.unitType);
    const currentUsage = aliveTypes.reduce((acc, t) => acc + getAllyUnitStatsForLevel(t, slot.level).supplyCost, 0);
    for (const s of slot.soldiers) {
      this.removeSoldierModel(s);
    }
    slot.soldiers = [];
    if (!slot.buildingType || !isArmyBuilding(slot.buildingType) || slot.destroyed || slot.level <= 0) {
      this.syncExpeditionFlags();
      return false;
    }

    const stats = BUILDINGS[slot.buildingType].levels[slot.level - 1];
    const roster = stats.unitRoster ?? [
      { unitType: stats.unitType ?? ('shield_infantry' as AllyUnitType), count: stats.soldierCount ?? 2 },
    ];
    const desiredTypes: AllyUnitType[] = [];
    for (const entry of roster) {
      for (let c = 0; c < entry.count; c++) desiredTypes.push(entry.unitType);
    }

    // Primero los tipos que ya estaban vivos, para que ninguno cambie de tropa; después los que faltan.
    const aliveByType = new Map<AllyUnitType, number>();
    for (const t of aliveTypes) aliveByType.set(t, (aliveByType.get(t) ?? 0) + 1);
    const kept: AllyUnitType[] = [];
    const missing: AllyUnitType[] = [];
    for (const t of desiredTypes) {
      const n = aliveByType.get(t) ?? 0;
      if (n > 0) {
        kept.push(t);
        aliveByType.set(t, n - 1);
      } else {
        missing.push(t);
      }
    }
    const orderedTypes = [...kept, ...missing];

    // Las vivas caben siempre (su propio consumo); las nuevas, solo en los suministros libres.
    const budget = Math.max(currentUsage, this.getSuppliesCapacity() - this.getSuppliesUsed());
    let used = 0;
    let supplyCapped = false;
    const outAngle = Math.atan2(slot.pos.x, slot.pos.z);

    orderedTypes.forEach((unitType, i) => {
      const cfg = ALLY_UNITS[unitType];
      const unitStats = getAllyUnitStatsForLevel(unitType, slot.level);
      if (used + unitStats.supplyCost > budget) {
        supplyCapped = true;
        return;
      }
      used += unitStats.supplyCost;

      const spread = (i - (orderedTypes.length - 1) / 2) * 1.75;
      const perpX = -Math.sin(outAngle);
      const perpZ = Math.cos(outAngle);
      const sx = slot.pos.x + Math.sin(outAngle) * 3.6 + perpX * spread;
      const sz = slot.pos.z + Math.cos(outAngle) * 3.6 + perpZ * spread;
      const sy = groundHeightAt(sx, sz, this.biomeId);

      const k = survivors.findIndex((s) => s.unitType === unitType);
      const before = k >= 0 ? survivors.splice(k, 1)[0] : null;

      const mesh = createAllyUnitModel(unitType, slot.level);
      mesh.position.set(sx, sy, sz);
      if (before) {
        mesh.position.copy(before.pos);
        mesh.rotation.y = before.mesh.rotation.y;
        mesh.visible = before.mesh.visible;
      }
      this.soldiersRoot.add(mesh);

      slot.soldiers.push({
        id: `sol_${this.soldierIdCounter++}`,
        unitType,
        level: slot.level,
        homeFoundationId: slot.id,
        homePos: new THREE.Vector3(sx, sy, sz),
        pos: before ? before.pos.clone() : new THREE.Vector3(sx, sy, sz),
        hp: unitStats.maxHp,
        maxHp: unitStats.maxHp,
        damage: unitStats.damage,
        speed: unitStats.speed,
        attackRange: unitStats.attackRange,
        attackCooldownMax: unitStats.attackCooldown,
        damageSource: cfg.damageSource,
        isRanged: cfg.isRanged,
        isHealer: Boolean(cfg.isHealer),
        healAmount: unitStats.healAmount,
        splashRadius: cfg.splashRadius ?? 0,
        supplyCost: unitStats.supplyCost,
        attackCooldown: 0,
        alive: true,
        mesh,
        patrolAngle: i * 1.8,
        locationKey: before?.locationKey ?? 'main',
        isExpedition: before?.isExpedition ?? false,
        onWall: before?.onWall ?? false,
        wallPost: before?.wallPost ?? null,
        wallRally: before?.wallRally ?? null,
        fade: makeFadeable(mesh),
      });
    });

    this.syncExpeditionFlags();
    return supplyCapped;
  }

  // Tropas vivas por tipo: lo que la facción enemiga ve al preparar su ejército.
  public countArmy(): Partial<Record<AllyUnitType, number>> {
    const army: Partial<Record<AllyUnitType, number>> = {};
    for (const s of this.getAllAliveSoldiers()) army[s.unitType] = (army[s.unitType] ?? 0) + 1;
    return army;
  }

  public getAllAliveSoldiers(): AlliedSoldier[] {
    const out: AlliedSoldier[] = [];
    for (const f of this.foundations) {
      for (const s of f.soldiers) {
        if (s.alive) out.push(s);
      }
    }
    return out;
  }

  // La tropa que se atraviesa frente a la cámara cercana se deshace en puntos.
  public fadeCoveringTroops(dt: number, camera: THREE.Vector3 | null, hero: THREE.Vector3): void {
    for (const s of this.getAllAliveSoldiers()) {
      const goal = camera && s.mesh.visible ? allyCover(camera, hero, s.pos) : 0;
      const now = THREE.MathUtils.damp(s.fade.uniform.value, goal, 14, dt);
      s.fade.uniform.value = Math.abs(now - goal) < 0.01 ? goal : now;
    }
  }

  public getExpeditionSoldiers(): AlliedSoldier[] {
    return this.getAllAliveSoldiers().filter((s) => s.isExpedition);
  }

  public getArmySquadSummary(): ArmySquadSummary[] {
    const alive = this.getAllAliveSoldiers();
    return ALLY_UNIT_ORDER.map((type) => {
      const ofType = alive.filter((s) => s.unitType === type);
      const selected = ofType.filter((s) => s.isExpedition).length;
      const maxStar = ofType.reduce((acc, s) => Math.max(acc, s.level), 0);
      return {
        type,
        label: ALLY_UNIT_LABELS[type],
        roleTag: ALLY_UNITS[type].roleTag,
        starLevel: maxStar,
        available: ofType.length,
        selected,
      };
    });
  }

  public setSquadCountForType(type: AllyUnitType, count: number, currentLocationKey: string): boolean {
    const aliveOfType = this.getAllAliveSoldiers().filter((s) => s.unitType === type);
    const maxAllowed =
      currentLocationKey === 'main'
        ? aliveOfType.length
        : aliveOfType.filter((s) => s.locationKey === currentLocationKey).length;
    const clampedTarget = Math.max(0, Math.min(maxAllowed, Math.floor(count)));
    const hitRemoteCap = currentLocationKey !== 'main' && Math.floor(count) > maxAllowed;
    this.squadDesiredByType[type] = clampedTarget;
    this.syncExpeditionFlags(currentLocationKey);
    return !hitRemoteCap;
  }

  public setAllExpedition(all: boolean, currentLocationKey: string): void {
    const alive = this.getAllAliveSoldiers();
    for (const type of ALLY_UNIT_ORDER) {
      const ofType = alive.filter((s) => s.unitType === type);
      const maxAllowed =
        currentLocationKey === 'main'
          ? ofType.length
          : ofType.filter((s) => s.locationKey === currentLocationKey).length;
      this.squadDesiredByType[type] = all ? maxAllowed : 0;
    }
    this.syncExpeditionFlags(currentLocationKey);
  }

  public syncExpeditionFlags(currentLocationKey = 'main'): void {
    const alive = this.getAllAliveSoldiers();
    for (const type of ALLY_UNIT_ORDER) {
      const ofType = alive.filter((s) => s.unitType === type);
      // Primero las que están en este lugar y, entre ellas, las que ya iban en la escolta
      const rank = (s: AlliedSoldier) => (s.locationKey === currentLocationKey ? 0 : 2) + (s.isExpedition ? 0 : 1);
      ofType.sort((a, b) => rank(a) - rank(b));
      if (this.squadDesiredByType[type] > ofType.length) {
        this.squadDesiredByType[type] = ofType.length;
      }
      const desired = this.squadDesiredByType[type];
      for (let i = 0; i < ofType.length; i++) {
        const s = ofType[i];
        const shouldBeExp = i < desired;
        s.isExpedition = shouldBeExp;
        if (!shouldBeExp && s.locationKey !== 'main') {
          s.locationKey = 'main';
          s.pos.copy(s.homePos);
          s.mesh.position.copy(s.pos);
        }
        s.mesh.visible = s.alive && s.locationKey === currentLocationKey;
      }
    }
  }

  public relocateExpeditionSquad(
    centerPos: THREE.Vector3,
    locationKey: string,
    getGroundY: (x: number, z: number) => number,
  ): void {
    this.syncExpeditionFlags(locationKey);
    const squad = this.getExpeditionSoldiers();
    squad.forEach((s, idx) => {
      s.onWall = false;
      s.wallPost = null;
      s.wallRally = null;
      const ring = Math.floor(idx / 6);
      const slotInRing = idx % 6;
      const angle = (slotInRing / Math.min(6, squad.length)) * Math.PI * 2 + ring * 0.5;
      const dist = 2.8 + ring * 1.65;
      const sx = centerPos.x + Math.sin(angle) * dist;
      const sz = centerPos.z + Math.cos(angle) * dist;
      const sy = getGroundY(sx, sz);
      s.locationKey = locationKey;
      s.pos.set(sx, sy, sz);
      s.mesh.position.copy(s.pos);
      s.mesh.visible = true;
    });

    // Update visibility for all non-expedition garrison soldiers
    for (const f of this.foundations) {
      for (const s of f.soldiers) {
        if (!s.isExpedition) {
          s.locationKey = 'main';
          s.mesh.visible = s.alive && locationKey === 'main';
        }
      }
    }
  }

  public positionSquadOnBoat(boatPos: THREE.Vector3, boatYaw: number): void {
    const squad = this.getExpeditionSoldiers();
    const rightX = Math.cos(boatYaw);
    const rightZ = -Math.sin(boatYaw);
    const fwdX = Math.sin(boatYaw);
    const fwdZ = Math.cos(boatYaw);
    squad.forEach((s, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const side = (col - 1) * 0.85;
      const back = -0.35 - Math.min(row, 3) * 0.72;
      s.pos.set(
        boatPos.x + rightX * side + fwdX * back,
        boatPos.y + 0.92,
        boatPos.z + rightZ * side + fwdZ * back,
      );
      s.mesh.position.copy(s.pos);
      s.mesh.rotation.y = boatYaw;
      s.mesh.visible = true;
    });
  }

  // --------------------------------------------------------------------------
  // DAY CHECKPOINT EXPORT & RESTORE
  // --------------------------------------------------------------------------

  public exportCheckpointFoundations(): DayCheckpointFoundation[] {
    return this.foundations.map((f) => ({
      x: f.pos.x,
      z: f.pos.z,
      buildingType: f.buildingType,
      level: f.level,
      hp: Math.round(f.hp),
    }));
  }

  public restoreFromCheckpoint(
    castleLevel: number,
    castleHp: number,
    savedFoundations: DayCheckpointFoundation[],
    savedSquadByType: Record<AllyUnitType, number>,
    combat: CombatAndFX,
    audio: AudioManager,
    savedOrder: SquadOrder = 'follow',
  ): void {
    // 1. Remove all existing foundations, models, click proxies (keep castleHitProxy) & soldiers
    for (const f of this.foundations) {
      this.root.remove(f.padGroup);
      this.root.remove(f.hitProxy);
      if (f.model) this.root.remove(f.model);
      for (const s of f.soldiers) {
        this.removeSoldierModel(s);
      }
    }
    this.foundations = [];
    this.clickProxies = [this.castleHitProxy];
    this.torches = [];

    // 2. Rebuild Castle at exact saved level & HP
    this.castleLevel = Math.max(1, Math.min(3, castleLevel));
    this.castleMaxHp = CASTLE_LEVELS[this.castleLevel - 1].maxHp + this.phase4Mods.castleHpBonus;
    this.castleHp = Math.max(1, Math.min(this.castleMaxHp, castleHp));
    this.root.remove(this.castleModel);
    this.castleModel = createCastleModel(this.castleLevel, this.torches);
    this.castleModel.position.copy(this.castlePos);
    this.root.add(this.castleModel);

    // 3. Recreate Farms first so Supplies capacity is available before spawning Army rosters!
    const sortedFoundations = [...savedFoundations].sort((a, b) => {
      const aFarm = a.buildingType === 'farm' ? 0 : 1;
      const bFarm = b.buildingType === 'farm' ? 0 : 1;
      return aFarm - bFarm;
    });
    for (const sf of sortedFoundations) {
      const slot = this.placeNewFoundation(sf.x, sf.z, combat, audio, true);
      if (sf.buildingType && sf.level > 0) {
        for (let lv = 0; lv < sf.level; lv++) {
          this.buildOrUpgrade(slot.id, sf.buildingType, 999999, 'normal', combat, audio, true);
        }
        slot.hp = Math.max(1, Math.min(slot.maxHp, sf.hp));
      }
    }

    // 4. Restore army squad expedition counts & tactical order
    this.squadDesiredByType = { ...createEmptySquadMap(), ...savedSquadByType };
    this.squadOrder = savedOrder === 'hold' ? 'follow' : savedOrder;
    this.holdAnchor = null;
    this.holdBannerGroup.visible = false;
    this.syncExpeditionFlags('main');
  }

  /**
   * PERMANENT DESTRUCTION:
   * When an enemy destroys a building (hp <= 0), the building is permanently lost!
   * Only the stone foundation pad remains intact so the player can pay to build again.
   */
  public damageFoundation(
    slot: FoundationSlot,
    amount: number,
    combat: CombatAndFX,
    onPermanentLoss?: (buildingName: string) => void,
  ): void {
    if (!slot.buildingType || slot.level <= 0) return;
    slot.hp = Math.max(0, slot.hp - amount);
    if (slot.hp <= 0) {
      const lostName = BUILDINGS[slot.buildingType].name;

      // Remove destroyed building mesh permanently
      if (slot.model) {
        this.root.remove(slot.model);
        slot.model = null;
        slot.animPart = undefined;
      }

      // Remove troops if an army building was lost
      if (slot.soldiers.length > 0) {
        for (const s of slot.soldiers) {
          this.removeSoldierModel(s);
        }
        slot.soldiers = [];
        this.syncExpeditionFlags();
      }

      // Foundation pad stays intact & empty!
      slot.buildingType = null;
      slot.level = 0;
      slot.maxHp = 0;
      slot.hp = 0;
      slot.destroyed = false;
      slot.padRing.visible = true;

      combat.spawnBurst(
        new THREE.Vector3(slot.pos.x, slot.pos.y + 1.4, slot.pos.z),
        0x9ca3af,
        24,
        8.5,
        1.25,
        0.7,
      );
      combat.spawnBurst(
        new THREE.Vector3(slot.pos.x, slot.pos.y + 1.0, slot.pos.z),
        0xf97316,
        12,
        6.5,
        0.95,
        0.55,
      );
      combat.addShake(0.32);
      onPermanentLoss?.(lostName);
    }
  }

  public damageCastle(amount: number, combat: CombatAndFX): void {
    this.castleHp = Math.max(0, this.castleHp - amount);
    combat.addShake(0.22);
  }

  public getMarketBonusGold(killPos: THREE.Vector3): number {
    let bonus = 0;
    for (const f of this.foundations) {
      if (f.buildingType !== 'market' || f.level <= 0) continue;
      const stats = BUILDINGS.market.levels[f.level - 1];
      const range = stats.range ?? 18;
      if (Math.hypot(killPos.x - f.pos.x, killPos.z - f.pos.z) <= range) {
        bonus += stats.killBonusGold ?? 2;
      }
    }
    return bonus;
  }

  /**
   * At Dawn:
   * - CASTLE ALWAYS AUTO-RECOVERS TO 100% HP after every won horde!
   * - Destroyed buildings remain permanently gone.
   * - Surviving damaged buildings partially recover (35% Normal / 20% Hard).
   * - Surviving army buildings replenish fallen soldiers/archers/cavalry/dogs/bears.
   */
  public repairAllAtDawn(difficulty: DifficultyId, combat: CombatAndFX): void {
    if (this.castleHp < this.castleMaxHp) {
      this.castleHp = this.castleMaxHp;
      this.castlePopTimer = 0.4;
      combat.spawnBurst(new THREE.Vector3(0, this.castlePos.y + 3.8, 0), 0x4ade80, 22, 7.5, 1.15, 0.72, 4);
    }

    // Surviving Infirmaries boost dawn repair ratio (+15% each, up to +45%)!
    let infirmaryCount = 0;
    for (const f of this.foundations) {
      if (f.buildingType === 'infirmary' && f.level > 0 && !f.destroyed) infirmaryCount++;
    }
    const extraRepairBonus = Math.min(0.45, infirmaryCount * 0.15);

    for (const f of this.foundations) {
      if (!f.buildingType || f.level <= 0) continue;
      if (f.hp > 0 && f.hp < f.maxHp) {
        f.hp = computeSurvivingBuildingDawnHp(f.hp, f.maxHp, false, difficulty, extraRepairBonus);
        f.popTimer = 0.35;
        combat.spawnBurst(
          new THREE.Vector3(f.pos.x, f.pos.y + 1.8, f.pos.z),
          0x4ade80,
          12,
          5.5,
          0.9,
          0.55,
          4,
        );
      }
      if (isArmyBuilding(f.buildingType)) {
        this.refreshArmyUnits(f);
      }
    }
  }

  public spawnDawnIncomeCoins(combat: CombatAndFX): number {
    let totalExpected = 0;
    let delay = 0;

    const castleIncome = CASTLE_LEVELS[this.castleLevel - 1].passiveIncome;
    if (castleIncome > 0) {
      totalExpected += castleIncome;
      const chunks = 2;
      const per = Math.floor(castleIncome / chunks);
      const rem = castleIncome - per * chunks;
      for (let i = 0; i < chunks; i++) {
        combat.spawnFlyingCoin(
          new THREE.Vector3(0, this.castlePos.y + 5.2, 0),
          per + (i === 0 ? rem : 0),
          delay,
        );
        delay += 0.08;
      }
    }

    for (const f of this.foundations) {
      if (!f.buildingType || f.level <= 0) continue;
      const stats = BUILDINGS[f.buildingType].levels[f.level - 1];
      if (!stats.income || stats.income <= 0) continue;

      totalExpected += stats.income;
      const coinCount = Math.min(4, Math.max(2, Math.floor(stats.income / 10)));
      const perCoin = Math.floor(stats.income / coinCount);
      const remainder = stats.income - perCoin * coinCount;
      for (let i = 0; i < coinCount; i++) {
        combat.spawnFlyingCoin(
          new THREE.Vector3(f.pos.x, f.pos.y + 2.6, f.pos.z),
          perCoin + (i === 0 ? remainder : 0),
          delay,
        );
        delay += 0.07;
      }
    }

    return totalExpected;
  }

  public update(
    dt: number,
    elapsed: number,
    phase: DayNightPhase,
    nightBlend: number,
    currentLocationKey: string,
    heroPos: THREE.Vector3,
    isSailing: boolean,
    enemies: ActiveEnemy[],
    combat: CombatAndFX,
    audio: AudioManager,
    forge: ForgeState,
    getGroundY: (x: number, z: number) => number,
    clampPos: (x: number, z: number, pad: number) => Vec2,
    onEnemyHit: (
      enemy: ActiveEnemy,
      dmg: number,
      isCrit: boolean,
      slowFactor?: number,
      slowDuration?: number,
      source?: EnemyDamageSource,
    ) => void,
    heroHeal?: { needsHeal: boolean; heal: (amount: number, showPopup?: boolean) => void },
  ): void {
    const siegeDmgMult = getSiegeDamageMultiplier(forge);
    const siegeRangeMult = getSiegeRangeMultiplier(forge);

    // Elastic pop-in bounce for Castle
    if (this.castlePopTimer > 0) {
      this.castlePopTimer = Math.max(0, this.castlePopTimer - dt);
      const t = 1 - this.castlePopTimer / 0.48;
      const s = 1 + Math.sin(t * Math.PI * 2.5) * (1 - t) * 0.22;
      this.castleModel.scale.set(s, 1 / Math.sqrt(s), s);
      if (this.castlePopTimer === 0) this.castleModel.scale.set(1, 1, 1);
    }

    // Torch glow intensity smoothly ramps up at night
    for (let i = this.torches.length - 1; i >= 0; i--) {
      const flame = this.torches[i];
      if (!flame.parent) {
        this.torches.splice(i, 1);
        continue;
      }
      const mat = flame.material as THREE.MeshStandardMaterial;
      const flicker = 0.85 + Math.sin(elapsed * 11 + i * 1.7) * 0.15;
      mat.emissiveIntensity = (0.2 + nightBlend * 1.65) * flicker;
      const fs = 0.85 + nightBlend * 0.35 * flicker;
      flame.scale.set(fs, fs, fs);
    }

    // Animate 3D Hold Position Tactical Banner when active in current location
    const showBanner =
      this.squadOrder === 'hold' &&
      this.holdAnchor !== null &&
      this.holdLocationKey === currentLocationKey &&
      !isSailing;
    this.holdBannerGroup.visible = showBanner;
    if (showBanner && this.holdAnchor) {
      this.holdBannerGroup.position.copy(this.holdAnchor);
      this.holdBannerCloth.rotation.y = Math.sin(elapsed * 4.5) * 0.22;
      const pulse = 1 + Math.sin(elapsed * 3.4) * 0.06;
      this.holdBannerRing.scale.set(pulse, pulse, 1);
    }

    const mainEnemies = enemies.filter((e) => e.alive && e.locationKey === 'main');
    const localEnemies = enemies.filter((e) => e.alive && e.locationKey === currentLocationKey);
    const wallDefense =
      (this.squadOrder === 'wall' || this.garrisonOnWall) && currentLocationKey === 'main' && !isSailing && this.wall.hasWall();
    if (wallDefense) this.planWallDefense(dt, mainEnemies, combat);

    // Torreones de la muralla: disparan como las torres, con más alcance por la altura.
    if (currentLocationKey === 'main') {
      for (const turret of this.wall.activeTurrets()) {
        this.fireTower(turret, dt, mainEnemies, siegeDmgMult, siegeRangeMult, combat, audio, onEnemyHit, WALL_TURRET_RANGE_BONUS);
      }
    }

    // Castle Level 2-3 Rooftop Turret (active on Main Island)
    if (currentLocationKey === 'main') {
      const castleStats = CASTLE_LEVELS[this.castleLevel - 1];
      if (castleStats.turretDamage > 0) {
        this.castleTurretCooldown = Math.max(0, this.castleTurretCooldown - dt);
        if (this.castleTurretCooldown <= 0 && mainEnemies.length > 0) {
          const range = castleStats.turretRange * siegeRangeMult * this.phase4Mods.towerRangeMult;
          const target = this.findNearestEnemy(this.castlePos, range, mainEnemies);
          if (target) {
            this.castleTurretCooldown = 1 / castleStats.turretFireRate;
            const dmg = Math.round(castleStats.turretDamage * siegeDmgMult * this.phase4Mods.towerDamageMult);
            const start = new THREE.Vector3(0, this.castlePos.y + 7.5 + this.castleLevel, 0);
            const aimPos = target.pos.clone().add(new THREE.Vector3(0, 1.3, 0));
            audio.playBowShot();
            combat.spawnProjectile({
              kind: 'arcaneOrb',
              start,
              targetPos: aimPos,
              speed: 30,
              arcHeight: 1.5,
              damage: dmg,
              onImpact: (impactPos) => {
                combat.spawnBurst(impactPos, 0xffd24c, 7, 5, 0.7, 0.35);
                if (target.alive) onEnemyHit(target, dmg, false, undefined, undefined, 'magic');
              },
            });
          }
        }
      }
    }

    let globalExpIdx = 0;
    const marchers = this.getExpeditionSoldiers().filter((s) => s.locationKey === currentLocationKey);
    const holding = this.squadOrder === 'hold' && this.holdAnchor !== null && this.holdLocationKey === currentLocationKey;
    // De cerca también forman las escoltas pequeñas: en círculo alrededor del héroe taparían la vista.
    const behindCamera = !holding ? this.closeViewGap : null;
    const inRanks = (marchers.length >= 4 && this.ranksAllowed) || behindCamera !== null;
    const rankGuide = holding && this.holdAnchor ? this.squadGuide.at(this.holdAnchor) : this.squadGuide.follow(heroPos);
    const rankSlots = inRanks
      ? squadSlots(
          marchers,
          this.squadFormation,
          !this.ranksAllowed || (currentLocationKey === 'main' && Boolean(this.narrowPass?.(heroPos))),
          behindCamera ?? undefined,
        )
      : null;

    // Update each foundation & built structure
    for (const f of this.foundations) {
      if (!f.buildingType) {
        f.padRing.visible = phase === 'day';
        const s = 1 + Math.sin(elapsed * 2.8 + f.pos.x) * 0.04;
        f.padRing.scale.set(s, s, 1);
        continue;
      }

      if (f.popTimer > 0 && f.model) {
        f.popTimer = Math.max(0, f.popTimer - dt);
        const t = 1 - f.popTimer / 0.45;
        const s = 1 + Math.sin(t * Math.PI * 2.5) * (1 - t) * 0.28;
        f.model.scale.set(s, 0.85 + 0.15 * t + Math.sin(t * Math.PI) * 0.22, s);
        if (f.popTimer === 0) f.model.scale.set(1, 1, 1);
      }

      if (f.animPart) {
        if (f.buildingType === 'farm') {
          f.animPart.rotation.z -= dt * (1.2 + f.level * 0.35);
        } else if (f.buildingType === 'ice') {
          f.animPart.rotation.y += dt * 1.8;
          f.animPart.position.y = 2.8 + f.level * 0.75 + 1.25 + Math.sin(elapsed * 3.2 + f.pos.x) * 0.16;
        } else if (f.buildingType === 'market' || f.buildingType === 'infirmary' || f.buildingType === 'sanctuary') {
          f.animPart.rotation.y += dt * 1.5;
        } else if (f.buildingType === 'war_banner') {
          f.animPart.rotation.x = Math.sin(elapsed * 3.8 + f.pos.x) * 0.14;
        } else if (f.buildingType === 'brazier_tower') {
          f.animPart.rotation.y += dt * 2.4;
          const pulse = 0.94 + Math.sin(elapsed * 8 + f.pos.z) * 0.1;
          f.animPart.scale.set(pulse, pulse * 1.05, pulse);
        }
      }

      // Infirmary Passive Healing Aura (Main Island)
      if (currentLocationKey === 'main' && f.buildingType === 'infirmary' && f.level > 0) {
        const stats = BUILDINGS.infirmary.levels[f.level - 1];
        const range = stats.range ?? 16;
        const healRate = stats.healAuraPerSec ?? 7;
        if (heroHeal?.needsHeal && Math.hypot(heroPos.x - f.pos.x, heroPos.z - f.pos.z) <= range) {
          heroHeal.heal(healRate * dt, false);
        }
        for (const sol of this.getAllAliveSoldiers()) {
          if (sol.locationKey === 'main' && sol.hp < sol.maxHp) {
            if (Math.hypot(sol.pos.x - f.pos.x, sol.pos.z - f.pos.z) <= range) {
              sol.hp = Math.min(sol.maxHp, sol.hp + healRate * 1.15 * dt);
            }
          }
        }
      }

      // Spike Trap Trigger (Damages & Slows ground enemies crossing over it!)
      if (currentLocationKey === 'main' && f.buildingType === 'spike_trap' && f.level > 0) {
        f.fireCooldown = Math.max(0, f.fireCooldown - dt);
        if (f.fireCooldown <= 0 && mainEnemies.length > 0) {
          const stats = BUILDINGS.spike_trap.levels[f.level - 1];
          const range = stats.range ?? 3.8;
          const victims = mainEnemies.filter(
            (e) => e.alive && !e.isFlying && Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z) <= range,
          );
          if (victims.length > 0) {
            f.fireCooldown = 1 / (stats.fireRate ?? 1.1);
            const dmg = Math.round((stats.damage ?? 22) * siegeDmgMult);
            combat.spawnBurst(new THREE.Vector3(f.pos.x, f.pos.y + 0.65, f.pos.z), 0xdbeafe, 8, 5, 0.7, 0.28);
            for (const v of victims) {
              onEnemyHit(v, dmg, false, stats.slowFactor ?? 0.65, stats.slowDuration ?? 2.0, 'melee');
            }
          }
        }
      }

      // Tower Firing AI (Archer, Ballista, Brazier, Cannon, Ice on Main Island)
      if (currentLocationKey === 'main' && isTowerWeapon(f.buildingType)) {
        this.fireTower(
          f as TowerShooter,
          dt,
          mainEnemies,
          siegeDmgMult,
          siegeRangeMult,
          combat,
          audio,
          onEnemyHit,
        );
      }

      // Combined-Arms Army AI (All 12 Iconic Casa Vaelor Troops: Vanguard, Ranged, Cavalry, Beasts, Clerics, Mages, Siege!)
      if (isArmyBuilding(f.buildingType) && !isSailing) {
        const patrolRange = BUILDINGS[f.buildingType].levels[f.level - 1].range ?? 18;
        const allLocalAllies = this.getAllAliveSoldiers().filter((a) => a.locationKey === currentLocationKey);

        for (const sol of f.soldiers) {
          if (!sol.alive) continue;
          sol.attackCooldown = Math.max(0, sol.attackCooldown - dt);

          // Cleric Healing Priority: heal Hero or wounded allied troops in combat!
          if (sol.isHealer && sol.attackCooldown <= 0 && sol.locationKey === currentLocationKey) {
            let healedSomeone = false;
            if (heroHeal?.needsHeal && Math.hypot(heroPos.x - sol.pos.x, heroPos.z - sol.pos.z) <= sol.attackRange + 1.5) {
              heroHeal.heal(sol.healAmount, true);
              combat.spawnGroundRing(heroPos.x, heroPos.y, heroPos.z, 2.2, 0x4ade80, 0.45);
              combat.spawnBurst(heroPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0x4ade80, 10, 5, 0.75, 0.42, 4);
              audio.playArcaneCast();
              healedSomeone = true;
            } else {
              let mostWounded: AlliedSoldier | null = null;
              let lowestRatio = 0.92;
              for (const ally of allLocalAllies) {
                if (!ally.alive || ally.hp >= ally.maxHp) continue;
                const d = Math.hypot(ally.pos.x - sol.pos.x, ally.pos.z - sol.pos.z);
                const r = ally.hp / ally.maxHp;
                if (d <= sol.attackRange + 1.5 && r < lowestRatio) {
                  lowestRatio = r;
                  mostWounded = ally;
                }
              }
              if (mostWounded) {
                mostWounded.hp = Math.min(mostWounded.maxHp, mostWounded.hp + sol.healAmount);
                combat.spawnGroundRing(mostWounded.pos.x, mostWounded.pos.y, mostWounded.pos.z, 1.9, 0x4ade80, 0.45);
                combat.spawnBurst(mostWounded.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x4ade80, 8, 4.5, 0.65, 0.38, 4);
                audio.playArcaneCast();
                healedSomeone = true;
              }
            }
            if (healedSomeone) {
              sol.attackCooldown = sol.attackCooldownMax;
            }
          }

          const performUnitAttack = (target: ActiveEnemy) => {
            sol.attackCooldown = sol.attackCooldownMax;

            // Compute Flanking (+20%) + Tactical Triangle Counter + War Banner Aura
            const attackDirX = target.pos.x - sol.pos.x;
            const attackDirZ = target.pos.z - sol.pos.z;
            const adLen = Math.hypot(attackDirX, attackDirZ) || 1;
            const enemyFwdX = Math.sin(target.rig.root.rotation.y);
            const enemyFwdZ = Math.cos(target.rig.root.rotation.y);
            // If attacker is hitting from enemy's side or rear (attack vector aligns with enemy facing), it's a flank!
            const flankDot = (attackDirX / adLen) * enemyFwdX + (attackDirZ / adLen) * enemyFwdZ;
            const isFlanking = !sol.isRanged && !target.box && flankDot > 0.25;

            const tac = target.box
              ? { multiplier: 1, counterBonus: false, flankingBonus: false }
              : computeTacticalDamageModifier(sol.unitType, target.type, isFlanking);
            const extraFlank = isFlanking ? 1 + this.phase4Mods.flankBonusExtra : 1;
            const classBoost =
              sol.unitType === 'archer' || sol.unitType === 'crossbowman'
                ? this.phase4Mods.rangedDamageMult
                : sol.unitType === 'battle_mage'
                  ? this.phase4Mods.magicDamageMult
                  : sol.unitType === 'war_dog' ||
                      sol.unitType === 'war_bear' ||
                      sol.unitType === 'scout_rider' ||
                      sol.unitType === 'heavy_knight'
                    ? this.phase4Mods.beastCavalryDamageMult
                    : sol.unitType === 'mobile_ballista'
                      ? this.phase4Mods.towerDamageMult
                      : 1;
            const bannerMult = this.getWarBannerDamageMultiplier(sol.pos, currentLocationKey);
            const finalDmg = Math.max(
              1,
              Math.round(sol.damage * tac.multiplier * extraFlank * this.phase4Mods.allyDamageMult * classBoost * bannerMult),
            );
            const showCrit = tac.counterBonus || tac.flankingBonus || sol.unitType === 'war_bear' || sol.unitType === 'heavy_knight';

            if (sol.unitType === 'battle_mage') {
              audio.playArcaneCast();
              const start = sol.pos.clone().add(new THREE.Vector3(0, 1.45, 0));
              const dest = target.pos.clone().add(new THREE.Vector3(0, target.isFlying ? 2.4 : 1.0, 0));
              const splash = sol.splashRadius || 3.6;
              combat.spawnProjectile({
                kind: 'arcaneOrb',
                start,
                targetPos: dest,
                speed: 26,
                arcHeight: 1.2,
                damage: finalDmg,
                splashRadius: splash,
                onImpact: (pos) => {
                  combat.spawnBurst(pos, 0xc084fc, 14, 6.8, 0.9, 0.42);
                  for (const e of localEnemies) {
                    if (e.alive && Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z) <= splash) {
                      onEnemyHit(e, finalDmg, showCrit, undefined, undefined, 'magic');
                    }
                  }
                },
              });
            } else if (sol.unitType === 'cleric') {
              audio.playArcaneCast();
              const start = sol.pos.clone().add(new THREE.Vector3(0, 1.45, 0));
              const dest = target.pos.clone().add(new THREE.Vector3(0, target.isFlying ? 2.4 : 1.0, 0));
              combat.spawnProjectile({
                kind: 'arcaneOrb',
                start,
                targetPos: dest,
                speed: 28,
                arcHeight: 0.9,
                damage: finalDmg,
                onImpact: (pos) => {
                  combat.spawnBurst(pos, 0x4ade80, 6, 4.2, 0.55, 0.25);
                  if (target.alive) onEnemyHit(target, finalDmg, false, undefined, undefined, 'magic');
                },
              });
            } else if (sol.isRanged) {
              audio.playBowShot();
              const start = sol.pos.clone().add(new THREE.Vector3(0, 1.35, 0));
              const dest = target.pos.clone().add(new THREE.Vector3(0, target.isFlying ? 2.5 : 1.1, 0));
              const isHeavyBolt = sol.unitType === 'crossbowman' || sol.unitType === 'mobile_ballista';
              combat.spawnProjectile({
                kind: 'arrow',
                start,
                targetPos: dest,
                speed: isHeavyBolt ? 44 : 36,
                arcHeight: isHeavyBolt ? 0.5 : 1.0,
                damage: finalDmg,
                onImpact: (pos) => {
                  combat.spawnBurst(pos, isHeavyBolt ? 0xfbbf24 : 0x86efac, isHeavyBolt ? 9 : 5, 5.2, 0.65, 0.26);
                  if (target.alive) onEnemyHit(target, finalDmg, showCrit, undefined, undefined, sol.damageSource);
                },
              });
            } else {
              onEnemyHit(target, finalDmg, showCrit, undefined, undefined, sol.damageSource);
              const hitCol =
                sol.unitType === 'war_bear'
                  ? 0xfbbf24
                  : sol.unitType === 'heavy_knight' || sol.unitType === 'scout_rider'
                    ? 0x60a5fa
                    : sol.unitType === 'pikeman'
                      ? 0xfde047
                      : 0xe2e8f0;
              combat.spawnBurst(
                _tmpVec.set(target.pos.x, target.pos.y + 1.0, target.pos.z),
                hitCol,
                sol.unitType === 'war_bear' || sol.unitType === 'heavy_knight' ? 9 : 5,
                sol.unitType === 'war_bear' ? 6 : 4,
                sol.unitType === 'war_bear' ? 0.8 : 0.5,
                0.28,
              );
            }
          };

          if (wallDefense && sol.locationKey === 'main' && this.defendsWall(sol)) {
            sol.mesh.visible = true;
            this.updateWallDefender(sol, dt, elapsed, mainEnemies, getGroundY, clampPos, performUnitAttack);
            continue;
          }

          if (sol.isExpedition) {
            if (sol.onWall) this.dismountWall(sol);
            globalExpIdx++;
            sol.locationKey = currentLocationKey;
            sol.mesh.visible = true;

            const order = this.squadOrder;

            // 1. RETREAT [J]: Disengage immediately, ignore enemies, sprint tightly to Hero!
            if (order === 'retreat') {
              const angle = globalExpIdx * 1.35;
              const slot = behindCamera !== null ? rankSlots?.get(sol.id) : undefined;
              const post = slot
                ? slotPosition(rankGuide, slot)
                : { x: heroPos.x + Math.cos(angle) * 2.5, z: heroPos.z + Math.sin(angle) * 2.5 };
              const way = this.wallWaypoint(sol.pos, post.x, post.z, currentLocationKey);
              const dx = way.x - sol.pos.x;
              const dz = way.z - sol.pos.z;
              const dist = Math.hypot(dx, dz);
              if (dist > 0.65) {
                sol.mesh.rotation.y = Math.atan2(dx, dz);
                const sprintSpeed = Math.max(sol.speed * 1.36, 12.8);
                const step = Math.min(dist, sprintSpeed * dt);
                sol.pos.x += (dx / dist) * step;
                sol.pos.z += (dz / dist) * step;
                const clamped = clampPos(sol.pos.x, sol.pos.z, 0.65);
                sol.pos.x = clamped.x;
                sol.pos.z = clamped.z;
                sol.pos.y = getGroundY(sol.pos.x, sol.pos.z);
                sol.mesh.position.set(sol.pos.x, sol.pos.y + Math.abs(Math.sin(elapsed * 13)) * 0.14, sol.pos.z);
              } else {
                sol.pos.y = getGroundY(sol.pos.x, sol.pos.z);
                sol.mesh.position.copy(sol.pos);
              }
              continue;
            }

            // 2. Determine anchor point & aggro radius based on active Tactical Order
            const anchorPos =
              order === 'hold' && this.holdAnchor && this.holdLocationKey === currentLocationKey
                ? this.holdAnchor
                : heroPos;

            let target: ActiveEnemy | null = null;
            const pitched = this.marchRoute !== null && currentLocationKey === 'main';
            let bestDist = pitched
              ? 34
              : order === 'charge'
                ? sol.isRanged
                  ? 38
                  : 34
                : order === 'hold'
                  ? sol.isRanged
                    ? 20
                    : 11.5
                  : sol.isRanged
                    ? 21
                    : 16;

            const breached = pitched && Boolean(this.fortressCover?.breached());
            for (const e of localEnemies) {
              if (!e.alive) continue;
              if (!sol.isRanged && (e.isFlying || e.onBattlement)) continue;
              // Con una brecha abierta las otras puertas ya no importan: van por el castillo.
              if (breached && e.structure === 'gate') continue;
              if (pitched && !breached && this.fortressCover?.covered(e, sol.pos.x, sol.pos.z)) continue;
              const dAnchor = e.box
                ? gapToBox(e.box, e.pos, anchorPos.x, anchorPos.z).gap
                : Math.hypot(e.pos.x - anchorPos.x, e.pos.z - anchorPos.z);
              if (order === 'hold' && dAnchor > (pitched ? 24 : sol.isRanged ? 21 : 12.5)) continue;
              // Con 50 tropas, ir todas contra el enemigo más cercano al héroe las amontona: cada una pelea con el suyo.
              if (pitched && order !== 'hold' && dAnchor > (order === 'charge' ? 38 : 26)) continue;
              // La puerta y el castillo quedan para cuando no hay enemigos cerca.
              const scoreDist =
                (pitched
                  ? e.box
                    ? gapToBox(e.box, e.pos, sol.pos.x, sol.pos.z).gap
                    : Math.hypot(e.pos.x - sol.pos.x, e.pos.z - sol.pos.z)
                  : order === 'charge'
                    ? Math.min(dAnchor, Math.hypot(e.pos.x - sol.pos.x, e.pos.z - sol.pos.z))
                    : dAnchor) + (e.box ? 6 : 0);
              if (scoreDist < bestDist) {
                bestDist = scoreDist;
                target = e;
              }
            }

            if (target) {
              // Contra una puerta o un castillo cuenta la distancia a la pared, no al centro.
              const face = target.box ? gapToBox(target.box, target.pos, sol.pos.x, sol.pos.z) : null;
              const dx = (face?.x ?? target.pos.x) - sol.pos.x;
              const dz = (face?.z ?? target.pos.z) - sol.pos.z;
              const dist = Math.hypot(dx, dz);
              sol.mesh.rotation.y = Math.atan2(dx, dz);
              const stopDist = sol.attackRange + (target.box ? 1.4 : target.radius * 0.55);
              const moveMult = order === 'charge' ? 1.18 : 1.0;
              // Con la muralla en medio no basta estar cerca: hay que entrar por la brecha.
              const blocked = pitched && Boolean(this.fortressCover?.covered(target, sol.pos.x, sol.pos.z));
              if (dist > stopDist || blocked) {
                const step = Math.min(blocked ? Infinity : dist - stopDist * 0.85, sol.speed * moveMult * dt);
                const way = this.wallWaypoint(sol.pos, face?.x ?? target.pos.x, face?.z ?? target.pos.z, currentLocationKey);
                const wx = way.x - sol.pos.x;
                const wz = way.z - sol.pos.z;
                const wd = Math.hypot(wx, wz) || 1;
                sol.mesh.rotation.y = Math.atan2(wx, wz);
                sol.pos.x += (wx / wd) * step;
                sol.pos.z += (wz / wd) * step;
                const clamped = clampPos(sol.pos.x, sol.pos.z, 0.65);
                sol.pos.x = clamped.x;
                sol.pos.z = clamped.z;
                sol.pos.y = getGroundY(sol.pos.x, sol.pos.z);
                const bounceSpeed =
                  sol.unitType === 'war_dog' || sol.unitType === 'scout_rider' || sol.unitType === 'heavy_knight'
                    ? 14
                    : sol.unitType === 'mobile_ballista'
                      ? 6
                      : 10.5;
                const bounceAmp = sol.unitType === 'mobile_ballista' ? 0.04 : 0.14;
                sol.mesh.position.set(sol.pos.x, sol.pos.y + Math.abs(Math.sin(elapsed * bounceSpeed)) * bounceAmp, sol.pos.z);
              } else if (sol.attackCooldown <= 0) {
                performUnitAttack(target);
              }
              if (pitched) this.keepApart(sol, marchers, dt, getGroundY, clampPos);
            } else {
              // Hold neat formation around Hero (follow/charge) or around 3D Hold Banner (hold)
              const ring = Math.floor((globalExpIdx - 1) / 6);
              const angle = globalExpIdx * 1.12 + ring * 0.6;
              const baseR = order === 'hold' ? (sol.isRanged ? 2.4 : 3.4) : sol.isRanged ? 5.0 : 3.4;
              const desiredRadius = baseR + ring * 1.6;
              const slot = rankSlots?.get(sol.id);
              const post = slot
                ? slotPosition(rankGuide, slot)
                : { x: anchorPos.x + Math.cos(angle) * desiredRadius, z: anchorPos.z + Math.sin(angle) * desiredRadius };
              const way = this.wallWaypoint(sol.pos, post.x, post.z, currentLocationKey);
              const dx = way.x - sol.pos.x;
              const dz = way.z - sol.pos.z;
              const dist = Math.hypot(dx, dz);
              if (dist > 0.75) {
                sol.mesh.rotation.y = Math.atan2(dx, dz);
                const catchUpSpeed = dist > 9 ? Math.max(sol.speed * 1.45, 13.5) : sol.speed;
                const step = Math.min(dist, catchUpSpeed * dt);
                sol.pos.x += (dx / dist) * step;
                sol.pos.z += (dz / dist) * step;
                const clamped = clampPos(sol.pos.x, sol.pos.z, 0.65);
                sol.pos.x = clamped.x;
                sol.pos.z = clamped.z;
                sol.pos.y = getGroundY(sol.pos.x, sol.pos.z);
                sol.mesh.position.set(sol.pos.x, sol.pos.y + Math.abs(Math.sin(elapsed * 10.5)) * 0.12, sol.pos.z);
              } else {
                if (slot) sol.mesh.rotation.y = Math.atan2(rankGuide.dx, rankGuide.dz);
                sol.pos.y = getGroundY(sol.pos.x, sol.pos.z);
                sol.mesh.position.copy(sol.pos);
              }
            }
            continue;
          }

          // Garrison Troop (stays guarding village on Main Island)
          sol.locationKey = 'main';
          sol.mesh.visible = currentLocationKey === 'main';
          if (currentLocationKey !== 'main') continue;

          let target: ActiveEnemy | null = null;
          let bestDist = patrolRange;
          for (const e of mainEnemies) {
            if (!e.alive) continue;
            if (!sol.isRanged && e.isFlying) continue;
            const dHome = Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z);
            if (dHome < bestDist) {
              bestDist = dHome;
              target = e;
            }
          }
          target ??= this.castleAttacker(sol, mainEnemies);

          if (target) {
            const dist = Math.hypot(target.pos.x - sol.pos.x, target.pos.z - sol.pos.z);
            const way = aroundCastle(sol.pos, target.pos);
            const dx = way.x - sol.pos.x;
            const dz = way.z - sol.pos.z;
            sol.mesh.rotation.y = Math.atan2(dx, dz);
            const stopDist = sol.attackRange + target.radius * 0.55;
            if (dist > stopDist) {
              const step = Math.min(dist - stopDist * 0.85, sol.speed * 0.85 * dt);
              const wd = Math.hypot(dx, dz) || 1;
              sol.pos.x += (dx / wd) * step;
              sol.pos.z += (dz / wd) * step;
              sol.pos.y = groundHeightAt(sol.pos.x, sol.pos.z, this.biomeId);
              sol.mesh.position.set(sol.pos.x, sol.pos.y + Math.abs(Math.sin(elapsed * 10)) * 0.12, sol.pos.z);
            } else if (sol.attackCooldown <= 0) {
              performUnitAttack(target);
            }
          } else {
            sol.patrolAngle += dt * 0.7;
            const tx = sol.homePos.x + Math.cos(sol.patrolAngle) * 1.25;
            const tz = sol.homePos.z + Math.sin(sol.patrolAngle) * 1.25;
            const dx = tx - sol.pos.x;
            const dz = tz - sol.pos.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.25) {
              sol.mesh.rotation.y = Math.atan2(dx, dz);
              const step = Math.min(dist, 4.8 * dt);
              sol.pos.x += (dx / dist) * step;
              sol.pos.z += (dz / dist) * step;
              sol.pos.y = groundHeightAt(sol.pos.x, sol.pos.z, this.biomeId);
            }
            sol.mesh.position.copy(sol.pos);
          }
        }
      }
    }
  }

  // Con ataques desde cualquier lado, quien no tiene enemigos en su puesto acude a los que rodean el castillo.
  private castleAttacker(sol: AlliedSoldier, enemies: ActiveEnemy[]): ActiveEnemy | null {
    const walls = this.wall.hasWall() ? this.wall.segments : null;
    let best: ActiveEnemy | null = null;
    let bestDist = Infinity;
    for (const e of enemies) {
      if (!e.alive || (!sol.isRanged && e.isFlying) || Math.hypot(e.pos.x, e.pos.z) > CASTLE_ALARM_RADIUS) continue;
      if (walls && !isPointInsideWall(e.pos, walls)) continue;
      const d = Math.hypot(e.pos.x - sol.pos.x, e.pos.z - sol.pos.z);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  // Reparte a las tropas de la isla principal: las de distancia a los puestos del adarve y el resto tras la puerta.
  private planWallDefense(dt: number, mainEnemies: ActiveEnemy[], combat: CombatAndFX): void {
    const troops = this.getAllAliveSoldiers().filter((s) => s.locationKey === 'main' && this.defendsWall(s));
    const segments = this.wall.segments;

    // Si cae el tramo de una tropa, baja herida con la mitad de la vida que tenía.
    for (const s of troops) {
      if (!s.onWall || !s.wallPost) continue;
      const seg = segments[s.wallPost.segmentIndex];
      if (seg && seg.hp > 0) continue;
      s.hp = hpAfterWallFall(s.hp);
      this.dismountWall(s);
      s.wallPost = null;
      combat.spawnBurst(s.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x9ca3af, 10, 5, 0.7, 0.4);
      this.wallPlanTimer = 0;
    }

    this.wallPlanTimer -= dt;
    const climbers = troops.filter((s) => canMountWall(s.unitType));
    const key = `${troops.length}|${climbers.length}|${segments.filter((s) => s.hp > 0).length}|${this.wall.level}|${this.wall.turrets.map((t) => t.segmentIndex).join(',')}`;
    if (key === this.wallPlanKey && this.wallPlanTimer > 0) return;
    this.wallPlanKey = key;
    this.wallPlanTimer = WALL_REPLAN_SECONDS;

    const blocked = new Set<number>();
    for (const t of this.wall.turrets) if (t.segmentIndex !== null) blocked.add(t.segmentIndex);
    const threat = threatPoint(
      mainEnemies.filter((e) => !e.structure).map((e) => ({ x: e.pos.x, z: e.pos.z })),
      this.wallThreatPortals,
    );
    const free = planWallPosts(segments, blocked, threat, Math.min(wallRangedCap(this.wall.level), climbers.length));

    // Quien ya tiene un puesto que sigue en el plan lo conserva; los demás toman el libre más cercano.
    const waiting: AlliedSoldier[] = [];
    for (const s of climbers) {
      const k = s.wallPost ? free.findIndex((p) => samePost(p, s.wallPost as WallPost)) : -1;
      if (k >= 0) {
        s.wallPost = free.splice(k, 1)[0];
      } else {
        waiting.push(s);
      }
    }
    for (const s of waiting) {
      if (s.onWall) this.dismountWall(s);
      s.wallPost = null;
      if (free.length === 0) continue;
      let best = 0;
      let bestD = Infinity;
      free.forEach((p, i) => {
        const d = Math.hypot(p.foot.x - s.pos.x, p.foot.z - s.pos.z);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      s.wallPost = free.splice(best, 1)[0];
    }

    const ground = troops.filter((s) => !s.wallPost);
    const rally = gateRallyPoints(segments, ground.length);
    ground.forEach((s, i) => {
      s.wallRally = rally[i] ?? null;
    });
    for (const s of troops) if (s.wallPost) s.wallRally = null;
  }

  private updateWallDefender(
    sol: AlliedSoldier,
    dt: number,
    elapsed: number,
    mainEnemies: ActiveEnemy[],
    getGroundY: (x: number, z: number) => number,
    clampPos: (x: number, z: number, pad: number) => Vec2,
    attack: (target: ActiveEnemy) => void,
  ): void {
    const post = sol.wallPost;
    if (post && sol.onWall) {
      // Arriba: dispara sin moverse, con el alcance extra de la altura.
      sol.pos.set(post.pos.x, getGroundY(post.pos.x, post.pos.z) + wallHeight(this.wall.level), post.pos.z);
      sol.mesh.position.copy(sol.pos);
      const target = this.findNearestEnemy(sol.pos, sol.attackRange * WALL_TURRET_RANGE_BONUS, mainEnemies);
      if (target) {
        sol.mesh.rotation.y = Math.atan2(target.pos.x - sol.pos.x, target.pos.z - sol.pos.z);
        if (sol.attackCooldown <= 0) attack(target);
      }
      return;
    }
    if (post) {
      if (this.walkInsideWall(sol, post.foot, dt, elapsed, getGroundY, clampPos)) {
        sol.onWall = true;
        sol.pos.set(post.pos.x, getGroundY(post.pos.x, post.pos.z) + wallHeight(this.wall.level), post.pos.z);
        sol.mesh.position.copy(sol.pos);
      }
      return;
    }

    // En el suelo tras la puerta: pelean con lo que se acerque a su lugar, sin alejarse.
    const anchor = sol.wallRally ?? { x: sol.pos.x, z: sol.pos.z };
    let target: ActiveEnemy | null = null;
    let bestDist = sol.isRanged ? 20 : 12;
    for (const e of mainEnemies) {
      if (!e.alive || (!sol.isRanged && e.isFlying)) continue;
      const d = Math.hypot(e.pos.x - anchor.x, e.pos.z - anchor.z);
      if (d < bestDist) {
        bestDist = d;
        target = e;
      }
    }
    if (!target) {
      this.walkInsideWall(sol, anchor, dt, elapsed, getGroundY, clampPos);
      return;
    }
    const dx = target.pos.x - sol.pos.x;
    const dz = target.pos.z - sol.pos.z;
    const dist = Math.hypot(dx, dz);
    sol.mesh.rotation.y = Math.atan2(dx, dz);
    const stopDist = sol.attackRange + target.radius * 0.55;
    if (dist > stopDist) {
      const step = Math.min(dist - stopDist * 0.85, sol.speed * dt);
      this.stepSoldier(sol, (dx / dist) * step, (dz / dist) * step, elapsed, getGroundY, clampPos);
    } else if (sol.attackCooldown <= 0) {
      attack(target);
    }
  }

  // Camina hacia un punto cruzando la muralla por una abertura si hace falta. Devuelve true al llegar.
  private walkInsideWall(
    sol: AlliedSoldier,
    goal: Vec2,
    dt: number,
    elapsed: number,
    getGroundY: (x: number, z: number) => number,
    clampPos: (x: number, z: number, pad: number) => Vec2,
  ): boolean {
    const dest = this.farStep(sol.pos, goal) ?? nextStepAcrossWall(sol.pos, goal, this.wall.segments);
    const dx = dest.x - sol.pos.x;
    const dz = dest.z - sol.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.6) {
      sol.pos.y = getGroundY(sol.pos.x, sol.pos.z);
      sol.mesh.position.copy(sol.pos);
      return dest === goal;
    }
    sol.mesh.rotation.y = Math.atan2(dx, dz);
    const speed = dist > 9 ? Math.max(sol.speed * 1.45, 13.5) : sol.speed;
    const step = Math.min(dist, speed * dt);
    this.stepSoldier(sol, (dx / dist) * step, (dz / dist) * step, elapsed, getGroundY, clampPos);
    return false;
  }

  private stepSoldier(
    sol: AlliedSoldier,
    mx: number,
    mz: number,
    elapsed: number,
    getGroundY: (x: number, z: number) => number,
    clampPos: (x: number, z: number, pad: number) => Vec2,
  ): void {
    const clamped = clampPos(sol.pos.x + mx, sol.pos.z + mz, 0.65);
    sol.pos.x = clamped.x;
    sol.pos.z = clamped.z;
    sol.pos.y = getGroundY(sol.pos.x, sol.pos.z);
    sol.mesh.position.set(sol.pos.x, sol.pos.y + Math.abs(Math.sin(elapsed * 10.5)) * 0.12, sol.pos.z);
  }

  // Punto al que camina una tropa para llegar a (x, z) sin quedarse pegada a la muralla.
  private wallWaypoint(from: THREE.Vector3, x: number, z: number, locationKey: string): Vec2 {
    if (locationKey !== 'main') return { x, z };
    const goal = this.farStep(from, { x, z }) ?? (this.fortressPass ? this.fortressPass(from, { x, z }) : { x, z });
    if (!this.wall.hasWall()) return goal;
    return nextStepAcrossWall(from, goal, this.wall.segments);
  }

  // Tramos largos de la batalla final: por la ruta, para no quedarse contra el agua, la lava o la fortaleza.
  private farStep(from: Vec2, goal: Vec2): Vec2 | null {
    const route = this.marchRoute;
    if (!route || Math.hypot(goal.x - from.x, goal.z - from.z) < 60) return null;
    const here = progressAlongPath(route, from.x, from.z);
    const there = progressAlongPath(route, goal.x, goal.z);
    if (Math.abs(there - here) < 30) return null;
    // Al salir, la meta es el primer punto del camino que ya está fuera de la muralla propia: así buscan la puerta.
    const walls = this.wall.hasWall() ? this.wall.segments : null;
    const goingOut = walls !== null && !isPointInsideWall(goal, walls);
    const clear = (s: number) => {
      let at = pointAlongPath(route, s);
      for (let k = s; goingOut && walls && k < there && isPointInsideWall(at, walls); ) {
        k += 4;
        at = pointAlongPath(route, k + 4);
      }
      return { x: at.x, z: at.z };
    };
    if (walls && goingOut && isPointInsideWall(from, walls)) return clear(here);
    const near = clear(here);
    if (Math.hypot(near.x - from.x, near.z - from.z) > 14) return near;
    const next = clear(here + Math.sign(there - here) * 9);
    return { x: next.x, z: next.z };
  }

  // En plena batalla cada tropa guarda su espacio en vez de encimarse con las demás.
  private keepApart(
    sol: AlliedSoldier,
    others: AlliedSoldier[],
    dt: number,
    getGroundY: (x: number, z: number) => number,
    clampPos: (x: number, z: number, pad: number) => Vec2,
  ): void {
    let px = 0;
    let pz = 0;
    for (const o of others) {
      if (o === sol || !o.alive) continue;
      const dx = sol.pos.x - o.pos.x;
      const dz = sol.pos.z - o.pos.z;
      const d = Math.hypot(dx, dz);
      if (d >= 1.6) continue;
      // Si están en el mismo punto exacto, cada una sale por su lado.
      const a = sol.patrolAngle;
      px += (d > 0.01 ? dx / d : Math.cos(a)) * (1.6 - d);
      pz += (d > 0.01 ? dz / d : Math.sin(a)) * (1.6 - d);
    }
    const push = Math.hypot(px, pz);
    if (push < 0.05) return;
    const step = Math.min(push, 4 * dt);
    const p = clampPos(sol.pos.x + (px / push) * step, sol.pos.z + (pz / push) * step, 0.65);
    sol.pos.set(p.x, getGroundY(p.x, p.z), p.z);
    sol.mesh.position.x = p.x;
    sol.mesh.position.z = p.z;
  }

  private defendsWall(sol: AlliedSoldier): boolean {
    return this.squadOrder === 'wall' || !sol.isExpedition;
  }

  // Baja del adarve al pie de su puesto, por dentro.
  private dismountWall(sol: AlliedSoldier): void {
    if (sol.onWall && sol.wallPost) {
      const { x, z } = sol.wallPost.foot;
      sol.pos.set(x, groundHeightAt(x, z, this.biomeId), z);
      sol.mesh.position.copy(sol.pos);
    }
    sol.onWall = false;
  }

  private releaseWallDefenders(): void {
    for (const s of this.getAllAliveSoldiers()) {
      if (this.garrisonOnWall && !s.isExpedition) continue;
      this.dismountWall(s);
      s.wallPost = null;
      s.wallRally = null;
    }
    this.wallPlanKey = '';
  }

  public damageSoldier(sol: AlliedSoldier, amount: number, combat: CombatAndFX, fromRanged = false, attacker?: EnemyType): void {
    if (!sol.alive) return;
    let { amount: finalDmg, blocked } = computeAllyIncomingDamage(amount, sol.unitType, fromRanged, attacker);
    if (fromRanged && this.phase4Mods.allyRangedBlockBonus > 0) {
      finalDmg = Math.max(1, Math.round(finalDmg * (1 - this.phase4Mods.allyRangedBlockBonus)));
      blocked = true;
    }
    if (blocked) {
      combat.spawnBurst(sol.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x93c5fd, 5, 4, 0.5, 0.22);
    }
    sol.hp -= finalDmg;
    if (sol.hp <= 0) {
      sol.alive = false;
      sol.mesh.visible = false;
      combat.spawnBurst(sol.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x60a5fa, 12, 5.5, 0.8, 0.45);
      this.syncExpeditionFlags(sol.locationKey);
    }
  }

  // Disparo de una torre de defensa (arqueros, balista, brasero, cañón o hielo). Lo usan las torres sobre
  // cimiento y los torreones de la muralla; rangeBonus es el alcance extra (los torreones ganan por la altura).
  private fireTower(
    tower: TowerShooter,
    dt: number,
    mainEnemies: ActiveEnemy[],
    siegeDmgMult: number,
    siegeRangeMult: number,
    combat: CombatAndFX,
    audio: AudioManager,
    onEnemyHit: EnemyHitCallback,
    rangeBonus = 1,
  ): void {
    tower.fireCooldown = Math.max(0, tower.fireCooldown - dt);
    const stats = BUILDINGS[tower.buildingType].levels[tower.level - 1];
    const range = (stats.range ?? 20) * siegeRangeMult * this.phase4Mods.towerRangeMult * rangeBonus;

    if (tower.fireCooldown <= 0 && mainEnemies.length > 0) {
      const target = this.findNearestEnemy(tower.pos, range, mainEnemies);
      if (target) {
        tower.fireCooldown = 1 / (stats.fireRate ?? 1);
        const magicBoost = tower.buildingType === 'brazier_tower' ? this.phase4Mods.magicDamageMult : 1;
        const dmg = Math.round((stats.damage ?? 18) * siegeDmgMult * this.phase4Mods.towerDamageMult * magicBoost);
        const startY = tower.pos.y + (tower.buildingType === 'archer' ? 4.4 + tower.level * 0.7 : 3.4 + tower.level * 0.55);
        const start = new THREE.Vector3(tower.pos.x, startY, tower.pos.z);
        const aimPos = target.pos.clone();
        aimPos.y += target.isFlying ? 2.6 : 1.1;

        if ((tower.buildingType === 'cannon' || tower.buildingType === 'ballista_tower') && tower.animPart) {
          tower.animPart.rotation.y = Math.atan2(target.pos.x - tower.pos.x, target.pos.z - tower.pos.z);
        }

        if (tower.buildingType === 'archer') {
          audio.playBowShot();
          combat.spawnProjectile({
            kind: 'arrow',
            start,
            targetPos: aimPos,
            speed: 38,
            arcHeight: 1.4,
            damage: dmg,
            onImpact: (pos) => {
              combat.spawnBurst(pos, 0xfef08a, 5, 4.5, 0.55, 0.28);
              if (target.alive) onEnemyHit(target, dmg, false, undefined, undefined, 'ranged');
            },
          });
        } else if (tower.buildingType === 'ballista_tower') {
          audio.playBowShot();
          const isHeavyTarget = target.isBoss || target.type === 'brute' || target.type === 'shieldbearer';
          const boltDmg = isHeavyTarget ? Math.round(dmg * 1.4) : dmg;
          combat.spawnProjectile({
            kind: 'arrow',
            start,
            targetPos: aimPos,
            speed: 48,
            arcHeight: 0.45,
            damage: boltDmg,
            onImpact: (pos) => {
              combat.spawnBurst(pos, 0xfbbf24, 10, 6.8, 0.85, 0.34);
              if (target.alive) onEnemyHit(target, boltDmg, isHeavyTarget, undefined, undefined, 'siege');
            },
          });
        } else if (tower.buildingType === 'brazier_tower') {
          audio.playArcaneCast();
          const splash = stats.splashRadius ?? 4.6;
          combat.spawnProjectile({
            kind: 'fireBomb',
            start,
            targetPos: aimPos,
            speed: 22,
            arcHeight: 4.5,
            damage: dmg,
            splashRadius: splash,
            onImpact: (impactPos) => {
              combat.spawnBurst(impactPos, 0xf97316, 18, 8.2, 1.15, 0.5);
              for (const e of mainEnemies) {
                if (!e.alive) continue;
                if (Math.hypot(e.pos.x - impactPos.x, e.pos.z - impactPos.z) <= splash) {
                  onEnemyHit(e, dmg, false, undefined, undefined, 'magic');
                }
              }
            },
          });
        } else if (tower.buildingType === 'cannon') {
          audio.playCannonBoom();
          const splash = stats.splashRadius ?? 5.0;
          combat.spawnProjectile({
            kind: 'cannonball',
            start,
            targetPos: aimPos,
            speed: 19,
            arcHeight: 5.8,
            damage: dmg,
            splashRadius: splash,
            onImpact: (impactPos) => {
              combat.spawnBurst(impactPos, 0xff7b29, 20, 9.0, 1.25, 0.55);
              combat.addShake(0.24);
              for (const e of mainEnemies) {
                if (!e.alive) continue;
                if (Math.hypot(e.pos.x - impactPos.x, e.pos.z - impactPos.z) <= splash) {
                  onEnemyHit(e, dmg, false, undefined, undefined, 'siege');
                }
              }
            },
          });
        } else if (tower.buildingType === 'ice') {
          audio.playIceBeam();
          const splash = stats.splashRadius ?? 5.2;
          const slowFactor = stats.slowFactor ?? 0.55;
          const slowDuration = stats.slowDuration ?? 3.0;
          combat.spawnProjectile({
            kind: 'iceShard',
            start,
            targetPos: aimPos,
            speed: 28,
            arcHeight: 1.0,
            damage: dmg,
            splashRadius: splash,
            onImpact: (impactPos) => {
              combat.spawnBurst(impactPos, 0x67e8f9, 16, 7.0, 1.0, 0.5, 6);
              for (const e of mainEnemies) {
                if (!e.alive) continue;
                if (Math.hypot(e.pos.x - impactPos.x, e.pos.z - impactPos.z) <= splash) {
                  onEnemyHit(e, dmg, false, slowFactor, slowDuration, 'magic');
                }
              }
            },
          });
        }
      }
    }
  }

  private findNearestEnemy(origin: THREE.Vector3, maxRange: number, enemies: ActiveEnemy[]): ActiveEnemy | null {
    let best: ActiveEnemy | null = null;
    let bestDist = maxRange;
    for (const e of enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - origin.x, e.pos.z - origin.z);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  // Libera la geometría de la tropa que se va; los materiales comparten programa y se dejan.
  private removeSoldierModel(s: AlliedSoldier): void {
    this.soldiersRoot.remove(s.mesh);
    s.mesh.traverse((obj) => (obj as THREE.Mesh).geometry?.dispose());
  }

  public dispose(): void {
    const disposeGroup = (group: THREE.Group) => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    };
    disposeGroup(this.root);
    disposeGroup(this.soldiersRoot);
  }
}
