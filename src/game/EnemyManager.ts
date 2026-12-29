// ============================================================================
// BASTIÓN DEL ALBA — EnemyManager & WaveSystem
// Difficulty-Scaled Night Hordes, Bosses, Location-Scoped Cave & Boat Island
// Guardians with Strict Leash Radius (Never Chase Hero Back to Castle!)
// ============================================================================

import * as THREE from 'three';
import {
  ARMY,
  buildFormation,
  createArmy,
  departureDelays,
  hurryFactors,
  pathLength,
  pointAlongPath,
  progressAlongPath,
  slotPosition,
  type NightArmy,
} from './ArmyFormation';
import type { AudioManager } from './AudioManager';
import { hunterMultiplier } from './Matchups';
import type { AlliedSoldier, BuildingSystem, FoundationSlot } from './BuildingSystem';
import type { CombatAndFX } from './CombatAndFX';
import { BUILDINGS, DIFFICULTIES, ENEMIES } from './config';
import { FINAL_BATTLE, structureDamage, type StructureKind } from './FinalBattle';
import { WALL_TOP, battlementPost, courtyardPost, fortressStep, gateNormal, isInsideFortress, wallBetween } from './FortressArchers';
import { createEnemyModel, createStructureRig, type EnemyModelRig } from './ProceduralModels';
import {
  BOSS_LEAP,
  applyEnemyDamageMitigation,
  clampLeapLanding,
  computeBossPhase,
  predictLeapTarget,
  getChestCycleScaling,
  getDistanceDangerMultiplier,
  getFastMarchMultiplier,
  getGuardianPursuitRanges,
  getCampaignEnemyScale,
  getInfiniteEnemyScale,
  groundHeightAt,
  remoteIslandGroundHeight,
  shouldBossLeap,
  shouldShowWildBossBar,
} from './rules';
import type {
  BiomeId,
  BiomeMapLayout,
  BoatIslandLayout,
  CaveEntranceLayout,
  DifficultyId,
  EnemyDamageSource,
  EnemyType,
  FortressLayout,
  OuterZoneLayout,
  Vec2,
  WaveDefinition,
} from './types';
import { WALL_HALF_THICKNESS, closestPointOnSegment, findBlockingSegment, nearestWallGap } from './WallPlan';
import { canEnemyReach } from './WallGarrison';
import type { WallSegmentState } from './WallSystem';
import type { WorldPortal } from './WorldGenerator';

export interface ActiveEnemy {
  id: number;
  type: EnemyType;
  name: string;
  locationKey: string; // 'main' | caveId | islandId
  isBoss: boolean;
  isFlying: boolean;
  isWildGuardian: boolean;
  // Número de guardián por orden de aparición; -1 si no es un guardián del mapa.
  guardianIndex: number;
  leashRadius: number;
  homePos: THREE.Vector3;
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  speed: number;
  baseSpeed: number;
  damage: number;
  baseDamage: number;
  attackRange: number;
  attackCooldown: number;
  attackTimer: number;
  goldReward: number;
  radius: number;
  alive: boolean;
  dyingTimer: number;
  flashTimer: number;
  slowTimer: number;
  slowFactor: number;
  knockbackVel: THREE.Vector3;
  waypoints: Vec2[];
  waypointIndex: number;
  // Ejército de la noche y su número en la formación; sin ejército camina por su cuenta.
  army: NightArmy | null;
  armyKey: number;
  formed: boolean;
  // Batalla final: puerta, castillo o arquero de la muralla (no se mueven); grueso del ejército; en retirada; cuida el patio.
  structure: StructureKind | null;
  structureIndex: number;
  box: { hx: number; hz: number } | null;
  mainForce: boolean;
  retreating: boolean;
  guard: boolean;
  reserve: boolean;
  // Subido a la muralla de su fortaleza: solo le llegan las flechas y la magia.
  onBattlement: boolean;
  rig: EnemyModelRig;
  walkCycle: number;
  // Role AI state
  healCooldown: number;
  strafeDir: number;
  provokedTimer: number;
  timeSinceDamaged: number;
  // 3-Phase Boss specials
  bossPhase: 1 | 2 | 3;
  bossStompCooldown: number;
  bossVolleyCooldown: number;
  bossSummonedMinions: boolean;
  bossTelegraphing: boolean;
  bossLeapCooldown: number;
  bossLeap: BossLeapState | null;
  // Swamp Lake Water-Emerge Ambush animation
  emergeTimer: number;
  emergeDuration: number;
  isLakeAmbusher: boolean;
}

interface BossLeapState {
  stage: 'windup' | 'air';
  timer: number;
  from: Vec2;
  to: Vec2;
}

interface PendingSpawn {
  type: EnemyType;
  portalIndex: number;
  spawnAt: number;
  key: number;
  mainForce: boolean;
}

type NightTarget = {
  kind: 'castle' | 'building' | 'soldier' | 'hero';
  pos: THREE.Vector3;
  extraRadius: number;
  building?: FoundationSlot;
  soldier?: AlliedSoldier;
};

// Radio en el que un enemigo frenado por la muralla busca un hueco antes de ponerse a romperla.
const WALL_GAP_SEARCH_RADIUS = 35;

export interface HeroDamageInterface {
  pos: THREE.Vector3;
  isAlive: () => boolean;
  takeDamage: (amount: number) => void;
}

const _flashColor = new THREE.Color(0xffffff);
const _blackColor = new THREE.Color(0x000000);
const _iceTint = new THREE.Color(0x7ee8ff);
const _rageColor = new THREE.Color(0xff2b3a);

// Una bomba golpea como mucho a las 6 tropas más cercanas, para que un ejército grande no caiga de un solo tiro.
export function troopsInBlast<T extends { alive: boolean; pos: Vec2 }>(troops: T[], at: Vec2, radius: number, max = 6): T[] {
  const dist = (s: T) => Math.hypot(s.pos.x - at.x, s.pos.z - at.z);
  const hit = troops.filter((s) => s.alive && dist(s) <= radius);
  return hit.length <= max ? hit : hit.sort((a, b) => dist(a) - dist(b)).slice(0, max);
}

export class EnemyManager {
  public root = new THREE.Group();
  public enemies: ActiveEnemy[] = [];

  private biomeId: BiomeId;
  private difficulty: DifficultyId;
  private portals: WorldPortal[];
  private spawnQueue: PendingSpawn[] = [];
  private waveElapsed = 0;
  private armies = new Map<number, NightArmy>();
  // Los frentes se esperan para llegar juntos, salvo que el jugador ataque a uno.
  private frontsAlerted = false;
  private finalBattle = false;
  // Aviso cuando un ejército termina de formarse y empieza a avanzar.
  public onArmyAdvance: (() => void) | null = null;
  // Fortaleza durante la batalla final: puertas (locales) y cuáles ya cayeron.
  private fortress: { layout: FortressLayout; gates: Vec2[]; open: Vec2[] } | null = null;
  // Puerta cerrada que ataca el jugador y el puesto de cada refugiado para defenderla.
  private siegedGate: Vec2 | null = null;
  private siegePosts = new Map<number, { climb: boolean; index: number }>();
  // Metros de la ruta donde arranca el grueso del ejército; sin valor, sale del patio.
  private departure: { at: number | null; ranks: Map<number, number> } | null = null;
  private nextEnemyId = 1;
  private guardianCount = 0;
  private waveScale = 1;
  public weatherSpeedMult = 1;
  public weatherDamageMult = 1;
  public nextWaveHpMult = 1;
  // Velocidad del héroe medida entre fotogramas; los saltos de los jefes la usan para apuntar.
  private heroVel: Vec2 = { x: 0, z: 0 };
  private lastHeroPos: Vec2 | null = null;

  constructor(biomeId: BiomeId, portals: WorldPortal[], difficulty: DifficultyId) {
    this.biomeId = biomeId;
    this.portals = portals;
    this.difficulty = difficulty;
  }

  public spawnWildGuardians(outerZones: OuterZoneLayout[], cycleMult = 1): void {
    for (const z of outerZones) {
      for (const g of z.guardians) {
        const y = groundHeightAt(g.pos.x, g.pos.z, this.biomeId);
        const distMult = getDistanceDangerMultiplier(g.pos.x, g.pos.z, 'main', this.biomeId);
        const e = this.spawnEnemyAt(
          g.type,
          g.pos.x,
          y,
          g.pos.z,
          [],
          true,
          g.scaleMult * distMult * cycleMult,
          'main',
          z.tier === 'boss' ? 26 : 21,
          g.customName,
        );
        e.guardianIndex = this.guardianCount++;
      }
    }
  }

  public spawnCaveGuardians(caves: CaveEntranceLayout[], cycleMult = 1): void {
    for (const cave of caves) {
      for (const g of cave.monsters) {
        const e = this.spawnEnemyAt(
          g.type,
          g.localPos.x,
          0,
          g.localPos.z,
          [],
          true,
          g.scaleMult * cycleMult,
          cave.id,
          g.leashRadius ?? cave.roomRadius - 2.5,
          g.customName,
        );
        e.guardianIndex = this.guardianCount++;
        e.rig.root.visible = false;
      }
    }
  }

  public spawnBoatIslandGuardians(islands: BoatIslandLayout[], cycleMult = 1): void {
    for (const isl of islands) {
      for (const g of isl.guardians) {
        const wx = isl.center.x + g.localPos.x;
        const wz = isl.center.z + g.localPos.z;
        const wy = remoteIslandGroundHeight(g.localPos.x, g.localPos.z, isl.radius);
        const e = this.spawnEnemyAt(
          g.type,
          wx,
          wy,
          wz,
          [],
          true,
          g.scaleMult * cycleMult,
          isl.id,
          g.leashRadius ?? 19,
          g.customName,
        );
        e.guardianIndex = this.guardianCount++;
        e.rig.root.visible = false;
      }
      // Also spawn guardians inside every cave located on this Remote Island!
      if (isl.caves.length > 0) {
        this.spawnCaveGuardians(isl.caves, cycleMult);
      }
    }
  }

  /**
   * Every 3 Days: Respawns all wild, cave & remote-island guardians with scaled strength
   * so newly refilled chests are defended by tougher monsters!
   */
  public respawnGuardiansForCycle(
    layout: BiomeMapLayout,
    cycle: number,
    currentLocationKey: string,
  ): void {
    const { guardianScaleMult } = getChestCycleScaling(cycle);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].isWildGuardian) {
        this.removeModel(this.enemies[i]);
        this.enemies.splice(i, 1);
      }
    }
    this.guardianCount = 0;
    this.spawnWildGuardians(layout.outerZones, guardianScaleMult);
    this.spawnCaveGuardians(layout.caves, guardianScaleMult);
    this.spawnBoatIslandGuardians(layout.boatIslands, guardianScaleMult);
    this.setActiveLocation(currentLocationKey);
  }

  public deadGuardians(): number[] {
    const alive = new Set(this.enemies.filter((e) => e.alive).map((e) => e.guardianIndex));
    return Array.from({ length: this.guardianCount }, (_, i) => i).filter((i) => !alive.has(i));
  }

  // Vuelve a poner a los guardianes como estaban: con la fuerza del ciclo y sin los que ya habían muerto.
  public restoreGuardians(layout: BiomeMapLayout, cycle: number, dead: number[], currentLocationKey: string): void {
    this.respawnGuardiansForCycle(layout, cycle, currentLocationKey);
    const gone = new Set(dead);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (!gone.has(this.enemies[i].guardianIndex)) continue;
      this.removeModel(this.enemies[i]);
      this.enemies.splice(i, 1);
    }
  }

  /**
   * Clears night horde enemies and pending spawns (used on Day Checkpoint Retry).
   */
  public clearNightEnemies(): void {
    this.spawnQueue = [];
    this.armies.clear();
    this.fortress = null;
    this.waveElapsed = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (!this.enemies[i].isWildGuardian) {
        this.removeModel(this.enemies[i]);
        this.enemies.splice(i, 1);
      }
    }
  }

  // Cuando el héroe deja una zona, sus guardianes vuelven de inmediato a su puesto con la vida completa,
  // para que no queden lejos de su puesto y crucen la aldea al volver.
  public resetGuardiansAtHome(locationKey: string): void {
    for (const e of this.enemies) {
      if (!e.alive || !e.isWildGuardian || e.locationKey !== locationKey) continue;
      e.pos.copy(e.homePos);
      e.knockbackVel.set(0, 0, 0);
      e.provokedTimer = 0;
      e.hp = e.maxHp;
      e.speed = e.baseSpeed;
      e.damage = e.baseDamage;
      if (e.isBoss) e.bossPhase = 1;
      e.bossLeap = null;
      e.bossLeapCooldown = BOSS_LEAP.firstCooldown;
      e.rig.root.position.copy(e.pos);
      this.updateEnemyHpBar(e);
    }
  }

  public setActiveLocation(locationKey: string): void {
    for (const e of this.enemies) {
      e.rig.root.visible = e.alive && e.locationKey === locationKey;
    }
  }

  public getLivingCountInLocation(locationKey: string): number {
    let n = 0;
    for (const e of this.enemies) {
      if (e.alive && e.locationKey === locationKey) n++;
    }
    return n;
  }

  /**
   * Provokes all living wild guardians near (x, z) in the given location so
   * ranged attacks or attempting to raid a chest immediately wakes the pack.
   */
  public alertGuardiansNear(
    locationKey: string,
    x: number,
    z: number,
    radius = 18,
    duration = 10,
  ): void {
    for (const ally of this.enemies) {
      if (!ally.alive || !ally.isWildGuardian || ally.locationKey !== locationKey) continue;
      if (Math.hypot(ally.pos.x - x, ally.pos.z - z) <= radius) {
        ally.provokedTimer = Math.max(ally.provokedTimer, duration);
      }
    }
  }

  public startWave(wave: WaveDefinition, isInfinite: boolean, finalBattle = false): void {
    this.spawnQueue = [];
    this.waveElapsed = 0;
    this.frontsAlerted = false;
    this.finalBattle = finalBattle;
    this.waveScale = isInfinite ? getInfiniteEnemyScale(wave.night, true) : getCampaignEnemyScale(this.biomeId, wave.night);

    let groupOffset = 0.6;
    for (const grp of wave.groups) {
      // En la batalla final el grueso ya espera formado en el campo, no sale en fila.
      const mainForce = finalBattle && grp.portalIndex === 0;
      for (let i = 0; i < grp.count; i++) {
        this.spawnQueue.push({
          type: grp.type,
          portalIndex: grp.portalIndex % this.portals.length,
          spawnAt: mainForce ? 0 : groupOffset + i * grp.delayBetween,
          key: this.spawnQueue.length,
          mainForce,
        });
      }
      if (!mainForce) groupOffset += 1.3;
    }
    this.spawnQueue.sort((a, b) => a.spawnAt - b.spawnAt);
    this.formArmies();
    this.departure = null;
    this.siegedGate = null;
  }

  // El grueso sale en columna por su ruta, donde el jugador no lo ve aparecer; si está cerca, sale por la puerta.
  private planDeparture(army: NightArmy, players: Vec2[]): void {
    const muster = pathLength(army.waypoints.slice(0, army.musterIndex + 1));
    let at: number | null = Math.max(20, muster - FINAL_BATTLE.departDistance);
    const seen = (s: number) => {
      const p = pointAlongPath(army.waypoints, s);
      return players.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < FINAL_BATTLE.departUnseen);
    };
    while (at !== null && seen(at)) at = at <= 20 ? null : Math.max(20, at - 10);
    const back = (key: number) => army.slots.get(key)?.back ?? 0;
    const main = this.spawnQueue.filter((s) => s.mainForce).sort((a, b) => back(a.key) - back(b.key));
    this.departure = { at, ranks: new Map(main.map((s, i) => [s.key, i])) };
    if (at !== null) return;
    main.forEach((s, i) => (s.spawnAt = this.waveElapsed + i * 0.2));
    this.spawnQueue.sort((a, b) => a.spawnAt - b.spawnAt);
  }

  // Un ejército por ruta con punto de reunión.
  private formArmies(): void {
    this.armies.clear();
    this.portals.forEach((portal, index) => {
      const units = this.spawnQueue.filter((s) => s.portalIndex === index);
      if (portal.musterIndex === undefined || units.length === 0) return;
      this.armies.set(index, createArmy(portal.waypoints, portal.musterIndex, units, DIFFICULTIES[this.difficulty].enemySpeedMult));
    });
    const fronts = [...this.armies.values()].filter((a) => this.waitsForOthers(a));
    hurryFactors(fronts).forEach((h, i) => (fronts[i].hurry = h));
  }

  // Todavía falta gente por salir de la fortaleza, o vuelve corriendo a ella.
  public isArmyLeaving(): boolean {
    if (this.spawnQueue.length > 0) return true;
    const f = this.fortress;
    if (!f) return false;
    return this.enemies.some(
      (e) =>
        e.alive &&
        !e.structure &&
        !e.guard &&
        (e.retreating ? isInsideFortress(f.layout, e.pos.x, e.pos.z, 30) : isInsideFortress(f.layout, e.pos.x, e.pos.z)),
    );
  }

  // Batalla final: la puerta, el castillo y los arqueros se pueden atacar, y una guardia espera en el patio.
  public setupFortress(
    layout: FortressLayout,
    gates: Vec2[],
    structures: Array<{ kind: StructureKind; index: number; name: string; pos: Vec2; y: number; box: { hx: number; hz: number } | null; maxHp: number }>,
    reserve: EnemyType[],
  ): void {
    this.fortress = { layout, gates, open: [] };
    for (const s of structures) {
      const e = this.spawnEnemyAt(s.kind === 'archer' ? 'crossbowman' : 'brute', s.pos.x, s.y, s.pos.z, [], false, 1, 'main', 0, s.name);
      this.removeModel(e);
      e.rig = createStructureRig(s.kind === 'archer' ? 2.7 : s.kind === 'gate' ? 6.5 : 13, s.kind === 'archer' ? 1 : 4);
      e.rig.root.position.copy(e.pos);
      this.root.add(e.rig.root);
      e.structure = s.kind;
      e.structureIndex = s.index;
      e.box = s.box;
      e.maxHp = s.maxHp;
      e.hp = s.maxHp;
      // A lo alto de la muralla solo llegan las flechas y la magia.
      e.isFlying = s.kind === 'archer';
      e.radius = s.kind === 'castle' ? 7 : s.kind === 'gate' ? 3 : 0.6;
      e.goldReward = s.kind === 'archer' ? 1 : 0;
    }
    reserve.forEach((type, i) => {
      const p = courtyardPost(layout, gates[0], i);
      const e = this.spawnEnemyAt(type, p.x, groundHeightAt(p.x, p.z, this.biomeId), p.z, this.portals[0].waypoints, false, this.waveScale, 'main', 999);
      e.guard = true;
      e.reserve = true;
    });
  }

  public openFortressGate(index: number): void {
    const f = this.fortress;
    if (!f?.gates[index] || f.open.includes(f.gates[index])) return;
    f.open.push(f.gates[index]);
    // Los de la muralla bajan a pelear; a quien estaba en el tramo caído la caída lo deja herido.
    const g = f.gates[index];
    for (const e of this.enemies) {
      if (!e.alive || !e.onBattlement) continue;
      if (Math.hypot(e.pos.x - f.layout.pos.x - g.x, e.pos.z - f.layout.pos.z - g.z) < FINAL_BATTLE.breachHalfWidth + 1.5) {
        e.hp = Math.max(1, Math.round(e.hp / 2));
        this.updateEnemyHpBar(e);
      }
      this.leaveBattlement(e);
    }
  }

  private leaveBattlement(e: ActiveEnemy): void {
    const f = this.fortress?.layout;
    if (!e.onBattlement || !f) return;
    e.onBattlement = false;
    // Al pie, por dentro.
    const dx = e.pos.x - f.pos.x;
    const dz = e.pos.z - f.pos.z;
    e.pos.x = f.pos.x + Math.max(3 - f.width / 2, Math.min(f.width / 2 - 3, dx));
    e.pos.z = f.pos.z + Math.max(3 - f.depth / 2, Math.min(f.depth / 2 - 3, dz));
    e.pos.y = groundHeightAt(e.pos.x, e.pos.z, this.biomeId);
  }

  // La muralla de la fortaleza lo cubre de un ataque hecho desde (x, z).
  public isCovered(e: ActiveEnemy, x: number, z: number): boolean {
    const f = this.fortress;
    if (!f || e.locationKey !== 'main' || e.isFlying || e.onBattlement || e.structure === 'gate' || e.structure === 'archer') return false;
    return wallBetween(f.layout, f.open, { x, z }, e.pos, FINAL_BATTLE.breachHalfWidth);
  }

  // Cayó alguna puerta: ya se puede entrar.
  public isFortressBreached(): boolean {
    return Boolean(this.fortress?.open.length);
  }

  public getStructures(kind: StructureKind): ActiveEnemy[] {
    return this.enemies.filter((e) => e.structure === kind);
  }

  // Quita una estructura sin contarla como baja (los arqueros que caen con su tramo de muralla).
  public removeStructure(e: ActiveEnemy): void {
    e.alive = false;
    e.dyingTimer = 0;
  }

  public mainForceCount(): number {
    let n = this.spawnQueue.filter((s) => s.mainForce).length;
    for (const e of this.enemies) if (e.alive && e.mainForce) n++;
    return n;
  }

  // El grueso del ejército corre a la fortaleza y deja una retaguardia frenando a quien persigue.
  // Los que ya están encima del castillo se quedan peleando.
  public orderRetreat(pursuer?: Vec2): number {
    this.spawnQueue = this.spawnQueue.filter((s) => !s.mainForce);
    const leaving = this.enemies.filter((e) => e.alive && e.mainForce && Math.hypot(e.pos.x, e.pos.z) >= 45);
    const from = pursuer ?? { x: 0, z: 0 };
    const rear = leaving
      .filter((e) => !e.isBoss && !e.isFlying && (ENEMIES[e.type].role === 'vanguard' || ENEMIES[e.type].role === 'melee'))
      .sort((a, b) => Math.hypot(a.pos.x - from.x, a.pos.z - from.z) - Math.hypot(b.pos.x - from.x, b.pos.z - from.z))
      .slice(0, Math.floor(leaving.length * FINAL_BATTLE.rearGuardShare));
    let fleeing = 0;
    for (const e of leaving) {
      if (rear.includes(e)) {
        e.army = null;
        continue;
      }
      e.retreating = true;
      e.army = null;
      e.bossLeap = null;
      fleeing++;
    }
    this.armies.delete(0);
    return fleeing;
  }

  // Los que se refugiaron salen otra vez, formados, si el jugador abandona el asedio. La reserva se queda.
  public orderSally(): number {
    const portal = this.portals[0];
    const units = this.enemies.filter((e) => e.alive && e.guard && !e.reserve);
    if (units.length === 0 || portal.musterIndex === undefined) return 0;
    const army = createArmy(
      portal.waypoints,
      portal.musterIndex,
      units.map((e) => ({ key: e.armyKey, type: e.type })),
      DIFFICULTIES[this.difficulty].enemySpeedMult,
    );
    this.armies.set(0, army);
    for (const e of units) {
      this.leaveBattlement(e);
      e.guard = false;
      e.army = army;
      e.formed = false;
      e.waypointIndex = 0;
    }
    return units.length;
  }

  public getRemainingNightEnemies(): number {
    let aliveNight = 0;
    for (const e of this.enemies) {
      if (e.alive && !e.isWildGuardian && !e.structure && e.locationKey === 'main') aliveNight++;
    }
    return aliveNight + this.spawnQueue.length;
  }

  public getActiveBoss(currentLocationKey = 'main', heroPos?: THREE.Vector3): ActiveEnemy | null {
    // 1. Night Horde Boss always has priority on main island
    for (const e of this.enemies) {
      if (e.alive && e.isBoss && !e.isWildGuardian && e.locationKey === currentLocationKey) return e;
    }
    // 2. Wild/Boss-Chest Guardian: ONLY visible while hero is actively nearby (<=28m if damaged, <=22m if untouched)
    let closestWildBoss: ActiveEnemy | null = null;
    let closestDist = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || !e.isBoss || !e.isWildGuardian || e.locationKey !== currentLocationKey) continue;
      if (!heroPos) continue;
      const dist = Math.hypot(heroPos.x - e.pos.x, heroPos.z - e.pos.z);
      if (shouldShowWildBossBar(dist, e.hp < e.maxHp) && dist < closestDist) {
        closestDist = dist;
        closestWildBoss = e;
      }
    }
    return closestWildBoss;
  }

  /**
   * Triggers a dramatic Swamp Lake Monster Ambush: 4–5 aquatic/marsh monsters physically
   * rise up out of the lake water around the Hero with splashes and danger telegraphs.
   */
  public spawnLakeAmbush(
    lakeX: number,
    lakeZ: number,
    waterY: number,
    heroX: number,
    heroZ: number,
    night: number,
    cycleMult: number,
    combat: CombatAndFX,
    audio: AudioManager,
  ): number {
    const roster: Array<{ type: EnemyType; customName?: string }> = [
      { type: 'berserker', customName: 'Acechador del Lago' },
      { type: 'skirmisher', customName: 'Lanzador Pantanoso' },
      { type: 'brute', customName: 'Bestia de las Profundidades' },
      { type: 'shaman', customName: 'Chamán de la Ciénaga' },
    ];
    if (night >= 3) {
      roster.push({ type: 'boss_golem', customName: 'Coloso del Lago' });
    } else {
      roster.push({ type: 'goblin', customName: 'Murloc del Pantano' });
    }

    const scaleMult = (0.95 + Math.max(0, night - 1) * 0.16) * cycleMult;
    const baseAngle = Math.random() * Math.PI * 2;

    roster.forEach((entry, idx) => {
      const a = baseAngle + (idx / roster.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const ringR = 6.8 + (idx % 2) * 2.2;
      // Bias spawn around hero while keeping every emerging monster inside the lake water!
      let sx = heroX + Math.cos(a) * ringR;
      let sz = heroZ + Math.sin(a) * ringR;
      const dFromLake = Math.hypot(sx - lakeX, sz - lakeZ);
      if (dFromLake > 15.5) {
        const s = 15.5 / dFromLake;
        sx = lakeX + (sx - lakeX) * s;
        sz = lakeZ + (sz - lakeZ) * s;
      }
      const sy = groundHeightAt(sx, sz, this.biomeId);

      const enemy = this.spawnEnemyAt(
        entry.type,
        sx,
        sy,
        sz,
        [],
        true,
        scaleMult,
        'main',
        26,
        entry.customName,
      );
      enemy.isLakeAmbusher = true;
      enemy.homePos.set(lakeX, sy, lakeZ);
      enemy.provokedTimer = 18;
      enemy.emergeDuration = 0.78 + idx * 0.08;
      enemy.emergeTimer = enemy.emergeDuration;
      enemy.rig.root.position.set(sx, sy - 2.6, sz);
      enemy.rig.root.rotation.y = Math.atan2(heroX - sx, heroZ - sz);

      // Splash geyser + expanding danger ripple on the water surface!
      const splashPos = new THREE.Vector3(sx, waterY + 0.12, sz);
      combat.spawnBurst(splashPos, 0x5eead4, 14, 7.2, 1.0, 0.58, 5);
      combat.spawnBurst(splashPos, 0xe0f2fe, 10, 5.8, 0.7, 0.45, 4);
      combat.spawnGroundRing(sx, waterY, sz, 3.6, 0x2dd4bf, 0.65, undefined, false);
    });

    // Center red danger telegraph ring & roar
    combat.spawnGroundRing(heroX, waterY + 0.02, heroZ, 11.0, 0xef4444, 0.8, undefined, true);
    audio.playBossStomp();
    return roster.length;
  }

  public hasAliveLakeAmbushers(): boolean {
    for (const e of this.enemies) {
      if (e.alive && e.isLakeAmbusher && e.locationKey === 'main') return true;
    }
    return false;
  }

  private spawnEnemyAt(
    type: EnemyType,
    x: number,
    y: number,
    z: number,
    waypoints: Vec2[],
    isWildGuardian: boolean,
    scaleMult: number,
    locationKey: string,
    leashRadius: number,
    customName?: string,
  ): ActiveEnemy {
    const cfg = ENEMIES[type];
    const diff = DIFFICULTIES[this.difficulty];
    const rig = createEnemyModel(type);
    rig.root.position.set(x, y, z);
    this.root.add(rig.root);

    const waveWeakMult = !isWildGuardian ? this.nextWaveHpMult : 1;
    const maxHp = Math.max(10, Math.round(cfg.maxHp * scaleMult * diff.enemyHpMult * waveWeakMult));
    const dmg = Math.round(cfg.damage * (1 + (scaleMult - 1) * 0.55) * diff.enemyDamageMult * this.weatherDamageMult);
    const speed = cfg.speed * diff.enemySpeedMult;
    const goldReward = Math.max(1, Math.round(cfg.goldReward * diff.killGoldMult));

    const enemy: ActiveEnemy = {
      id: this.nextEnemyId++,
      type,
      name: customName || cfg.name,
      locationKey,
      isBoss: cfg.isBoss,
      isFlying: cfg.isFlying,
      isWildGuardian,
      guardianIndex: -1,
      leashRadius,
      homePos: new THREE.Vector3(x, y, z),
      pos: new THREE.Vector3(x, y, z),
      hp: maxHp,
      maxHp,
      speed,
      baseSpeed: speed,
      damage: dmg,
      baseDamage: dmg,
      attackRange: cfg.attackRange,
      attackCooldown: cfg.attackCooldown,
      attackTimer: 0.35,
      goldReward,
      radius: cfg.radius,
      alive: true,
      dyingTimer: 0,
      flashTimer: 0,
      slowTimer: 0,
      slowFactor: 1,
      knockbackVel: new THREE.Vector3(),
      waypoints,
      waypointIndex: 1,
      army: null,
      armyKey: 0,
      formed: false,
      structure: null,
      structureIndex: 0,
      box: null,
      mainForce: false,
      retreating: false,
      guard: false,
      reserve: false,
      onBattlement: false,
      rig,
      walkCycle: Math.random() * Math.PI * 2,
      healCooldown: 2.6 + Math.random() * 1.4,
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      provokedTimer: 0,
      timeSinceDamaged: 99,
      bossPhase: 1,
      bossStompCooldown: 5.2,
      bossVolleyCooldown: 5.5,
      bossSummonedMinions: false,
      bossTelegraphing: false,
      bossLeapCooldown: BOSS_LEAP.firstCooldown,
      bossLeap: null,
      emergeTimer: 0,
      emergeDuration: 0,
      isLakeAmbusher: false,
    };

    this.enemies.push(enemy);
    return enemy;
  }

  private updateEnemyHpBar(enemy: ActiveEnemy): void {
    const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
    enemy.rig.hpBarBg.visible = ratio < 0.999 && enemy.alive;
    enemy.rig.hpBarFill.scale.x = Math.max(0.001, ratio);
    enemy.rig.hpBarFill.position.x = -(1 - ratio) * (enemy.isBoss ? 1.66 : 0.685);
  }

  public applyDamage(
    enemy: ActiveEnemy,
    damage: number,
    isCrit: boolean,
    knockbackDir: THREE.Vector3 | null,
    knockbackStrength: number,
    combat: CombatAndFX,
    audio: AudioManager,
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
    onKill: (e: ActiveEnemy) => void,
    slowFactor?: number,
    slowDuration?: number,
    damageSource: EnemyDamageSource = 'melee',
  ): void {
    if (!enemy.alive) return;

    const { amount: finalDmg, mitigated } = enemy.structure
      ? { amount: structureDamage(enemy.structure, damage, damageSource), mitigated: false }
      : applyEnemyDamageMitigation(damage, enemy.type, damageSource);

    enemy.hp = Math.max(0, enemy.hp - finalDmg);
    enemy.flashTimer = 0.09;
    enemy.timeSinceDamaged = 0;
    // Si le pegan a uno mientras se forman, el ejército sale de una vez.
    if (enemy.army?.state === 'gather' && enemy.waypointIndex >= enemy.army.musterIndex) {
      if (this.waitsForOthers(enemy.army)) this.frontsAlerted = true;
      this.advanceArmy(enemy.army);
    }

    // Provoke damaged wild guardian AND alert nearby packmates so ranged sniping wakes the camp
    if (enemy.isWildGuardian && enemy.hp > 0) {
      enemy.provokedTimer = Math.max(enemy.provokedTimer, 11.0);
      this.alertGuardiansNear(enemy.locationKey, enemy.pos.x, enemy.pos.z, 18.0, 9.5);
    }

    if (mitigated) {
      combat.spawnBurst(
        enemy.pos.clone().add(new THREE.Vector3(0, 1.25, 0)),
        0x93c5fd,
        5,
        4.2,
        0.55,
        0.24,
      );
    }

    if (slowFactor && slowDuration && !enemy.structure) {
      enemy.slowFactor = Math.min(enemy.slowFactor, slowFactor);
      enemy.slowTimer = Math.max(enemy.slowTimer, slowDuration);
    }

    if (knockbackDir && knockbackStrength > 0 && !enemy.structure) {
      const resist = enemy.isBoss
        ? 0.12
        : enemy.type === 'brute'
          ? 0.35
          : enemy.type === 'shieldbearer'
            ? 0.45
            : 1.0;
      enemy.knockbackVel.addScaledVector(knockbackDir, knockbackStrength * resist);
    }

    this.updateEnemyHpBar(enemy);

    const textPos = enemy.pos.clone();
    textPos.y += enemy.isBoss || enemy.box ? 6.2 : enemy.isFlying ? 3.8 : 2.1;
    combat.emitFloatingText(
      textPos,
      mitigated ? `${finalDmg} (-45%)` : isCrit ? `${finalDmg}!` : `${finalDmg}`,
      isCrit ? 'crit' : 'damage',
      camera,
      viewportW,
      viewportH,
    );

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.dyingTimer = 0.38;
      enemy.rig.hpBarBg.visible = false;
      combat.spawnBurst(
        enemy.pos.clone().add(new THREE.Vector3(0, enemy.isFlying ? 2.5 : 1.1, 0)),
        ENEMIES[enemy.type].accentColor,
        enemy.isBoss ? 36 : 12,
        enemy.isBoss ? 11 : 6.5,
        enemy.isBoss ? 1.5 : 0.9,
        0.55,
      );
      if (enemy.isBoss) {
        combat.addShake(0.65);
        combat.triggerHitstop(0.06);
      } else if (isCrit) {
        combat.triggerHitstop(0.028);
      }
      audio.playHitImpact(isCrit || enemy.isBoss);
      onKill(enemy);
    }
  }

  public update(
    dt: number,
    elapsed: number,
    isNight: boolean,
    currentLocationKey: string,
    camera: THREE.Camera,
    buildings: BuildingSystem,
    hero: HeroDamageInterface,
    combat: CombatAndFX,
    audio: AudioManager,
    getGroundY: (x: number, z: number) => number,
    clampPos: (x: number, z: number, pad: number) => Vec2,
    onBuildingPermanentLoss: (name: string) => void,
    onBossPhaseChange?: (boss: ActiveEnemy, newPhase: 2 | 3) => void,
  ): void {
    // 1. Spawn scheduled wave enemies during Night on Main Island
    if (isNight && currentLocationKey === 'main' && this.spawnQueue.length > 0) {
      this.waveElapsed += dt;
      const mainArmy = this.armies.get(0);
      if (!this.departure && mainArmy && this.spawnQueue.some((s) => s.mainForce)) {
        this.planDeparture(mainArmy, [hero.pos, ...buildings.getExpeditionSoldiers().map((s) => s.pos)]);
      }
      while (this.spawnQueue.length > 0 && this.spawnQueue[0].spawnAt <= this.waveElapsed) {
        const next = this.spawnQueue.shift()!;
        const portal = this.portals[next.portalIndex] || this.portals[0];
        const army = this.armies.get(next.portalIndex) ?? null;
        const rank = this.departure?.ranks.get(next.key) ?? 0;
        const start =
          next.mainForce && army && this.departure?.at != null
            ? pointAlongPath(army.waypoints, Math.max(2, this.departure.at - Math.floor(rank / 4) * 1.6))
            : null;
        const post = start ? slotPosition(start, { side: ((rank % 4) - 1.5) * 1.8, back: 0 }) : null;
        const jitterX = (Math.random() - 0.5) * 2.6;
        const jitterZ = (Math.random() - 0.5) * 2.6;
        const origin = portal.spawnPos ?? portal.pos;
        const sx = post?.x ?? origin.x + jitterX;
        const sz = post?.z ?? origin.z + jitterZ;
        const sy = groundHeightAt(sx, sz, this.biomeId);

        const unit = this.spawnEnemyAt(next.type, sx, sy, sz, portal.waypoints, false, this.waveScale, 'main', 999);
        unit.army = army;
        unit.armyKey = next.key;
        unit.mainForce = next.mainForce;
        // Quien sale del patio pasa primero por la puerta.
        if (portal.spawnPos) unit.waypointIndex = 0;
        if (start) {
          unit.waypointIndex = start.next;
          continue;
        }
        combat.spawnBurst(new THREE.Vector3(sx, sy + 1.8, sz), 0xff2957, 8, 5, 0.8, 0.4, 2);
      }
    }

    const soldiers = buildings.getAllAliveSoldiers().filter((s) => s.locationKey === currentLocationKey);
    this.trackHeroVelocity(hero, dt);
    this.updateArmies(dt);
    this.planSiegeDefense(hero, soldiers);

    // 2. Update enemies in the active location
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      if (!e.alive) {
        e.dyingTimer -= dt;
        const t = Math.max(0, e.dyingTimer / 0.38);
        e.rig.visualGroup.rotation.x = (1 - t) * 1.4;
        e.rig.visualGroup.scale.setScalar(Math.max(0.01, t));
        if (e.dyingTimer <= 0) {
          this.removeModel(e);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      const inActiveLoc = e.locationKey === currentLocationKey;
      e.rig.root.visible = inActiveLoc;
      if (!inActiveLoc) continue;

      if (e.rig.hpBarBg.visible) {
        // Se descuenta el giro del enemigo para que la barra mire siempre de frente a la cámara.
        e.rig.hpBarBg.quaternion.copy(e.rig.root.quaternion).invert().multiply(camera.quaternion);
      }

      if (e.structure) continue;

      // Hit-flash, frost tint & Phase 3 Boss rage glow
      if (e.flashTimer > 0) {
        e.flashTimer = Math.max(0, e.flashTimer - dt);
        for (const m of e.rig.materials) {
          m.emissive.copy(_flashColor);
          m.emissiveIntensity = 1.6;
        }
      } else {
        if (e.slowTimer > 0) {
          e.slowTimer = Math.max(0, e.slowTimer - dt);
          if (e.slowTimer === 0) e.slowFactor = 1;
        }
        for (let mi = 0; mi < e.rig.materials.length; mi++) {
          const m = e.rig.materials[mi];
          if (e.slowTimer > 0 && mi < 2) {
            m.emissive.copy(_iceTint);
            m.emissiveIntensity = 0.45;
          } else if (e.isBoss && e.bossPhase === 3 && mi === 2) {
            m.emissive.copy(_rageColor);
            m.emissiveIntensity = 1.15 + Math.sin(elapsed * 10) * 0.45;
          } else if (
            mi === 2 &&
            (e.isBoss || e.type === 'wraith' || e.type === 'mage' || e.type === 'shaman' || e.type === 'pyromancer')
          ) {
            m.emissive.setHex(ENEMIES[e.type].accentColor);
            m.emissiveIntensity = 0.85;
          } else {
            m.emissive.copy(_blackColor);
            m.emissiveIntensity = 0;
          }
        }
      }

      if (e.knockbackVel.lengthSq() > 0.04) {
        e.pos.x += e.knockbackVel.x * dt;
        e.pos.z += e.knockbackVel.z * dt;
        e.knockbackVel.multiplyScalar(Math.exp(-10 * dt));
      }

      // Water-emerging animation for Swamp Ambush Lake monsters
      if (e.emergeTimer > 0) {
        e.emergeTimer = Math.max(0, e.emergeTimer - dt);
        const progress = 1 - e.emergeTimer / Math.max(0.01, e.emergeDuration);
        const eased = 1 - (1 - progress) * (1 - progress);
        e.pos.y = getGroundY(e.pos.x, e.pos.z);
        e.rig.root.position.set(e.pos.x, e.pos.y - (1 - eased) * 2.6, e.pos.z);
        e.rig.root.rotation.y = Math.atan2(hero.pos.x - e.pos.x, hero.pos.z - e.pos.z);
        if (Math.random() < dt * 10) {
          combat.spawnBurst(new THREE.Vector3(e.pos.x, 1.02, e.pos.z), 0x5eead4, 3, 4.2, 0.55, 0.35, 4);
        }
        continue;
      }

      // Shaman Support Healing AI (works for both Night Waves and Wild/Cave/Island Guardians)
      if (e.type === 'shaman') {
        this.tryShamanHeal(e, dt, combat, audio);
      }

      // 3-Phase Boss Specials (Night Horde Bosses AND Fleeable Boss-Chest Mini-Bosses!)
      // En retirada, o tras la puerta cerrada, el señor no pisotea ni dispara.
      const sheltered = e.retreating || (e.guard && !this.fortress?.open.length);
      if (e.isBoss && !sheltered) {
        const pausedForStomp = this.updateBossPhasesAndSpecials(
          e,
          dt,
          hero,
          soldiers,
          buildings,
          combat,
          audio,
          getGroundY,
          onBuildingPermanentLoss,
          onBossPhaseChange,
        );
        if (pausedForStomp) {
          if (e.bossLeap?.stage === 'air') e.rig.visualGroup.scale.set(1, 1, 1);
          else e.rig.visualGroup.scale.set(1.12, 0.88, 1.12);
          e.rig.root.position.copy(e.pos);
          continue;
        } else {
          const rageScale = e.bossPhase === 3 ? 1.06 : 1;
          e.rig.visualGroup.scale.set(rageScale, rageScale, rageScale);
        }
      }

      // Wild / Cave / Boat Island Guardians with strict leash
      if (e.isWildGuardian) {
        this.updateLeashedGuardian(e, dt, elapsed, hero, soldiers, buildings, combat, audio, getGroundY, clampPos);
        continue;
      }

      if (e.retreating || e.guard) {
        if (e.retreating) this.updateRetreat(e, dt, hero, soldiers, buildings, combat, audio, onBuildingPermanentLoss);
        else this.updateCourtyardGuard(e, dt, hero, soldiers, buildings, combat, audio, onBuildingPermanentLoss);
        if (e.onBattlement) {
          e.rig.root.position.copy(e.pos);
          continue;
        }
        const p = clampPos(e.pos.x, e.pos.z, e.isFlying ? -0.6 : e.radius * 0.55);
        e.pos.set(p.x, getGroundY(p.x, p.z), p.z);
        const hop = e.isFlying ? Math.sin(elapsed * 4.2 + e.id) * 0.35 : Math.abs(Math.sin(e.walkCycle)) * 0.12;
        e.rig.root.position.set(e.pos.x, e.pos.y + hop, e.pos.z);
        continue;
      }

      // Night Wave AI (Main Island)
      const cfg = ENEMIES[e.type];
      const target = this.pickNightTarget(e, buildings, soldiers, hero);
      e.attackTimer = Math.max(0, e.attackTimer - dt);

      const dx = target.pos.x - e.pos.x;
      const dz = target.pos.z - e.pos.z;
      const distToTarget = Math.hypot(dx, dz);
      const effectiveAttackDist = e.attackRange + target.extraRadius;
      const wallPlan = this.planAroundWall(e, target, distToTarget <= effectiveAttackDist, buildings);

      if (wallPlan?.kind === 'attack') {
        const cp = closestPointOnSegment(e.pos, wallPlan.segment.a, wallPlan.segment.b);
        const dSeg = Math.hypot(cp.x - e.pos.x, cp.z - e.pos.z);
        if (dSeg <= e.attackRange + WALL_HALF_THICKNESS + 0.4) {
          e.rig.root.rotation.y = Math.atan2(cp.x - e.pos.x, cp.z - e.pos.z);
          if (e.attackTimer <= 0) {
            e.attackTimer = e.attackCooldown;
            this.attackWallSegment(e, wallPlan.segment, cp, buildings, soldiers, hero, combat, audio, onBuildingPermanentLoss);
          }
        } else {
          this.stepToward(e, cp.x, cp.z, dt);
        }
      } else if (distToTarget <= effectiveAttackDist) {
        e.rig.root.rotation.y = Math.atan2(dx, dz);
        if (e.attackTimer <= 0) {
          e.attackTimer = e.attackCooldown;
          this.performEnemyAttack(e, target, buildings, soldiers, hero, combat, audio, onBuildingPermanentLoss);
        }

        // Skirmisher & Crossbowman kiting/strafing when hero/soldier pushes close
        if ((cfg.role === 'skirmisher' || cfg.role === 'ranged') && (target.kind === 'hero' || target.kind === 'soldier')) {
          const comfortDist = cfg.role === 'skirmisher' ? 6.2 : 5.2;
          if (distToTarget < comfortDist && distToTarget > 0.01) {
            const nx = dx / distToTarget;
            const nz = dz / distToTarget;
            const perpX = -nz * e.strafeDir;
            const perpZ = nx * e.strafeDir;
            const kiteStep = e.speed * e.slowFactor * 0.62 * dt;
            e.pos.x += (-nx * 0.65 + perpX * 0.76) * kiteStep;
            e.pos.z += (-nz * 0.65 + perpZ * 0.76) * kiteStep;
            e.walkCycle += kiteStep * 1.8;
          }
        }
      } else {
        let moveX = target.pos.x;
        let moveZ = target.pos.z;

        const order = target.kind === 'castle' && !wallPlan ? this.armyOrder(e) : null;
        if (!order && !e.isFlying && target.kind === 'castle' && e.waypointIndex < e.waypoints.length) {
          const wp = e.waypoints[e.waypointIndex];
          const dWp = Math.hypot(wp.x - e.pos.x, wp.z - e.pos.z);
          if (dWp < 3.4) {
            e.waypointIndex++;
          } else {
            moveX = wp.x;
            moveZ = wp.z;
          }
        }
        if (wallPlan?.kind === 'detour') {
          moveX = wallPlan.goal.x;
          moveZ = wallPlan.goal.z;
        }

        if (order) {
          moveX = order.x;
          moveZ = order.z;
        }

        const mdx = moveX - e.pos.x;
        const mdz = moveZ - e.pos.z;
        const mDist = Math.hypot(mdx, mdz) || 1;
        // Marcha rápida solo mientras van hacia el castillo; si pelean con el héroe o los soldados, paso normal.
        const march = (order || !e.isFlying) && target.kind === 'castle' ? getFastMarchMultiplier(e.pos.x, e.pos.z, this.biomeId) : 1;
        const moveStep = (order?.speed ?? e.speed) * e.slowFactor * this.weatherSpeedMult * march * dt;

        const stepLen = Math.min(moveStep, mDist);
        e.pos.x += (mdx / mDist) * stepLen;
        e.pos.z += (mdz / mDist) * stepLen;
        // En su puesto mira al frente en vez de girar con cada ajuste.
        e.rig.root.rotation.y = order && mDist < 1 ? order.yaw : Math.atan2(mdx, mdz);
        e.walkCycle += stepLen * 1.8;
      }

      const clamped = clampPos(e.pos.x, e.pos.z, e.isFlying ? -0.6 : e.radius * 0.55);
      e.pos.x = clamped.x;
      e.pos.z = clamped.z;
      e.pos.y = getGroundY(e.pos.x, e.pos.z);

      const bob = e.isFlying
        ? Math.sin(elapsed * 4.2 + e.id) * 0.35
        : Math.abs(Math.sin(e.walkCycle)) * (e.isBoss ? 0.16 : 0.12);
      e.rig.root.position.set(e.pos.x, e.pos.y + bob, e.pos.z);
      e.rig.visualGroup.rotation.z = e.isFlying ? Math.sin(elapsed * 3 + e.id) * 0.14 : Math.sin(e.walkCycle) * 0.08;
    }
  }

  // Corre de vuelta por la ruta del centro hasta entrar al patio.
  private updateRetreat(
    e: ActiveEnemy,
    dt: number,
    hero: HeroDamageInterface,
    soldiers: AlliedSoldier[],
    buildings: BuildingSystem,
    combat: CombatAndFX,
    audio: AudioManager,
    onBuildingPermanentLoss: (name: string) => void,
  ): void {
    // Si lo alcanzan, devuelve el golpe sin dejar de correr.
    e.attackTimer = Math.max(0, e.attackTimer - dt);
    if (e.attackTimer <= 0) {
      const foe = this.nearestPlayerUnit(e.pos, hero, soldiers, e.attackRange);
      if (foe) {
        e.attackTimer = e.attackCooldown;
        this.performEnemyAttack(e, foe, buildings, soldiers, hero, combat, audio, onBuildingPermanentLoss);
      }
    }
    const portal = this.portals[0];
    const f = this.fortress;
    const home = portal.spawnPos ?? portal.pos;
    if (!f || Math.hypot(home.x - e.pos.x, home.z - e.pos.z) < 3.5) {
      e.retreating = false;
      e.guard = true;
      if (f) {
        const post = courtyardPost(f.layout, f.gates[0], this.enemies.filter((o) => o.alive && o.guard).length - 1);
        e.homePos.set(post.x, e.pos.y, post.z);
      }
      return;
    }
    const progress = progressAlongPath(portal.waypoints, e.pos.x, e.pos.z);
    const back = pointAlongPath(portal.waypoints, progress - 8);
    const goal = progress <= 5 ? home : { x: back.x - back.dz * ((e.armyKey % 3) - 1) * 1.8, z: back.z + back.dx * ((e.armyKey % 3) - 1) * 1.8 };
    const speed = Math.max(e.speed, FINAL_BATTLE.retreatSpeed) * getFastMarchMultiplier(e.pos.x, e.pos.z, this.biomeId);
    this.stepToward(e, goal.x, goal.z, (dt * speed) / e.speed);
  }

  private nearestPlayerUnit(
    from: Vec2,
    hero: HeroDamageInterface,
    soldiers: AlliedSoldier[],
    range: number,
    accept: (pos: Vec2) => boolean = () => true,
  ): NightTarget | null {
    let best: NightTarget | null = null;
    let bestD = Infinity;
    const consider = (t: NightTarget) => {
      const d = Math.hypot(t.pos.x - from.x, t.pos.z - from.z);
      if (d >= bestD || d > range + t.extraRadius || !accept(t.pos)) return;
      bestD = d;
      best = t;
    };
    if (hero.isAlive()) consider({ kind: 'hero', pos: hero.pos, extraRadius: 0.8 });
    for (const s of soldiers) if (s.alive) consider({ kind: 'soldier', pos: s.pos, extraRadius: 0.7, soldier: s });
    return best;
  }

  // Con las puertas en pie: qué puerta ataca el jugador, quién sube a la muralla y quién espera detrás.
  private planSiegeDefense(hero: HeroDamageInterface, soldiers: AlliedSoldier[]): void {
    this.siegePosts.clear();
    const f = this.fortress;
    if (!f || f.open.length > 0) {
      this.siegedGate = null;
      return;
    }
    const near = this.nearestPlayerUnit(f.layout.pos, hero, soldiers, Infinity, (p) =>
      isInsideFortress(f.layout, p.x, p.z, FINAL_BATTLE.siegeAlert),
    );
    if (near) {
      const gap = (g: Vec2) => Math.hypot(near.pos.x - f.layout.pos.x - g.x, near.pos.z - f.layout.pos.z - g.z);
      const closest = f.gates.reduce((a, b) => (gap(b) < gap(a) ? b : a));
      // Solo cambian de puerta si la otra está claramente más cerca.
      if (!this.siegedGate || gap(closest) < gap(this.siegedGate) - 6) this.siegedGate = closest;
    } else {
      this.siegedGate = null;
    }
    let up = 0;
    let down = 0;
    for (const e of this.enemies) {
      if (!e.alive || !e.guard || e.isFlying) continue;
      const climb = !e.isBoss && Boolean(ENEMIES[e.type].projectileKind) && up < FINAL_BATTLE.battlementCap;
      this.siegePosts.set(e.id, { climb, index: climb ? up++ : down++ });
    }
  }

  // Defiende la puerta cerrada: los tiradores desde arriba y el resto en filas detrás.
  private updateGateDefender(
    e: ActiveEnemy,
    dt: number,
    hero: HeroDamageInterface,
    soldiers: AlliedSoldier[],
    buildings: BuildingSystem,
    combat: CombatAndFX,
    audio: AudioManager,
    onBuildingPermanentLoss: (name: string) => void,
  ): void {
    const f = this.fortress;
    const post = this.siegePosts.get(e.id);
    const gate = this.siegedGate;
    if (!f || !gate || !post) {
      this.leaveBattlement(e);
      if (Math.hypot(e.homePos.x - e.pos.x, e.homePos.z - e.pos.z) > 1) this.stepToward(e, e.homePos.x, e.homePos.z, dt);
      return;
    }
    const n = gateNormal(f.layout, gate);
    if (!post.climb) {
      this.leaveBattlement(e);
      const p = courtyardPost(f.layout, gate, post.index);
      if (Math.hypot(p.x - e.pos.x, p.z - e.pos.z) > 1) this.stepToward(e, p.x, p.z, dt);
      else e.rig.root.rotation.y = Math.atan2(n.x, n.z);
      return;
    }
    const { top, foot } = battlementPost(f.layout, gate, post.index);
    if (e.onBattlement && Math.hypot(top.x - e.pos.x, top.z - e.pos.z) > 3) this.leaveBattlement(e);
    if (!e.onBattlement) {
      if (Math.hypot(foot.x - e.pos.x, foot.z - e.pos.z) > 1.2) {
        this.stepToward(e, foot.x, foot.z, dt);
        return;
      }
      e.onBattlement = true;
    }
    e.pos.set(top.x, groundHeightAt(top.x, top.z, this.biomeId) + WALL_TOP, top.z);
    const foe = this.nearestPlayerUnit(e.pos, hero, soldiers, e.attackRange * FINAL_BATTLE.battlementRange);
    e.rig.root.rotation.y = foe ? Math.atan2(foe.pos.x - e.pos.x, foe.pos.z - e.pos.z) : Math.atan2(n.x, n.z);
    if (foe && e.attackTimer <= 0) {
      e.attackTimer = e.attackCooldown;
      this.performEnemyAttack(e, foe, buildings, soldiers, hero, combat, audio, onBuildingPermanentLoss);
    }
  }

  // Dentro de la fortaleza: defienden la puerta y, si cae, pelean con quien esté en la brecha o cerca.
  private updateCourtyardGuard(
    e: ActiveEnemy,
    dt: number,
    hero: HeroDamageInterface,
    soldiers: AlliedSoldier[],
    buildings: BuildingSystem,
    combat: CombatAndFX,
    audio: AudioManager,
    onBuildingPermanentLoss: (name: string) => void,
  ): void {
    e.attackTimer = Math.max(0, e.attackTimer - dt);
    const f = this.fortress;
    // Los que vuelan pasan por encima de la muralla sin esperar a que caiga la puerta.
    if (f && f.open.length === 0 && !e.isFlying) {
      this.updateGateDefender(e, dt, hero, soldiers, buildings, combat, audio, onBuildingPermanentLoss);
      return;
    }
    const found = f
      ? this.nearestPlayerUnit(e.pos, hero, soldiers, Infinity, (p) => isInsideFortress(f.layout, p.x, p.z, FINAL_BATTLE.breachReach))
      : null;
    if (!found || !f) {
      if (Math.hypot(e.homePos.x - e.pos.x, e.homePos.z - e.pos.z) > 1) this.stepToward(e, e.homePos.x, e.homePos.z, dt);
      return;
    }
    const dist = Math.hypot(found.pos.x - e.pos.x, found.pos.z - e.pos.z);
    const blocked = !e.isFlying && wallBetween(f.layout, f.open, e.pos, found.pos, FINAL_BATTLE.breachHalfWidth);
    if (dist <= e.attackRange + found.extraRadius && !blocked) {
      e.rig.root.rotation.y = Math.atan2(found.pos.x - e.pos.x, found.pos.z - e.pos.z);
      if (e.attackTimer <= 0) {
        e.attackTimer = e.attackCooldown;
        this.performEnemyAttack(e, found, buildings, soldiers, hero, combat, audio, onBuildingPermanentLoss);
      }
      return;
    }
    const step = e.isFlying ? found.pos : fortressStep(f.layout, f.open, e.pos, found.pos);
    this.stepToward(e, step.x, step.z, dt);
  }

  private advanceArmy(army: NightArmy): void {
    army.state = 'march';
    // Se rehacen las filas con los que quedan, para no marchar con huecos.
    const units = this.enemies.filter((e) => e.alive && e.army === army).map((e) => ({ key: e.armyKey, type: e.type }));
    const waiting = this.spawnQueue.filter((s) => this.armies.get(s.portalIndex) === army);
    army.slots = buildFormation([...units, ...waiting]);
    this.onArmyAdvance?.();
  }

  // En la batalla final el grueso del centro va por su cuenta: lo espera el jugador en el campo.
  private waitsForOthers(army: NightArmy): boolean {
    return !(this.finalBattle && this.armies.get(0) === army);
  }

  // Con todos los frentes formados, reparte las salidas; si uno ya fue atacado, nadie espera más.
  private scheduleFronts(dt: number): void {
    const fronts = [...this.armies.values()].filter((a) => a.state === 'gather' && this.waitsForOthers(a));
    const ready = fronts.filter((a) => a.ready);
    if (this.frontsAlerted) {
      ready.forEach((a) => this.advanceArmy(a));
      return;
    }
    if (ready.length === fronts.length && ready.some((a) => a.departIn === null)) {
      const delays = departureDelays(ready);
      ready.forEach((a, i) => (a.departIn = delays[i]));
    }
    for (const army of ready) {
      if (army.departIn === null) continue;
      army.departIn -= dt;
      if (army.departIn <= 0) this.advanceArmy(army);
    }
  }

  private updateArmies(dt: number): void {
    for (const [index, army] of this.armies) {
      const members = this.enemies.filter((e) => e.alive && e.army === army);
      const leaving = this.spawnQueue.some((s) => s.portalIndex === index);
      if (members.length === 0 && !leaving) {
        this.armies.delete(index);
        continue;
      }
      if (army.state === 'gather') {
        const formed = members.filter((e) => e.formed).length;
        army.waiting = formed > army.formedCount || formed === 0 ? 0 : army.waiting + dt;
        army.formedCount = formed;
        if (!leaving && (formed === members.length || army.waiting > ARMY.gatherPatience)) army.ready = true;
        if (army.ready && !this.waitsForOthers(army)) this.advanceArmy(army);
        continue;
      }
      // El guía avanza al paso común y espera cuando el grupo se queda atrás.
      const guide = pointAlongPath(army.path, army.progress);
      const gaps = members
        .map((e) => {
          const goal = slotPosition(guide, army.slots.get(e.armyKey) ?? { side: 0, back: 0 });
          return Math.hypot(goal.x - e.pos.x, goal.z - e.pos.z);
        })
        .filter((gap) => gap < ARMY.rejoinDistance);
      const lag = gaps.reduce((sum, g) => sum + g, 0) / Math.max(1, gaps.length);
      const hold = Math.min(1, Math.max(0.25, 1 - (lag - 2.5) / 8));
      army.progress += army.pace * this.weatherSpeedMult * hold * dt;
      if (pathLength(army.path) - army.progress <= ARMY.breakDistance) {
        // Rompen filas: cada uno sigue la ruta que falta y ataca por su cuenta.
        army.state = 'broken';
        const next = army.musterIndex + pointAlongPath(army.path, army.progress).next;
        for (const e of members) {
          if (e.formed) e.waypointIndex = next;
          e.army = null;
        }
        this.armies.delete(index);
      }
    }
    this.scheduleFronts(dt);
  }

  // A dónde camina un soldado del ejército: por su carril hasta el punto de reunión, luego a su puesto en la fila.
  private armyOrder(e: ActiveEnemy): { x: number; z: number; yaw: number; speed: number } | null {
    const army = e.army;
    if (!army) return null;
    if (e.waypointIndex < army.musterIndex) {
      const from = army.waypoints[Math.max(0, e.waypointIndex - 1)];
      const to = army.waypoints[e.waypointIndex];
      const ahead = army.waypoints[e.waypointIndex + 1];
      const dx = ahead.x - (e.waypointIndex > 0 ? from.x : to.x);
      const dz = ahead.z - (e.waypointIndex > 0 ? from.z : to.z);
      const len = Math.hypot(dx, dz) || 1;
      const lane = ((e.armyKey % 3) - 1) * ARMY.laneOffset;
      const x = to.x - (dz / len) * lane;
      const z = to.z + (dx / len) * lane;
      if (Math.hypot(x - e.pos.x, z - e.pos.z) < 3.4) e.waypointIndex++;
      return { x, z, yaw: Math.atan2(dx, dz), speed: army.pace * army.hurry };
    }

    const slot = army.slots.get(e.armyKey) ?? { side: 0, back: 0 };
    const guide = pointAlongPath(army.path, army.progress);
    const goal = slotPosition(guide, slot);
    const yaw = Math.atan2(guide.dx, guide.dz);
    const gap = Math.hypot(goal.x - e.pos.x, goal.z - e.pos.z);
    if (army.state === 'gather') {
      if (gap < 1.5) e.formed = true;
      return { ...goal, yaw, speed: army.pace };
    }
    e.waypointIndex = Math.min(e.waypoints.length - 1, army.musterIndex + guide.next);
    e.formed = gap < ARMY.rejoinDistance;
    // El que se quedó peleando vuelve por la ruta, sin cortar por el agua ni los campamentos.
    if (!e.formed) {
      const back = pointAlongPath(army.path, progressAlongPath(army.path, e.pos.x, e.pos.z) + 8);
      return { x: back.x, z: back.z, yaw, speed: army.pace * ARMY.catchUpMult };
    }
    return { ...goal, yaw, speed: army.pace * (gap > 1 ? ARMY.catchUpMult : 1.05) };
  }

  /**
   * Dark Shaman support AI: heals up to 3 wounded nearby allies in the same location.
   */
  private tryShamanHeal(e: ActiveEnemy, dt: number, combat: CombatAndFX, audio: AudioManager): void {
    e.healCooldown = Math.max(0, e.healCooldown - dt);
    if (e.healCooldown > 0) return;

    const cfg = ENEMIES.shaman;
    const radius = cfg.healRadius ?? 12.5;
    const healAmt = cfg.healAmount ?? 28;
    const candidates: ActiveEnemy[] = [];

    for (const ally of this.enemies) {
      if (!ally.alive || ally.locationKey !== e.locationKey || ally.hp >= ally.maxHp) continue;
      if (ally.isWildGuardian !== e.isWildGuardian || ally.structure) continue;
      const d = Math.hypot(ally.pos.x - e.pos.x, ally.pos.z - e.pos.z);
      if (d <= radius) {
        candidates.push(ally);
      }
    }

    if (candidates.length === 0) {
      e.healCooldown = 0.85;
      return;
    }

    // Prioritize most wounded allies (and non-self first)
    candidates.sort((a, b) => {
      const selfBias = (a.id === e.id ? 0.15 : 0) - (b.id === e.id ? 0.15 : 0);
      return a.hp / a.maxHp - b.hp / b.maxHp + selfBias;
    });

    const targets = candidates.slice(0, 3);
    e.healCooldown = 4.6;
    audio.playArcaneCast();
    combat.spawnGroundRing(e.pos.x, e.pos.y, e.pos.z, 4.4, 0x34d399, 0.55);

    for (const ally of targets) {
      ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
      this.updateEnemyHpBar(ally);
      combat.spawnBurst(
        ally.pos.clone().add(new THREE.Vector3(0, ally.isBoss ? 2.5 : 1.4, 0)),
        0x34d399,
        10,
        5.2,
        0.75,
        0.42,
        4,
      );
    }
  }

  /**
   * 3-Phase Boss State Machine:
   * - Phase 1 (100%–66%): Melee + telegraphed Ground Stomp
   * - Phase 2 (66%–33%): Shockwave + Faction Reinforcements + 3-shot Ranged Cone Volley
   * - Phase 3 (<=33% — Furia Final): +28% speed, +22% damage, fiery aura, faster Stomp + 3-ring radial bombardment
   */
  private updateBossPhasesAndSpecials(
    e: ActiveEnemy,
    dt: number,
    hero: HeroDamageInterface,
    soldiers: AlliedSoldier[],
    buildings: BuildingSystem,
    combat: CombatAndFX,
    audio: AudioManager,
    getGroundY: (x: number, z: number) => number,
    onBuildingPermanentLoss: (name: string) => void,
    onBossPhaseChange?: (boss: ActiveEnemy, newPhase: 2 | 3) => void,
  ): boolean {
    const nextPhase = computeBossPhase(e.hp, e.maxHp);

    // Transition -> Phase 2 (66% HP): Faction Reinforcements + Volley unlock
    if (e.bossPhase < 2 && nextPhase >= 2) {
      e.bossPhase = 2;
      e.bossSummonedMinions = true;
      audio.playBossStomp();
      combat.addShake(0.48);
      combat.spawnGroundRing(e.pos.x, e.pos.y, e.pos.z, 8.8, 0xf59e0b, 0.72);
      combat.spawnBurst(e.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xfbbf24, 28, 10, 1.3, 0.6);

      const factionPair: [EnemyType, EnemyType] =
        e.type === 'boss_golem'
          ? ['berserker', 'shaman']
          : e.type === 'boss_titan'
            ? ['shieldbearer', 'crossbowman']
            : ['pyromancer', 'wraith'];

      const count = e.isWildGuardian ? 2 : 4;
      for (let s = 0; s < count; s++) {
        const ang = (s / count) * Math.PI * 2 + 0.35;
        const mx = e.pos.x + Math.cos(ang) * 4.6;
        const mz = e.pos.z + Math.sin(ang) * 4.6;
        const my = getGroundY(mx, mz);
        const minionType = factionPair[s % 2];
        const minion = this.spawnEnemyAt(
          minionType,
          mx,
          my,
          mz,
          e.isWildGuardian ? [] : e.waypoints,
          e.isWildGuardian,
          e.isWildGuardian ? 1.05 : this.waveScale,
          e.locationKey,
          e.isWildGuardian ? e.leashRadius : 999,
        );
        // Los refuerzos siguen la ruta desde donde va el jefe, no desde la fortaleza.
        minion.waypointIndex = e.waypointIndex;
        minion.mainForce = e.mainForce;
        minion.guard = e.guard;
        minion.retreating = e.retreating;
        combat.spawnBurst(new THREE.Vector3(mx, my + 1.2, mz), 0xff4d6d, 10, 6, 0.9, 0.45);
      }
      onBossPhaseChange?.(e, 2);
    }

    // Transition -> Phase 3 (33% HP — Furia Final): Speed/Damage Rage + Bombardment
    if (e.bossPhase < 3 && nextPhase === 3) {
      e.bossPhase = 3;
      e.speed = e.baseSpeed * 1.28;
      e.damage = Math.round(e.baseDamage * 1.22);
      e.bossStompCooldown = Math.min(e.bossStompCooldown, 1.8);
      e.bossVolleyCooldown = Math.min(e.bossVolleyCooldown, 1.5);
      audio.playBossStomp();
      combat.addShake(0.62);
      combat.spawnGroundRing(e.pos.x, e.pos.y, e.pos.z, 10.5, 0xef4444, 0.8);
      combat.spawnBurst(e.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 0xef4444, 34, 12, 1.45, 0.68);
      onBossPhaseChange?.(e, 3);
    }

    if (e.bossLeap) {
      this.updateBossLeap(e, dt, hero, soldiers, buildings, combat, audio, getGroundY);
      return true;
    }

    const inLeash = !e.isWildGuardian || Math.hypot(e.homePos.x - e.pos.x, e.homePos.z - e.pos.z) < e.leashRadius;
    const distHero = Math.hypot(hero.pos.x - e.pos.x, hero.pos.z - e.pos.z);
    if (e.isWildGuardian && !e.bossTelegraphing && this.tryStartBossLeap(e, dt, hero, distHero, combat, getGroundY)) {
      return true;
    }
    const nearSoldier = soldiers.find((s) => s.alive && Math.hypot(s.pos.x - e.pos.x, s.pos.z - e.pos.z) < 9.5);

    // Phase 2 & 3 Ranged Fan Volley (keeps ranged/kiting players on their toes!)
    if (e.bossPhase >= 2 && !e.bossTelegraphing && inLeash) {
      e.bossVolleyCooldown = Math.max(0, e.bossVolleyCooldown - dt);
      const volleyTarget =
        hero.isAlive() && distHero >= 5.5 && distHero <= 18.5
          ? hero.pos
          : nearSoldier
            ? nearSoldier.pos
            : null;
      if (e.bossVolleyCooldown <= 0 && volleyTarget) {
        e.bossVolleyCooldown = e.bossPhase === 3 ? 4.8 : 6.6;
        const projKind =
          e.type === 'boss_golem' ? 'javelin' : e.type === 'boss_titan' ? 'arrow' : 'fireBomb';
        const baseAngle = Math.atan2(volleyTarget.x - e.pos.x, volleyTarget.z - e.pos.z);
        const volleyDmg = Math.round(e.damage * 0.58);
        audio.playArcaneCast();

        for (const offset of [-0.26, 0, 0.26]) {
          const ang = baseAngle + offset;
          const dist = Math.min(18, Math.max(7.5, Math.hypot(volleyTarget.x - e.pos.x, volleyTarget.z - e.pos.z)));
          const destX = e.pos.x + Math.sin(ang) * dist;
          const destZ = e.pos.z + Math.cos(ang) * dist;
          const groundY = getGroundY(destX, destZ);
          const destY = groundY + 0.9;
          const projSpeed = projKind === 'arrow' ? 28 : projKind === 'javelin' ? 23 : 18;
          if (projKind === 'fireBomb') {
            const flightDur = Math.max(0.32, Math.hypot(destX - e.pos.x, destZ - e.pos.z) / projSpeed);
            combat.spawnGroundRing(destX, groundY, destZ, 3.4, 0xf97316, flightDur, undefined, true);
          }
          combat.spawnProjectile({
            kind: projKind,
            start: e.pos.clone().add(new THREE.Vector3(0, 3.1, 0)),
            targetPos: new THREE.Vector3(destX, destY, destZ),
            speed: projSpeed,
            arcHeight: projKind === 'fireBomb' ? 3.2 : 1.1,
            damage: volleyDmg,
            fromEnemy: true,
            onImpact: (pos) => {
              const splash = projKind === 'fireBomb' ? 3.4 : 2.3;
              combat.spawnBurst(
                pos,
                projKind === 'fireBomb' ? 0xf97316 : projKind === 'arrow' ? 0x38bdf8 : 0xf59e0b,
                projKind === 'fireBomb' ? 14 : 7,
                projKind === 'fireBomb' ? 7 : 5,
                0.85,
                0.38,
              );
              if (hero.isAlive() && Math.hypot(hero.pos.x - pos.x, hero.pos.z - pos.z) <= splash) {
                hero.takeDamage(volleyDmg);
              }
              for (const sol of troopsInBlast(soldiers, pos, splash)) buildings.damageSoldier(sol, volleyDmg, combat, true, e.type);
              if (!e.isWildGuardian && projKind === 'fireBomb') {
                for (const f of buildings.foundations) {
                  if (f.buildingType && Math.hypot(f.pos.x - pos.x, f.pos.z - pos.z) <= splash + 1.4) {
                    buildings.damageFoundation(f, volleyDmg, combat, onBuildingPermanentLoss);
                  }
                }
              }
            },
          });
        }
      }
    }

    // Telegraphed Ground Stomp (all phases) + Phase 3 Radial Bombardment
    e.bossStompCooldown = Math.max(0, e.bossStompCooldown - dt);
    const wantsStomp =
      inLeash &&
      (distHero < 9.5 || Boolean(nearSoldier) || (!e.isWildGuardian && Math.hypot(e.pos.x, e.pos.z) < 13));

    if (!e.bossTelegraphing && e.bossStompCooldown <= 0 && wantsStomp) {
      e.bossTelegraphing = true;
      e.bossStompCooldown = e.bossPhase === 3 ? 4.8 : 7.0;
      const stompRadius = e.bossPhase === 3 ? 8.0 : 7.2;
      const sx = e.pos.x;
      const sy = e.pos.y;
      const sz = e.pos.z;
      const triggerRadial = e.bossPhase === 3;

      combat.spawnGroundRing(sx, sy, sz, stompRadius, 0xff2b3a, 0.95, () => {
        e.bossTelegraphing = false;
        if (!e.alive) return;
        audio.playBossStomp();
        combat.addShake(0.55);
        combat.spawnBurst(new THREE.Vector3(sx, sy + 0.8, sz), 0xff6b35, 28, 10.5, 1.35, 0.6);
        if (hero.isAlive() && Math.hypot(hero.pos.x - sx, hero.pos.z - sz) <= stompRadius) {
          hero.takeDamage(Math.round(e.damage * 1.35));
        }
        if (!e.isWildGuardian) {
          for (const f of buildings.foundations) {
            if (f.buildingType && Math.hypot(f.pos.x - sx, f.pos.z - sz) <= stompRadius + 2.2) {
              buildings.damageFoundation(f, Math.round(e.damage * 1.4), combat, onBuildingPermanentLoss);
            }
          }
          if (Math.hypot(sx, sz) <= stompRadius + 5.0) {
            buildings.damageCastle(Math.round(e.damage * 1.1), combat);
          }
        }
        for (const sol of soldiers) {
          if (sol.alive && Math.hypot(sol.pos.x - sx, sol.pos.z - sz) <= stompRadius) {
            buildings.damageSoldier(sol, Math.round(e.damage * 1.2), combat, false, e.type);
          }
        }

        // Phase 3 Bonus: 3 Outer Radial Impact Rings!
        if (triggerRadial) {
          const baseAng = Math.random() * Math.PI * 2;
          const ringDmg = Math.round(e.damage * 0.9);
          for (let r = 0; r < 3; r++) {
            const ang = baseAng + (r * Math.PI * 2) / 3;
            const rx = sx + Math.cos(ang) * 8.4;
            const rz = sz + Math.sin(ang) * 8.4;
            const ry = getGroundY(rx, rz);
            combat.spawnGroundRing(rx, ry, rz, 4.4, 0xf97316, 1.05, () => {
              if (!e.alive) return;
              combat.spawnBurst(new THREE.Vector3(rx, ry + 0.6, rz), 0xf97316, 16, 8, 1.0, 0.48);
              if (hero.isAlive() && Math.hypot(hero.pos.x - rx, hero.pos.z - rz) <= 4.4) {
                hero.takeDamage(ringDmg);
              }
              for (const sol of soldiers) {
                if (sol.alive && Math.hypot(sol.pos.x - rx, sol.pos.z - rz) <= 4.4) {
                  buildings.damageSoldier(sol, ringDmg, combat, false, e.type);
                }
              }
              if (!e.isWildGuardian) {
                for (const f of buildings.foundations) {
                  if (f.buildingType && Math.hypot(f.pos.x - rx, f.pos.z - rz) <= 5.4) {
                    buildings.damageFoundation(f, ringDmg, combat, onBuildingPermanentLoss);
                  }
                }
              }
            }, true);
          }
        }
      }, true);
    }

    return e.bossTelegraphing;
  }

  private trackHeroVelocity(hero: HeroDamageInterface, dt: number): void {
    const prev = this.lastHeroPos;
    this.lastHeroPos = { x: hero.pos.x, z: hero.pos.z };
    if (!prev || dt <= 0) return;
    const dx = hero.pos.x - prev.x;
    const dz = hero.pos.z - prev.z;
    // Un cambio de lugar (cueva, barco) no es movimiento.
    if (Math.hypot(dx, dz) > 5) {
      this.heroVel = { x: 0, z: 0 };
      return;
    }
    const k = Math.min(1, dt * 8);
    this.heroVel.x += (dx / dt - this.heroVel.x) * k;
    this.heroVel.z += (dz / dt - this.heroVel.z) * k;
  }

  private tryStartBossLeap(
    e: ActiveEnemy,
    dt: number,
    hero: HeroDamageInterface,
    distHero: number,
    combat: CombatAndFX,
    getGroundY: (x: number, z: number) => number,
  ): boolean {
    e.bossLeapCooldown = Math.max(0, e.bossLeapCooldown - dt);
    const ranges = getGuardianPursuitRanges(e.leashRadius, e.attackRange, e.locationKey, e.provokedTimer > 0);
    const heroInSanctuary = e.locationKey === 'main' && Math.hypot(hero.pos.x, hero.pos.z) < 34;
    const heroIsTarget =
      hero.isAlive() &&
      !heroInSanctuary &&
      distHero < Math.max(ranges.aggroRange, BOSS_LEAP.maxRange) &&
      Math.hypot(hero.pos.x - e.homePos.x, hero.pos.z - e.homePos.z) < ranges.leashRadius;
    if (!shouldBossLeap(distHero, e.bossLeapCooldown, heroIsTarget)) return false;

    const home = { x: e.homePos.x, z: e.homePos.z };
    const to = clampLeapLanding(home, predictLeapTarget({ x: hero.pos.x, z: hero.pos.z }, this.heroVel), ranges.leashRadius);
    e.bossLeap = { stage: 'windup', timer: BOSS_LEAP.windup, from: { x: e.pos.x, z: e.pos.z }, to };
    e.bossLeapCooldown = BOSS_LEAP.cooldownByPhase[e.bossPhase - 1];
    e.rig.root.rotation.y = Math.atan2(to.x - e.pos.x, to.z - e.pos.z);
    combat.spawnGroundRing(to.x, getGroundY(to.x, to.z), to.z, BOSS_LEAP.radius, 0xff2b3a, BOSS_LEAP.windup + BOSS_LEAP.airTime, undefined, true);
    return true;
  }

  private updateBossLeap(
    e: ActiveEnemy,
    dt: number,
    hero: HeroDamageInterface,
    soldiers: AlliedSoldier[],
    buildings: BuildingSystem,
    combat: CombatAndFX,
    audio: AudioManager,
    getGroundY: (x: number, z: number) => number,
  ): void {
    const leap = e.bossLeap!;
    leap.timer -= dt;
    if (leap.stage === 'windup') {
      if (leap.timer <= 0) {
        leap.stage = 'air';
        leap.timer = BOSS_LEAP.airTime;
      }
      return;
    }

    const t = Math.min(1, 1 - leap.timer / BOSS_LEAP.airTime);
    e.pos.x = leap.from.x + (leap.to.x - leap.from.x) * t;
    e.pos.z = leap.from.z + (leap.to.z - leap.from.z) * t;
    e.pos.y = getGroundY(e.pos.x, e.pos.z) + Math.sin(t * Math.PI) * BOSS_LEAP.arcHeight;
    if (t < 1) return;

    e.pos.y = getGroundY(e.pos.x, e.pos.z);
    e.bossLeap = null;
    audio.playBossStomp();
    combat.addShake(0.5);
    combat.spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z), 0xff6b35, 24, 9.5, 1.2, 0.55);
    const dmg = Math.round(e.damage * BOSS_LEAP.damageMult);
    if (hero.isAlive() && Math.hypot(hero.pos.x - e.pos.x, hero.pos.z - e.pos.z) <= BOSS_LEAP.radius) {
      hero.takeDamage(dmg);
    }
    for (const sol of soldiers) {
      if (sol.alive && Math.hypot(sol.pos.x - e.pos.x, sol.pos.z - e.pos.z) <= BOSS_LEAP.radius) {
        buildings.damageSoldier(sol, Math.round(dmg * 0.85), combat, false, e.type);
      }
    }
  }

  /**
   * Strict Leash Guardian AI:
   * Guards chests in Outer Zones, Caves, and Remote Islands.
   * Engages the Hero or Expedition Soldiers within aggro range using full role mechanics,
   * NEVER chases past leashRadius or into the Castle village safe zone!
   */
  private updateLeashedGuardian(
    e: ActiveEnemy,
    dt: number,
    elapsed: number,
    hero: HeroDamageInterface,
    soldiers: AlliedSoldier[],
    buildings: BuildingSystem,
    combat: CombatAndFX,
    audio: AudioManager,
    getGroundY: (x: number, z: number) => number,
    clampPos: (x: number, z: number, pad: number) => Vec2,
  ): void {
    e.attackTimer = Math.max(0, e.attackTimer - dt);
    e.provokedTimer = Math.max(0, e.provokedTimer - dt);
    e.timeSinceDamaged = Math.min(99, e.timeSinceDamaged + dt);
    const cfg = ENEMIES[e.type];
    const distHome = Math.hypot(e.homePos.x - e.pos.x, e.homePos.z - e.pos.z);
    const { aggroRange, leashRadius } = getGuardianPursuitRanges(
      e.leashRadius,
      e.attackRange,
      e.locationKey,
      e.provokedTimer > 0,
    );

    // Pick closest valid target (Hero or Expedition Soldier) inside leash & outside main castle sanctuary
    let targetKind: 'hero' | 'soldier' | null = null;
    let targetPos: THREE.Vector3 | null = null;
    let targetSoldier: AlliedSoldier | undefined;
    let bestDist = aggroRange;

    const heroInSanctuary = e.locationKey === 'main' && Math.hypot(hero.pos.x, hero.pos.z) < 34;
    if (hero.isAlive() && !heroInSanctuary) {
      const dh = Math.hypot(hero.pos.x - e.pos.x, hero.pos.z - e.pos.z);
      const heroDistFromHome = Math.hypot(hero.pos.x - e.homePos.x, hero.pos.z - e.homePos.z);
      if (dh < bestDist && heroDistFromHome < leashRadius) {
        bestDist = dh;
        targetKind = 'hero';
        targetPos = hero.pos;
      }
    }

    for (const s of soldiers) {
      if (!s.alive) continue;
      const ds = Math.hypot(s.pos.x - e.pos.x, s.pos.z - e.pos.z);
      const solDistHome = Math.hypot(s.pos.x - e.homePos.x, s.pos.z - e.homePos.z);
      if (ds < bestDist && solDistHome < leashRadius) {
        bestDist = ds;
        targetKind = 'soldier';
        targetPos = s.pos;
        targetSoldier = s;
      }
    }

    if (targetKind && targetPos && distHome < leashRadius + 1.5) {
      const dx = targetPos.x - e.pos.x;
      const dz = targetPos.z - e.pos.z;
      const dist = Math.hypot(dx, dz);
      e.rig.root.rotation.y = Math.atan2(dx, dz);

      if (dist <= e.attackRange + 0.75) {
        if (e.attackTimer <= 0) {
          e.attackTimer = e.attackCooldown;
          if (cfg.projectileKind) {
            this.fireEnemyProjectile(
              e,
              cfg.projectileKind,
              { kind: targetKind, pos: targetPos, soldier: targetSoldier },
              buildings,
              soldiers,
              hero,
              combat,
              audio,
              undefined,
            );
          } else if (targetKind === 'hero') {
            hero.takeDamage(e.damage);
          } else if (targetSoldier) {
            buildings.damageSoldier(targetSoldier, e.damage, combat, false, e.type);
          }
        }
        // Skirmisher / ranged guardian kites sideways inside its leash
        if ((cfg.role === 'skirmisher' || cfg.role === 'ranged') && dist < 5.4 && dist > 0.01 && distHome < leashRadius - 1.2) {
          const nx = dx / dist;
          const nz = dz / dist;
          const perpX = -nz * e.strafeDir;
          const perpZ = nx * e.strafeDir;
          const kiteStep = e.speed * e.slowFactor * 0.58 * dt;
          e.pos.x += (-nx * 0.55 + perpX * 0.8) * kiteStep;
          e.pos.z += (-nz * 0.55 + perpZ * 0.8) * kiteStep;
          e.walkCycle += kiteStep * 1.7;
        }
      } else {
        const step = e.speed * e.slowFactor * dt;
        e.pos.x += (dx / dist) * step;
        e.pos.z += (dz / dist) * step;
        e.walkCycle += step * 1.8;
      }
    } else if (distHome > 1.2) {
      // Disengage & return briskly to guard chest/post
      const dx = e.homePos.x - e.pos.x;
      const dz = e.homePos.z - e.pos.z;
      const step = Math.min(distHome, e.speed * 1.15 * dt);
      e.pos.x += (dx / distHome) * step;
      e.pos.z += (dz / distHome) * step;
      e.rig.root.rotation.y = Math.atan2(dx, dz);
      e.walkCycle += step * 1.7;
      // Anti-cheese reset: while retreating uncontested after hero fled, begin recovering HP
      if (e.hp < e.maxHp && e.timeSinceDamaged > 2.2) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.1 * dt);
        if (e.isBoss) {
          e.bossPhase = computeBossPhase(e.hp, e.maxHp);
          if (e.bossPhase < 3) {
            e.speed = e.baseSpeed;
            e.damage = e.baseDamage;
          }
        }
        this.updateEnemyHpBar(e);
      }
    } else if (e.hp < e.maxHp && e.timeSinceDamaged > 2.5) {
      // Disengaged wild guardian/boss back at its post recovers quickly once hero leaves combat
      e.provokedTimer = 0;
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.18 * dt);
      if (e.isBoss) {
        e.bossPhase = computeBossPhase(e.hp, e.maxHp);
        if (e.bossPhase < 3) {
          e.speed = e.baseSpeed;
          e.damage = e.baseDamage;
        }
      }
      this.updateEnemyHpBar(e);
    }

    const clamped = clampPos(e.pos.x, e.pos.z, e.isFlying ? -0.6 : e.radius * 0.55);
    e.pos.x = clamped.x;
    e.pos.z = clamped.z;
    e.pos.y = getGroundY(e.pos.x, e.pos.z);

    const bob = e.isFlying ? Math.sin(elapsed * 4 + e.id) * 0.3 : Math.abs(Math.sin(e.walkCycle)) * 0.1;
    e.rig.root.position.set(e.pos.x, e.pos.y + bob, e.pos.z);
    e.rig.visualGroup.rotation.z = Math.sin(elapsed * 2 + e.id) * 0.04;
  }

  // Si un tramo en pie le tapa el camino a un enemigo de tierra, busca un hueco cercano o ataca ese tramo.
  // Los enemigos a distancia que ya tienen el objetivo a su alcance disparan por encima de la muralla.
  private planAroundWall(
    e: ActiveEnemy,
    target: NightTarget,
    targetInRange: boolean,
    buildings: BuildingSystem,
  ): { kind: 'attack'; segment: WallSegmentState } | { kind: 'detour'; goal: Vec2 } | null {
    const wall = buildings.wall;
    if (e.isFlying || !wall.hasWall()) return null;
    if (targetInRange && ENEMIES[e.type].projectileKind) return null;

    let goal: Vec2 = target.pos;
    if (target.kind === 'castle' && e.waypointIndex < e.waypoints.length) {
      goal = e.waypoints[e.waypointIndex];
    }
    const blocking = findBlockingSegment(e.pos, goal, wall.segments);
    if (!blocking) return null;

    const gap = nearestWallGap(e.pos, wall.segments, WALL_GAP_SEARCH_RADIUS);
    if (gap && !findBlockingSegment(e.pos, gap, wall.segments)) {
      return { kind: 'detour', goal: gap };
    }
    return { kind: 'attack', segment: blocking };
  }

  private stepToward(e: ActiveEnemy, x: number, z: number, dt: number): void {
    const mdx = x - e.pos.x;
    const mdz = z - e.pos.z;
    const mDist = Math.hypot(mdx, mdz) || 1;
    const moveStep = e.speed * e.slowFactor * this.weatherSpeedMult * dt;
    e.pos.x += (mdx / mDist) * Math.min(moveStep, mDist);
    e.pos.z += (mdz / mDist) * Math.min(moveStep, mDist);
    e.rig.root.rotation.y = Math.atan2(mdx, mdz);
    e.walkCycle += moveStep * 1.8;
  }

  private attackWallSegment(
    e: ActiveEnemy,
    segment: WallSegmentState,
    point: Vec2,
    buildings: BuildingSystem,
    soldiers: AlliedSoldier[],
    hero: HeroDamageInterface,
    combat: CombatAndFX,
    audio: AudioManager,
    onBuildingPermanentLoss: (name: string) => void,
  ): void {
    const cfg = ENEMIES[e.type];
    const gy = groundHeightAt(point.x, point.z, this.biomeId);
    if (cfg.projectileKind) {
      this.fireEnemyProjectile(
        e,
        cfg.projectileKind,
        { kind: 'wall', pos: new THREE.Vector3(point.x, gy + 1.2, point.z), wallSegment: segment },
        buildings,
        soldiers,
        hero,
        combat,
        audio,
        onBuildingPermanentLoss,
      );
      return;
    }
    const dmg = e.type === 'brute' ? Math.round(e.damage * 1.85) : e.damage;
    buildings.wall.damageSegment(segment, dmg);
    combat.spawnBurst(new THREE.Vector3(point.x, gy + 1.3, point.z), 0xd6d3d1, 5, 4, 0.6, 0.28);
  }

  private pickNightTarget(
    e: ActiveEnemy,
    buildings: BuildingSystem,
    soldiers: AlliedSoldier[],
    hero: HeroDamageInterface,
  ): NightTarget {
    const cfg = ENEMIES[e.type];
    const priority = cfg.targetPriority;
    const shoots = Boolean(cfg.projectileKind);

    // En la batalla final el grueso del ejército busca pelea en campo abierto, lejos de la aldea.
    if (e.mainForce && Math.hypot(e.pos.x, e.pos.z) > 60) {
      let near: NightTarget | null = null;
      let nearD = shoots ? 21 : 16;
      if (hero.isAlive()) {
        const dh = Math.hypot(hero.pos.x - e.pos.x, hero.pos.z - e.pos.z);
        if (dh < nearD) {
          nearD = dh;
          near = { kind: 'hero', pos: hero.pos, extraRadius: 0.8 };
        }
      }
      for (const s of soldiers) {
        if (!s.alive) continue;
        const ds = Math.hypot(s.pos.x - e.pos.x, s.pos.z - e.pos.z);
        if (ds < nearD) {
          nearD = ds;
          near = { kind: 'soldier', pos: s.pos, extraRadius: 0.7, soldier: s };
        }
      }
      if (near) return near;
    }

    // Berserkers aggressively dive Hero & Allied Archers/Soldiers!
    if (e.type === 'berserker') {
      if (hero.isAlive()) {
        const dh = Math.hypot(hero.pos.x - e.pos.x, hero.pos.z - e.pos.z);
        if (dh < 15.5) {
          return { kind: 'hero', pos: hero.pos, extraRadius: 0.8 };
        }
      }
      let bestSol: AlliedSoldier | null = null;
      let bestScore = 13.5;
      for (const s of soldiers) {
        if (!s.alive || !canEnemyReach(s.onWall, e.isFlying, shoots)) continue;
        const ds = Math.hypot(s.pos.x - e.pos.x, s.pos.z - e.pos.z);
        const weight = s.isRanged ? 0.65 : 1.0;
        if (ds * weight < bestScore) {
          bestScore = ds * weight;
          bestSol = s;
        }
      }
      if (bestSol) {
        return { kind: 'soldier', pos: bestSol.pos, extraRadius: 0.7, soldier: bestSol };
      }
    }

    // El lancero busca primero a la caballería y a las bestias.
    if (e.type === 'lancer') {
      let prey: AlliedSoldier | null = null;
      let preyD = 16;
      for (const s of soldiers) {
        if (!s.alive || hunterMultiplier('lancer', s.unitType) === 1 || !canEnemyReach(s.onWall, false, false)) continue;
        const ds = Math.hypot(s.pos.x - e.pos.x, s.pos.z - e.pos.z);
        if (ds < preyD) {
          preyD = ds;
          prey = s;
        }
      }
      if (prey) return { kind: 'soldier', pos: prey.pos, extraRadius: 0.7, soldier: prey };
    }

    if (!e.isFlying && priority !== 'economy' && priority !== 'walls') {
      if (hero.isAlive()) {
        const dh = Math.hypot(hero.pos.x - e.pos.x, hero.pos.z - e.pos.z);
        if (dh < (priority === 'ranged' ? 14.5 : 7.5)) {
          return { kind: 'hero', pos: hero.pos, extraRadius: 0.8 };
        }
      }
      let nearSol: AlliedSoldier | null = null;
      let nearSolD = priority === 'ranged' ? 12.5 : 6.5;
      for (const s of soldiers) {
        if (!s.alive || !canEnemyReach(s.onWall, e.isFlying, shoots)) continue;
        const ds = Math.hypot(s.pos.x - e.pos.x, s.pos.z - e.pos.z);
        if (ds < nearSolD) {
          nearSolD = ds;
          nearSol = s;
        }
      }
      if (nearSol) {
        return { kind: 'soldier', pos: nearSol.pos, extraRadius: 0.7, soldier: nearSol };
      }
    }

    if (!e.isFlying) {
      let nearWall: FoundationSlot | null = null;
      let nearWallD = priority === 'walls' ? 24 : 7.2;
      for (const f of buildings.foundations) {
        if (f.buildingType !== 'wall') continue;
        const dw = Math.hypot(f.pos.x - e.pos.x, f.pos.z - e.pos.z);
        if (dw < nearWallD) {
          nearWallD = dw;
          nearWall = f;
        }
      }
      if (nearWall) {
        return { kind: 'building', pos: nearWall.pos, extraRadius: 2.3, building: nearWall };
      }
    }

    let bestBuilding: FoundationSlot | null = null;
    let bestScore = Infinity;

    for (const f of buildings.foundations) {
      if (!f.buildingType) continue;
      if (e.isFlying && f.buildingType === 'wall') continue;
      const d = Math.hypot(f.pos.x - e.pos.x, f.pos.z - e.pos.z);
      const cat = BUILDINGS[f.buildingType].category;

      let weight = 1.0;
      if (priority === 'economy' && cat === 'economy') weight = 0.45;
      else if (priority === 'walls' && cat === 'defense') weight = 0.55;
      else if (priority === 'ranged' && cat === 'defense') weight = 0.65;
      else if (priority === 'castle' && e.isFlying && cat === 'defense') weight = 0.75;

      const score = d * weight;
      const detectRadius = priority === 'economy' ? 28 : 19;
      if (d < detectRadius && score < bestScore) {
        bestScore = score;
        bestBuilding = f;
      }
    }

    if (bestBuilding) {
      return { kind: 'building', pos: bestBuilding.pos, extraRadius: 2.2, building: bestBuilding };
    }

    return { kind: 'castle', pos: buildings.castlePos, extraRadius: 5.0 };
  }

  private fireEnemyProjectile(
    e: ActiveEnemy,
    kind: 'darkBolt' | 'javelin' | 'arrow' | 'fireBomb',
    target: {
      kind: 'castle' | 'building' | 'soldier' | 'hero' | 'wall';
      pos: THREE.Vector3;
      building?: FoundationSlot;
      soldier?: AlliedSoldier;
      wallSegment?: WallSegmentState;
    },
    buildings: BuildingSystem,
    soldiers: AlliedSoldier[],
    hero: HeroDamageInterface,
    combat: CombatAndFX,
    audio: AudioManager,
    onBuildingPermanentLoss?: (name: string) => void,
  ): void {
    const cfg = ENEMIES[e.type];
    if (kind === 'arrow' || kind === 'javelin') audio.playBowShot();
    else audio.playArcaneCast();

    const start = e.pos.clone().add(new THREE.Vector3(0, 1.85, 0));
    const dest = target.pos.clone().add(new THREE.Vector3(0, 1.15, 0));
    const speed = kind === 'arrow' ? 34 : kind === 'javelin' ? 26 : kind === 'fireBomb' ? 17 : 20;
    const arcHeight = kind === 'fireBomb' ? 3.4 : kind === 'javelin' ? 1.25 : kind === 'arrow' ? 0.55 : 0.8;
    const splash = kind === 'fireBomb' ? (cfg.splashRadius ?? 3.5) : 0;

    const burstColor =
      kind === 'fireBomb' ? 0xf97316 : kind === 'javelin' ? 0xf59e0b : kind === 'arrow' ? 0x38bdf8 : 0xc084fc;

    if (kind === 'fireBomb' && splash > 0) {
      const flightDur = Math.max(0.32, start.distanceTo(dest) / speed);
      combat.spawnGroundRing(target.pos.x, target.pos.y, target.pos.z, splash, 0xf97316, flightDur, undefined, true);
    }

    combat.spawnProjectile({
      kind,
      start,
      targetPos: dest,
      speed,
      arcHeight,
      damage: e.damage,
      splashRadius: splash,
      fromEnemy: true,
      onImpact: (pos) => {
        combat.spawnBurst(
          pos,
          burstColor,
          kind === 'fireBomb' ? 16 : 7,
          kind === 'fireBomb' ? 7.5 : 4.8,
          kind === 'fireBomb' ? 1.0 : 0.65,
          kind === 'fireBomb' ? 0.45 : 0.3,
        );

        if (kind === 'fireBomb' && splash > 0) {
          combat.addShake(0.14);
          if (hero.isAlive() && Math.hypot(hero.pos.x - pos.x, hero.pos.z - pos.z) <= splash) {
            hero.takeDamage(e.damage);
          }
          for (const sol of troopsInBlast(soldiers, pos, splash)) buildings.damageSoldier(sol, e.damage, combat, true, e.type);
          if (!e.isWildGuardian && onBuildingPermanentLoss) {
            for (const f of buildings.foundations) {
              if (f.buildingType && Math.hypot(f.pos.x - pos.x, f.pos.z - pos.z) <= splash + 1.5) {
                buildings.damageFoundation(f, e.damage, combat, onBuildingPermanentLoss);
              }
            }
            if (Math.hypot(pos.x, pos.z) <= splash + 4.8) {
              buildings.damageCastle(e.damage, combat);
            }
          }
          if (target.kind === 'wall' && target.wallSegment) {
            buildings.wall.damageSegment(target.wallSegment, e.damage);
          }
          return;
        }

        if (target.kind === 'hero' && hero.isAlive() && Math.hypot(hero.pos.x - pos.x, hero.pos.z - pos.z) < 2.4) {
          hero.takeDamage(e.damage);
        } else if (target.kind === 'building' && target.building && onBuildingPermanentLoss) {
          buildings.damageFoundation(target.building, e.damage, combat, onBuildingPermanentLoss);
        } else if (target.kind === 'soldier' && target.soldier && target.soldier.alive) {
          buildings.damageSoldier(target.soldier, e.damage, combat, true, e.type);
        } else if (target.kind === 'castle') {
          buildings.damageCastle(e.damage, combat);
        } else if (target.kind === 'wall' && target.wallSegment) {
          buildings.wall.damageSegment(target.wallSegment, e.damage);
        }
      },
    });
  }

  private performEnemyAttack(
    e: ActiveEnemy,
    target: {
      kind: 'castle' | 'building' | 'soldier' | 'hero';
      pos: THREE.Vector3;
      building?: FoundationSlot;
      soldier?: AlliedSoldier;
    },
    buildings: BuildingSystem,
    soldiers: AlliedSoldier[],
    hero: HeroDamageInterface,
    combat: CombatAndFX,
    audio: AudioManager,
    onBuildingPermanentLoss: (name: string) => void,
  ): void {
    const cfg = ENEMIES[e.type];
    if (cfg.projectileKind) {
      this.fireEnemyProjectile(
        e,
        cfg.projectileKind,
        target,
        buildings,
        soldiers,
        hero,
        combat,
        audio,
        onBuildingPermanentLoss,
      );
      return;
    }

    const dmg =
      e.type === 'brute' && target.building?.buildingType === 'wall'
        ? Math.round(e.damage * 1.85)
        : e.damage;

    if (target.kind === 'hero') {
      hero.takeDamage(dmg);
    } else if (target.kind === 'soldier' && target.soldier) {
      buildings.damageSoldier(target.soldier, dmg, combat, false, e.type);
    } else if (target.kind === 'building' && target.building) {
      buildings.damageFoundation(target.building, dmg, combat, onBuildingPermanentLoss);
      combat.spawnBurst(target.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xd6d3d1, 5, 4, 0.6, 0.28);
    } else {
      buildings.damageCastle(dmg, combat);
      combat.spawnBurst(new THREE.Vector3(0, buildings.castlePos.y + 2.4, 0), 0xf87171, 7, 5, 0.7, 0.32);
    }
  }

  // Quita el modelo y libera su geometría. Los materiales no: comparten programa y habría que recompilarlo.
  private removeModel(e: ActiveEnemy): void {
    this.root.remove(e.rig.root);
    e.rig.root.traverse((obj) => (obj as THREE.Mesh).geometry?.dispose());
  }

  public dispose(): void {
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material.dispose();
      }
    });
  }
}
