// ============================================================================
// BASTIÓN DEL ALBA — GameEngine (Main Three.js Scene, Loop & Orchestrator)
// Exact Control Rebinds, Free Foundation Placement Ghost, Enterable 3D Caves,
// Animated 3D Boat Sailing to Remote Islands, Difficulty Modes & Missions
// ============================================================================

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { applyAtmosphere } from './Atmosphere';
import { rollAttackPlan, spreadWave, type AttackPlan } from './AttackPlan';
import { AudioManager } from './AudioManager';
import { BuildingSystem } from './BuildingSystem';
import { closeLook, CloseSky } from './closeLook';
import { isCameraBlocked, type CameraSpace } from './CameraObstacles';
import { GrassField } from './GrassField';
import { CameraRig, getResponsiveFov, type ViewArea } from './CameraRig';
import { CombatAndFX } from './CombatAndFX';
import { castCommanderSkill } from './CommanderSkills';
import {
  canCompleteMission,
  canRepeatDay,
  isAtMission,
  missionOfDay,
  missionPoint,
  pendingMission,
  sealedChestDay,
  type CampaignDay,
} from './Campaign';
import { BIOMES, BUILDINGS, DIFFICULTIES, FACTIONS, getMissions, WEAPONS } from './config';
import { EnemyManager, type ActiveEnemy } from './EnemyManager';
import { loadHeroModel } from './HeroGltfBody';
import { HeroController } from './HeroController';
import { InputController, type GameplayKeyAction, type InputHost, type WallPointerPhase } from './InputController';
import {
  buildBoatOptions,
  buildMinimapSnapshot,
  buildMissionSnapshot,
  buildSelectedFoundationInfo,
  getNearbyInteractHint,
} from './HudSnapshots';
import {
  COMMANDERS,
  DAWN_EVENTS,
  LORD_UPGRADES,
  MAX_RELIC_SLOTS,
  RELICS,
  WEATHERS,
} from './phase4Data';
import { addLordXp, applyDawnOptionBonuses, queueLordLevelUps } from './Phase4Progression';
import { createPlacementPreviewPad } from './ProceduralModels';
import {
  armyUpkeepCost,
  clampToPlayableIsland,
  computeCrownBankingOnDawn,
  computeDawnCrownReward,
  computePhase4Modifiers,
  countRemainingChestGuardians,
  generateWaveDefinition,
  getBuildingActionCost,
  getChestCycleScaling,
  getChestRespawnCycle,
  getDangerZoneAt,
  getDaysUntilNextChestRespawn,
  getFoundationCost,
  getHeroDashCooldown,
  getStartingGold,
  getTerrainRegionAt,
  getXpRequiredForLordLevel,
  getControlKeyLabels,
  groundHeightAt,
  isInsideSwampLakeAmbush,
  pickDawnEvent,
  rollDawnWeather,
  rollLordUpgradeChoices,
  rollRelicDrop,
  shouldShowSoloDangerWarning,
  summarizeSavedActiveRun,
  summarizeWave,
  getAmbushLake,
  validateFoundationPlacement,
  type Phase4EventAccumulatedBonuses,
} from './rules';
import { chooseRunToPersist, readRunProgress, readRunStats } from './RunPersistence';
import { SaveManager } from './SaveManager';
import type {
  AllyUnitType,
  BiomeId,
  BoatTravelOption,
  BuildingType,
  CommanderId,
  ControlScheme,
  DangerZoneInfo,
  DawnEventConfig,
  DayCheckpoint,
  DayNightPhase,
  DifficultyId,
  FloatingNumberItem,
  GameScreenState,
  HudSnapshot,
  LordUpgradeId,
  MinimapSnapshot,
  MissionProgressItem,
  Phase4RuntimeModifiers,
  RelicId,
  RunStats,
  SaveData,
  SavedActiveRun,
  SaveSlotId,
  SaveSlotInfo,
  SelectedFoundationInfo,
  AssaultInfo,
  FinalBattleInfo,
  SquadFormation,
  SquadOrder,
  UpgradeId,
  Vec2,
  WallDraftInfo,
  WallInfo,
  WaveDefinition,
  WeaponId,
  WeatherId,
  WorldZoneLocation,
} from './types';
import { WeatherFX } from './WeatherFX';
import { TOWER_WEAPONS, isTowerWeapon } from './towers';
import { getCaveExitSpawn, getGlideDuration, getGlidePose, getSailingPoseOnPath, getVoyageDuration, planVoyage } from './Voyage';
import {
  WALL_HALF_THICKNESS,
  WALL_TURRET_COST,
  WALL_SEGMENT_CAP,
  checkWallLayout,
  distancePointToSegment,
  resolveWallCollision,
  wallBuildCost,
  wallViewCircle,
  wallRepairCost,
  wallSegmentMaxHp,
  wallDefenseCounts,
  wallUpgradeCost,
  type WallLayoutCheck,
} from './WallPlan';
import { WorldGenerator, type WorldChest } from './WorldGenerator';
import { pointAlongPath, progressAlongPath } from './ArmyFormation';
import { getWorldShape } from './maps';
import {
  FINAL_BATTLE,
  finalStage,
  generateFinalWave,
  getEnemyLord,
  isAssaultOpen,
  shouldRetreat,
  structureMaxHp,
  type EnemyLord,
  type StructureKind,
} from './FinalBattle';
import {
  blockClosedGates,
  clampOutsideFortress,
  distanceToFortress,
  FORTRESS_ARCHERS,
  FortressArchers,
  fortressGates,
  fortressStep,
  gateNormal,
} from './FortressArchers';
import { clampToLocation, findInteractTarget, getGroundYAt, getLocationKey, getLocationLabel } from './WorldLocation';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onMinimapUpdate: (minimap: MinimapSnapshot) => void;
  onFloatingNumber: (item: FloatingNumberItem) => void;
  onSaveChange: (save: SaveData) => void;
}

interface SailingState {
  targetId: 'main' | string;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  path: Vec2[];
  disembarkPos: THREE.Vector3;
  progress: number;
  duration: number;
  wakeTimer: number;
  // En planeador (Cráter) en vez de barco.
  glide: boolean;
}

interface FinalBattleState {
  lord: EnemyLord;
  // Cuántos salieron por el centro al empezar.
  initial: number;
  openGates: number[];
  retreated: boolean;
  // El jugador ya llegó al asedio alguna vez.
  reached: boolean;
  sallied: boolean;
  awayTimer: number;
  castleDown: boolean;
  wonTimer: number;
  heroWasAlive: boolean;
}

const _closeAim = new THREE.Vector3();
const SKY_CLOUDS: Record<WeatherId, number> = { clear: 0.35, rain: 1, fog: 0.9, blood_moon: 0.6, golden_dawn: 0.5 };

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTex: THREE.Texture | null = null;
  private resizeObserver: ResizeObserver | null = null;

  // Lighting Rig
  private dirLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private villageTorchLight: THREE.PointLight;
  private fog: THREE.FogExp2;

  // Core Subsystems
  public saveManager = new SaveManager();
  public audio: AudioManager;
  private world!: WorldGenerator;
  private buildings!: BuildingSystem;
  private enemies!: EnemyManager;
  private hero!: HeroController;
  private combat!: CombatAndFX;

  // Placement Ghost Preview
  private placementGhost: {
    group: THREE.Group;
    discMat: THREE.MeshStandardMaterial;
    ringMat: THREE.MeshStandardMaterial;
  };
  private placingFoundation = false;
  private placementValid = false;
  private placementReason: string | null = null;
  private placementPos = new THREE.Vector3();

  // Muralla en trazado: primero se coloca la puerta y después se dibuja desde ella.
  private wallDraft: {
    stage: 'gate' | 'path';
    gate: Vec2 | null;
    path: Vec2[];
    drawing: boolean;
    // Puntos que había al empezar el trazo; null si ese mismo toque colocó la puerta.
    strokeStart: number | null;
    check: WallLayoutCheck | null;
  } | null = null;
  private wallMenuOpen = false;
  private turretPlacing = false;
  private fullMapOpen = false;

  // Game State Machine
  private screen: GameScreenState = 'title';
  private biomeId: BiomeId = 'emerald';
  private difficulty: DifficultyId = 'normal';
  private isInfinite = false;
  private phase: DayNightPhase = 'day';
  private night = 1;
  private currentWave: WaveDefinition | null = null;
  private gold = 38;
  private gameSpeed: 1 | 2 = 1;
  private nightBlend = 0;
  private battleAtNight = true;
  private dawnTimer = 0;

  // World Location, Sailing, Missions, Checkpoints & Chest Respawn Cycle
  private location: WorldZoneLocation = { kind: 'main' };
  private sailing: SailingState | null = null;
  private archers!: FortressArchers;
  private archerWarningTimer = 0;
  private assaultMenuOpen = false;
  private battleMenuOpen = false;
  private finalBattle: FinalBattleState | null = null;
  private boatMenuOpen = false;
  private completedMissionIds = new Set<string>();
  // Misiones a cuyo lugar ya llegó el héroe; solo sirve para marcar el primer paso.
  private reachedMissionIds = new Set<string>();
  private dayCheckpoint: SavedActiveRun | null = null;
  private chestRespawnCycle = 0;
  private lakeAmbushTriggeredCycle = -1;
  private lakeAmbushActive = false;
  private modalPaused = false;

  // Run Statistics & Provisional Crowns (banked at Dawn / Victory)
  private pendingCrowns = 0;
  private runElapsed = 0;
  private runEnemiesDefeated = 0;
  private runChestsOpened = 0;
  private runGoldEarned = 0;
  private runCrownsEarned = 0;
  private runStats: RunStats | null = null;
  private defeatBeatTimer = 0;

  // UI Contextual State
  private selectedFoundationId: string | null = null;
  private bannerMessage: string | null = null;
  private bannerTimer = 0;

  // Phase 4: Commander, Relics (6 slots), Lord Leveling, Weather 3D & Dawn Events
  private weatherFX!: WeatherFX;
  private commanderId: CommanderId = 'aldric';
  private commanderSkillCooldown = 0;
  private commanderBuffTimer = 0;
  private relics: RelicId[] = [];
  private lordLevel = 1;
  private lordXp = 0;
  private lordUpgrades: Partial<Record<LordUpgradeId, number>> = {};
  private pendingLordChoices: LordUpgradeId[] = [];
  // Niveles subidos cuya mejora todavía no se ofreció: se ofrecen una tras otra para que ninguna se pierda.
  private queuedLordLevelUps = 0;
  private weatherId: WeatherId = 'clear';
  private activeDawnEvent: DawnEventConfig | null = null;
  private seenDawnEventIds: string[] = [];
  private hadArmy = false;
  private eventBonuses: Phase4EventAccumulatedBonuses = {
    supplies: 0,
    heroMaxHp: 0,
    allyDamage: 0,
    allyHp: 0,
    towerDamage: 0,
  };
  private nextWaveHpReduction = 0;
  private phase4Mods!: Phase4RuntimeModifiers;

  private attackPlan: AttackPlan | null = null;
  private cameraRig: CameraRig;
  private closeSky = new CloseSky();
  private grass: GrassField | null = null;
  private input: InputController;

  // Loop & Timers
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudThrottleTimer = 0;
  private minimapThrottleTimer = 0;
  private viewportW = 1280;
  private viewportH = 720;

  // Carga en segundo plano el modelo 3D del comandante elegido; si el héroe ya existe, se le pone al terminar.
  private loadCommanderModel(id: CommanderId): void {
    void loadHeroModel(id).then((asset) => {
      if (asset && !this.disposed && this.hero?.commanderId === id) this.hero.attachGltfBody(asset);
    });
  }

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    const initialSave = this.saveManager.getData();
    this.difficulty = initialSave.settings.difficulty;
    this.audio = new AudioManager(initialSave.settings.muted);
    this.loadCommanderModel(initialSave.settings.commanderId ?? 'aldric');

    this.isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const isMobileLike =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      window.innerWidth < 820;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !isMobileLike,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, isMobileLike ? 1.5 : 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const rect = container.getBoundingClientRect();
    this.viewportW = Math.max(320, rect.width || window.innerWidth);
    this.viewportH = Math.max(240, rect.height || window.innerHeight);
    this.renderer.setSize(this.viewportW, this.viewportH);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(BIOMES.emerald.palette.fogDay, 0.004);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(BIOMES.emerald.palette.skyDay);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      getResponsiveFov(this.viewportW, this.viewportH),
      this.viewportW / this.viewportH,
      0.5,
      940,
    );
    this.cameraRig = new CameraRig(this.camera);
    this.scene.add(this.closeSky.mesh);
    this.input = new InputController(this.renderer.domElement, this.camera, this.cameraRig, this.createInputHost());

    this.hemiLight = new THREE.HemisphereLight(
      BIOMES.emerald.palette.hemiSkyDay,
      BIOMES.emerald.palette.hemiGroundDay,
      0.82,
    );
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(BIOMES.emerald.palette.sunDay, 1.85);
    this.dirLight.position.set(34, 52, 28);
    this.dirLight.castShadow = !this.isSoftwareGl;
    const shadowSize = isMobileLike ? 768 : 1024;
    this.dirLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.dirLight.shadow.camera.left = -56;
    this.dirLight.shadow.camera.right = 56;
    this.dirLight.shadow.camera.top = 56;
    this.dirLight.shadow.camera.bottom = -56;
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 170;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.02;
    this.scene.add(this.dirLight);

    this.villageTorchLight = new THREE.PointLight(0xffa73b, 0.4, 52, 1.3);
    this.villageTorchLight.position.set(0, 9.5, 4);
    this.scene.add(this.villageTorchLight);

    this.placementGhost = createPlacementPreviewPad();
    this.scene.add(this.placementGhost.group);

    this.weatherFX = new WeatherFX(this.isSoftwareGl);
    this.scene.add(this.weatherFX.root);

    this.combat = new CombatAndFX(
      this.scene,
      (item) => this.callbacks.onFloatingNumber(item),
      (goldVal, pos) => {
        this.addGold(goldVal, pos);
      },
    );
    this.loadBiomeWorld('emerald', false, true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.syncBodyState('title');
    this.emitHud();
    this.emitMinimap();
    this.callbacks.onSaveChange({ ...this.saveManager.getData() });

    this.lastTime = performance.now();
    this.tick();
  }

  private syncBodyState(state: GameScreenState): void {
    this.screen = state;
    document.body.dataset.state = state;
  }

  // --------------------------------------------------------------------------
  // LOCATION HELPERS (Main Island / Cave Room / Remote Boat Island)
  // --------------------------------------------------------------------------

  private getCurrentLocationKey(): string {
    return getLocationKey(this.location);
  }

  private getLocationLabel(): string {
    return getLocationLabel(this.location, this.world, this.biomeId);
  }

  private getGroundYForLocation = (x: number, z: number): number =>
    getGroundYAt(this.location, this.world, this.biomeId, x, z);

  // Aliados y héroe: la muralla los frena pero la puerta los deja pasar.
  // Tampoco pueden entrar a la fortaleza enemiga.
  private clampPosForLocation = (x: number, z: number, pad: number): Vec2 => {
    const p = this.applyWallCollision(clampToLocation(this.location, this.world, this.biomeId, x, z, pad), pad, true);
    const f = this.world.layout.fortress;
    if (!f || this.location.kind !== 'main') return p;
    const open = this.finalBattle?.openGates ?? [];
    if (open.length === 0) return clampOutsideFortress(f, p.x, p.z, pad);
    const closed = fortressGates(this.world.layout).filter((_, i) => !open.includes(i));
    return blockClosedGates(f, closed, p.x, p.z, Math.abs(pad));
  };

  // Enemigos: la puerta también los frena. Los voladores (pad negativo) pasan por encima.
  private clampEnemyPosForLocation = (x: number, z: number, pad: number): Vec2 =>
    this.applyWallCollision(clampToLocation(this.location, this.world, this.biomeId, x, z, pad), pad, false);

  private applyWallCollision(p: Vec2, pad: number, allowGate: boolean): Vec2 {
    const wall = this.buildings?.wall;
    if (pad < 0 || this.location.kind !== 'main' || !wall?.hasWall()) return p;
    return resolveWallCollision(p.x, p.z, Math.abs(pad), wall.segments, allowGate);
  }

  // --------------------------------------------------------------------------
  // BIOME LOADING & MATCH START / RESET
  // --------------------------------------------------------------------------

  private loadBiomeWorld(biomeId: BiomeId, isInfinite: boolean, isTitlePreview: boolean): void {
    this.biomeId = biomeId;
    this.isInfinite = isInfinite;
    this.finalBattle = null;
    this.assaultMenuOpen = false;
    this.battleMenuOpen = false;
    const save = this.saveManager.getData();
    this.difficulty = save.settings.difficulty;

    if (this.world) {
      this.scene.remove(this.world.root);
      this.world.dispose();
    }
    if (this.buildings) {
      this.scene.remove(this.buildings.root);
      this.scene.remove(this.buildings.soldiersRoot);
      this.buildings.dispose();
    }
    if (this.enemies) {
      this.scene.remove(this.enemies.root);
      this.enemies.dispose();
    }
    if (this.archers) {
      this.scene.remove(this.archers.root);
      this.archers.dispose();
    }
    if (this.hero) {
      this.scene.remove(this.hero.rig.root);
    }
    this.combat.clearAll();

    this.world = new WorldGenerator(biomeId);
    this.scene.add(this.world.root);
    if (this.grass) {
      this.scene.remove(this.grass.mesh);
      this.grass.dispose();
    }
    this.grass = new GrassField(this.world.grassAt);
    this.scene.add(this.grass.mesh);

    this.buildings = new BuildingSystem(biomeId);
    this.buildings.wallThreatPortals = this.world.portals.map((p) => ({ x: p.pos.x, z: p.pos.z }));
    this.buildings.wall.onSegmentDestroyed = (segment) => {
      this.showBanner(segment.isGate ? '¡Derribaron la puerta de la muralla!' : '¡Un tramo de la muralla cayó!', 2.6);
    };
    const bridges = getWorldShape(biomeId)?.bridges ?? [];
    this.buildings.narrowPass = (p) => bridges.some((b) => distancePointToSegment(p, b.a, b.b) < b.width);
    this.scene.add(this.buildings.root);
    this.scene.add(this.buildings.soldiersRoot);

    this.enemies = new EnemyManager(biomeId, this.world.portals, this.difficulty);
    this.enemies.spawnWildGuardians(this.world.layout.outerZones);
    this.enemies.spawnCaveGuardians(this.world.layout.caves);
    this.enemies.spawnBoatIslandGuardians(this.world.layout.boatIslands);
    this.enemies.setActiveLocation('main');
    this.scene.add(this.enemies.root);
    this.enemies.onArmyAdvance = () => {
      if (this.location.kind === 'main') this.showBanner('¡El ejército enemigo está formado y avanza!', 2.6);
    };

    this.archers = new FortressArchers(this.world.layout, biomeId, this.difficulty);
    this.scene.add(this.archers.root);
    this.archerWarningTimer = 0;

    this.hero = new HeroController(biomeId, save);
    this.scene.add(this.hero.rig.root);

    this.location = { kind: 'main' };
    this.sailing = null;
    this.boatMenuOpen = false;
    this.placingFoundation = false;
    this.placementGhost.group.visible = false;
    this.wallDraft = null;
    this.wallMenuOpen = false;
    this.turretPlacing = false;
    this.fullMapOpen = false;
    this.cameraRig.endOverview();
    this.cameraRig.setViewArea(null);
    this.completedMissionIds.clear();
    this.reachedMissionIds.clear();
    this.dayCheckpoint = null;
    this.chestRespawnCycle = 0;
    this.lakeAmbushTriggeredCycle = -1;
    this.lakeAmbushActive = false;
    this.pendingCrowns = 0;
    this.modalPaused = false;

    // Reset Phase 4 run state
    this.commanderId = save.settings.commanderId ?? 'aldric';
    this.commanderSkillCooldown = 0;
    this.commanderBuffTimer = 0;
    this.relics = [];
    this.lordLevel = 1;
    this.lordXp = 0;
    this.lordUpgrades = {};
    this.pendingLordChoices = [];
    this.queuedLordLevelUps = 0;
    this.weatherId = 'clear';
    this.weatherFX.setWeather('clear');
    this.activeDawnEvent = null;
    this.seenDawnEventIds = [];
    this.eventBonuses = { supplies: 0, heroMaxHp: 0, allyDamage: 0, allyHp: 0, towerDamage: 0 };
    this.nextWaveHpReduction = 0;
    this.recomputePhase4Modifiers();

    this.phase = 'day';
    this.night = 1;
    this.nightBlend = isTitlePreview ? 0.22 : 0;
    this.dawnTimer = 0;
    this.gold = getStartingGold(save, biomeId, this.difficulty);
    this.gameSpeed = 1;
    this.selectedFoundationId = null;
    this.runElapsed = 0;
    this.runEnemiesDefeated = 0;
    this.runChestsOpened = 0;
    this.runGoldEarned = this.gold;
    this.runCrownsEarned = 0;
    this.runStats = null;
    this.defeatBeatTimer = 0;

    // On Live Title Showcase, silently place 4 scenic demo buildings so the village looks vibrant
    if (isTitlePreview) {
      const f1 = this.buildings.placeNewFoundation(11, 7, this.combat, this.audio, true);
      const f2 = this.buildings.placeNewFoundation(-12, 6, this.combat, this.audio, true);
      const f3 = this.buildings.placeNewFoundation(15, -10, this.combat, this.audio, true);
      const f4 = this.buildings.placeNewFoundation(-15, -9, this.combat, this.audio, true);
      this.buildings.buildOrUpgrade(f1.id, 'farm', 999, this.difficulty, this.combat, this.audio, true);
      this.buildings.buildOrUpgrade(f2.id, 'stables', 999, this.difficulty, this.combat, this.audio, true);
      this.buildings.buildOrUpgrade(f3.id, 'archer', 999, this.difficulty, this.combat, this.audio, true);
      this.buildings.buildOrUpgrade(f4.id, 'kennel', 999, this.difficulty, this.combat, this.audio, true);
    } else {
      this.prepareDayWave(1);
    }

    this.cameraRig.look.copy(this.hero.pos);
    this.applyAtmosphere(this.nightBlend);
  }

  private buildCurrentActiveRunSnapshot(): SavedActiveRun {
    return {
      biomeId: this.biomeId,
      difficulty: this.difficulty,
      isInfinite: this.isInfinite,
      savedAt: Date.now(),
      night: this.night,
      gold: Math.round(this.gold),
      castleLevel: this.buildings.castleLevel,
      castleHp: Math.round(this.buildings.castleHp),
      foundations: this.buildings.exportCheckpointFoundations(),
      squadByType: { ...this.buildings.squadDesiredByType },
      squadOrder: this.buildings.squadOrder,
      squadFormation: this.buildings.squadFormation,
      openedChestIds: this.world.chests.filter((c) => c.opened).map((c) => c.id),
      completedMissionIds: Array.from(this.completedMissionIds),
      chestRespawnCycle: this.chestRespawnCycle,
      commanderId: this.commanderId,
      relics: [...this.relics],
      lordLevel: this.lordLevel,
      lordXp: this.lordXp,
      lordUpgrades: { ...this.lordUpgrades },
      pendingLordChoices: [...this.pendingLordChoices],
      queuedLordLevelUps: this.queuedLordLevelUps,
      weatherId: this.weatherId,
      battleAtNight: this.battleAtNight,
      eventSuppliesBonus: this.eventBonuses.supplies,
      eventHeroMaxHpBonus: this.eventBonuses.heroMaxHp,
      eventAllyDamageBonus: this.eventBonuses.allyDamage,
      eventAllyHpBonus: this.eventBonuses.allyHp,
      eventTowerDamageBonus: this.eventBonuses.towerDamage,
      nextWaveHpReduction: this.nextWaveHpReduction,
      pendingCrowns: this.pendingCrowns,
      lakeAmbushTriggeredCycle: this.lakeAmbushTriggeredCycle,
      equippedWeapon: this.hero.equippedWeapon,
      wall: this.buildings.wall.export() ?? undefined,
      deadGuardians: this.enemies.deadGuardians(),
      nodeHits: this.world.resourceNodes.map((n) => n.hitsLeft),
      pendingDawnEventId: this.activeDawnEvent?.id,
      seenDawnEventIds: [...this.seenDawnEventIds],
      runElapsed: Math.round(this.runElapsed),
      runEnemiesDefeated: this.runEnemiesDefeated,
      runChestsOpened: this.runChestsOpened,
      runGoldEarned: this.runGoldEarned,
      runCrownsEarned: this.runCrownsEarned,
    };
  }

  private persistActiveRun(): void {
    if ((this.screen !== 'playing' && this.screen !== 'paused') || !this.buildings || this.buildings.castleHp <= 0) {
      return;
    }
    this.saveManager.saveActiveRun(
      chooseRunToPersist(
        this.phase,
        this.dayCheckpoint,
        () => this.buildCurrentActiveRunSnapshot(),
        {
          biomeId: this.biomeId,
          difficulty: this.difficulty,
          isInfinite: this.isInfinite,
          runElapsed: this.runElapsed,
        },
        Date.now(),
      ),
    );
  }

  // Restaura comandante, reliquias, Señor, clima, bonos de eventos y coronas pendientes desde una partida guardada.
  private applyRunProgress(saved: DayCheckpoint): void {
    const progress = readRunProgress(saved, this.commanderId);
    this.commanderId = progress.commanderId;
    this.relics = progress.relics;
    this.lordLevel = progress.lordLevel;
    this.lordXp = progress.lordXp;
    this.lordUpgrades = progress.lordUpgrades;
    this.pendingLordChoices = progress.pendingLordChoices;
    this.queuedLordLevelUps = progress.queuedLordLevelUps;
    this.weatherId = progress.weatherId;
    this.battleAtNight = progress.battleAtNight;
    this.buildings.squadFormation = progress.squadFormation;
    this.weatherFX.setWeather(this.weatherId);
    this.eventBonuses = progress.eventBonuses;
    this.nextWaveHpReduction = progress.nextWaveHpReduction;
    this.pendingCrowns = progress.pendingCrowns;
    this.lakeAmbushTriggeredCycle = progress.lakeAmbushTriggeredCycle;
    this.lakeAmbushActive = false;
    this.recomputePhase4Modifiers();
    if (progress.equippedWeapon) {
      this.hero.equipWeapon(progress.equippedWeapon, this.saveManager.getData());
    }
  }

  // Deja el mundo como estaba en la partida guardada: oro, cofres, minas, guardianes, edificios, tropas y decisión pendiente.
  private restoreWorldState(saved: SavedActiveRun): void {
    this.gold = saved.gold;
    this.chestRespawnCycle = saved.chestRespawnCycle;
    this.completedMissionIds = new Set(saved.completedMissionIds);
    this.reachedMissionIds.clear();
    this.world.syncChestsToCheckpoint(new Set(saved.openedChestIds), saved.chestRespawnCycle);
    this.world.restoreResourceNodes(saved.nodeHits);
    this.enemies.restoreGuardians(this.world.layout, saved.chestRespawnCycle, saved.deadGuardians ?? [], 'main');
    this.buildings.restoreFromCheckpoint(
      saved.castleLevel,
      saved.castleHp,
      saved.foundations,
      saved.squadByType,
      this.combat,
      this.audio,
      saved.squadOrder ?? 'follow',
    );
    this.buildings.wall.restore(saved.wall);
    this.activeDawnEvent = DAWN_EVENTS.find((e) => e.id === saved.pendingDawnEventId) ?? null;
    this.seenDawnEventIds = [...(saved.seenDawnEventIds ?? [])];
    this.applyRunProgress(saved);

    const stats = readRunStats(saved);
    this.runEnemiesDefeated = stats.runEnemiesDefeated;
    this.runChestsOpened = stats.runChestsOpened;
    this.runGoldEarned = stats.runGoldEarned;
    this.runCrownsEarned = stats.runCrownsEarned;
  }

  // Devuelve al héroe al castillo con vida completa y trae al escuadrón de expedición con él.
  private resetHeroAtCastle(): void {
    const startY = groundHeightAt(0, 8.2, this.biomeId);
    this.hero.respawnTimer = 0;
    this.hero.rig.bodyPivot.visible = true;
    this.hero.syncWithSave(this.saveManager.getData());
    this.hero.hp = this.hero.maxHp;
    this.hero.teleportTo(0, startY, 8.2, 0);
    this.buildings.relocateExpeditionSquad(this.hero.pos, 'main', this.getGroundYForLocation);
    this.cameraRig.look.copy(this.hero.pos);
  }

  private captureDayCheckpoint(): void {
    const snap = this.buildCurrentActiveRunSnapshot();
    this.dayCheckpoint = snap;
    if (this.screen === 'playing' || this.screen === 'paused') {
      this.saveManager.saveActiveRun({ ...snap, dawn: snap });
    }
  }

  // Defensas que ve la facción enemiga para adaptar su oleada: edificios, muralla y torreones armados.
  private getMainBuildingCounts(): Partial<Record<BuildingType, number>> {
    const counts: Partial<Record<BuildingType, number>> = {};
    for (const f of this.buildings.foundations) {
      if (f.buildingType && f.level > 0) {
        counts[f.buildingType] = (counts[f.buildingType] ?? 0) + 1;
      }
    }
    const wall = this.buildings.wall;
    const wallCounts = wallDefenseCounts(
      wall.hasWall(),
      wall.level,
      wall.activeTurrets().map((t) => t.buildingType),
    );
    for (const [type, n] of Object.entries(wallCounts) as Array<[BuildingType, number]>) {
      counts[type] = (counts[type] ?? 0) + n;
    }
    return counts;
  }

  private prepareDayWave(nightNum: number, skipRespawnCheck = false): void {
    this.phase = 'day';
    this.night = nightNum;
    const buildingCounts = this.getMainBuildingCounts();
    this.currentWave = generateWaveDefinition(
      this.biomeId,
      nightNum,
      this.isInfinite,
      this.difficulty,
      buildingCounts,
    );

    // Every 3 Days (Day 4, 7, 10, 13...) refill all chests & respawn tougher guardians!
    let chestCycleRefilled = false;
    if (!skipRespawnCheck) {
      const cycle = getChestRespawnCycle(nightNum);
      if (cycle > this.chestRespawnCycle) {
        this.chestRespawnCycle = cycle;
        this.world.refillChestsAndResourcesForCycle(cycle);
        this.enemies.respawnGuardiansForCycle(this.world.layout, cycle, this.getCurrentLocationKey());
        chestCycleRefilled = true;
      }
    }

    // Phase 4: Dynamic Weather + Tactical Dawn Event (Day 2+)
    if (!skipRespawnCheck) {
      const assaultDay = !this.isInfinite && nightNum === BIOMES[this.biomeId].nights;
      this.weatherId = rollDawnWeather(nightNum, this.currentWave.isBossNight || assaultDay, this.biomeId);
      this.weatherFX.setWeather(this.weatherId);
      // La batalla de hoy es de día o de noche, al azar; se guarda con el día para que no cambie al reintentar.
      this.battleAtNight = Math.random() < 0.5;
      this.recomputePhase4Modifiers();
      this.applyAtmosphere(0);

      const dawnEvent = pickDawnEvent(nightNum, this.seenDawnEventIds);
      if (dawnEvent) {
        this.activeDawnEvent = dawnEvent;
        this.seenDawnEventIds.push(dawnEvent.id);
      }
    }

    // Save exact Day Checkpoint so losing this night lets player retry from Day N!
    this.captureDayCheckpoint();

    const faction = FACTIONS[BIOMES[this.biomeId].factionId];
    const kl = getControlKeyLabels(this.getControlScheme());
    const mission = pendingMission(this.campaignDay());
    const nights = BIOMES[this.biomeId].nights;
    let extraHint = `${faction.name} acecha · Cimientos [${kl.foundation}] · Interactuar [${kl.interact}] · Ejército [${kl.army}]`;
    if (mission) {
      // La misión ya se ve en su tarjeta; el aviso solo cuenta lo que cambió hoy.
      extraHint =
        nightNum === nights - 1
          ? `Mañana podrás atacar la ${this.world.layout.fortress?.name ?? 'fortaleza'}`
          : chestCycleRefilled
            ? 'Hay cofres nuevos con más botín y guardianes más duros'
            : '';
    } else if (chestCycleRefilled) {
      extraHint = `¡NUEVOS COFRES NV.${this.chestRespawnCycle + 1} con más botín y guardianes más duros en todo el mundo!`;
    } else if (this.currentWave.adaptation) {
      extraHint = `¡${faction.name} se adapta: ${this.currentWave.adaptation.counterLabel}!`;
    } else {
      // Lo que se abre hoy según el mapa: primero una isla, si no una cueva.
      const island = this.world.layout.boatIslands.find((i) => i.unlockNight === nightNum);
      const cave = this.world.layout.caves.find((c) => c.unlockNight === nightNum && nightNum > 1);
      if (island) {
        extraHint = this.world.layout.glide
          ? `¡${island.name} desbloqueada! Planea desde el saliente del volcán`
          : `¡${island.name} desbloqueada! Zarpa desde el puerto`;
      } else if (cave) {
        extraHint = `¡${cave.name} desbloqueada! Lleva un ejército`;
      }
    }

    if (!this.isInfinite && nightNum === nights) {
      extraHint = 'La batalla final se acerca: organiza tu ejército y deja en la muralla a quienes van a defender';
    }

    if (!extraHint && !this.currentWave.isBossNight) return;
    this.showBanner(
      this.currentWave.isBossNight
        ? `DÍA ${nightNum} — ¡HOY ATACA EL JEFE DE 3 FASES: ${BIOMES[this.biomeId].bossName.toUpperCase()}!`
        : `DÍA ${nightNum} — ${extraHint}`,
      nightNum >= nights - 1 && !this.isInfinite ? 7 : 4.6,
    );
  }

  /**
   * Vuelve al amanecer del día actual: después de perder el castillo o cuando el jugador pide repetir el día.
   */
  public retryCurrentDay(): void {
    if (this.screen !== 'gameover' && !this.canRepeatDay()) return;
    const cp = this.dayCheckpoint;
    if (!cp) {
      this.startGame(this.biomeId, this.isInfinite);
      return;
    }

    this.input.keysHeld.clear();
    this.input.attackHeld = false;
    this.input.rightDragging = false;
    this.modalPaused = false;
    this.sailing = null;
    this.boatMenuOpen = false;
    this.battleMenuOpen = false;
    this.placingFoundation = false;
    this.placementGhost.group.visible = false;
    this.selectedFoundationId = null;
    this.defeatBeatTimer = 0;
    this.runStats = null;

    // Return to Main Island surface cleanly
    this.location = { kind: 'main' };
    this.world.setActiveCaveRoom(null);
    this.buildings.root.visible = true;
    this.world.boatGroup.position.copy(this.world.mainBoatAnchorPos);
    if (this.world.layout.glide) this.world.boatGroup.rotation.set(0, this.world.boatRestYaw, 0);

    // Clear night horde enemies and restore world state to exact Day N checkpoint
    this.endFinalBattle();
    this.enemies.clearNightEnemies();
    this.combat.clearAll();
    this.commanderSkillCooldown = 0;
    this.commanderBuffTimer = 0;
    this.restoreWorldState(cp);
    this.resetHeroAtCastle();

    this.nightBlend = 0;
    this.dawnTimer = 0;
    this.applyAtmosphere(0);
    this.prepareDayWave(cp.night, true);
    this.syncBodyState('playing');
    this.persistActiveRun();
    this.showBanner(`DÍA ${cp.night} otra vez — Todo está como al amanecer`, 3.6);
    this.emitHud();
    this.emitMinimap();
  }

  public startGame(biomeId: BiomeId = this.biomeId, isInfinite = false): void {
    this.input.keysHeld.clear();
    this.input.virtualMoveX = 0;
    this.input.virtualMoveZ = 0;
    this.input.virtualAttackHeld = false;
    this.input.attackHeld = false;
    this.input.rightDragging = false;
    this.modalPaused = false;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.saveManager.clearActiveRun();
    this.loadBiomeWorld(biomeId, isInfinite, false);
    this.syncBodyState('playing');
    this.persistActiveRun();
    this.updateCamera(0.05);
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
    this.emitMinimap();
  }

  /**
   * Restores a previously auto-saved campaign run (biome, day, gold, buildings,
   * army, chests, relics, Lord level, and provisional crowns) cleanly.
   */
  public continueSavedRun(): boolean {
    const savedRun = this.saveManager.loadActiveRun();
    if (!savedRun) return false;

    this.input.keysHeld.clear();
    this.input.virtualMoveX = 0;
    this.input.virtualMoveZ = 0;
    this.input.virtualAttackHeld = false;
    this.input.attackHeld = false;
    this.input.rightDragging = false;
    this.modalPaused = false;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    this.difficulty = savedRun.difficulty;
    this.saveManager.setDifficulty(savedRun.difficulty);
    this.loadBiomeWorld(savedRun.biomeId, savedRun.isInfinite, true);

    this.restoreWorldState(savedRun);
    this.runElapsed = readRunStats(savedRun).runElapsed;
    this.resetHeroAtCastle();

    this.nightBlend = 0;
    this.dawnTimer = 0;
    this.applyAtmosphere(0);
    this.syncBodyState('playing');
    this.prepareDayWave(savedRun.night, true);
    if (savedRun.dawn) this.dayCheckpoint = savedRun.dawn;
    this.persistActiveRun();
    this.updateCamera(0.05);
    this.renderer.render(this.scene, this.camera);
    this.showBanner(
      `¡Partida continuada! ${BIOMES[this.biomeId].name} — DÍA ${savedRun.night}`,
      3.4,
    );
    this.emitHud();
    this.emitMinimap();
    return true;
  }

  public setDifficulty(diff: DifficultyId): void {
    this.difficulty = diff;
    this.saveManager.setDifficulty(diff);
    this.callbacks.onSaveChange({ ...this.saveManager.getData() });
    this.emitHud();
  }

  public setCommander(commanderId: CommanderId): void {
    this.commanderId = commanderId;
    this.saveManager.setCommander(commanderId);
    this.loadCommanderModel(commanderId);
    const updatedSave = this.saveManager.getData();
    this.callbacks.onSaveChange({ ...updatedSave });
    if (this.screen === 'title' && this.hero) {
      const oldPos = this.hero.pos.clone();
      const oldYaw = this.hero.yaw;
      this.scene.remove(this.hero.rig.root);
      this.hero = new HeroController(this.biomeId, updatedSave);
      this.hero.teleportTo(oldPos.x, oldPos.y, oldPos.z, oldYaw);
      this.scene.add(this.hero.rig.root);
      this.recomputePhase4Modifiers();
      this.renderer.render(this.scene, this.camera);
    }
    this.emitHud();
  }

  private recomputePhase4Modifiers(): void {
    this.phase4Mods = computePhase4Modifiers(
      this.commanderId,
      this.relics,
      this.lordUpgrades,
      this.weatherId,
      { id: this.commanderId, active: this.commanderBuffTimer > 0 },
      this.eventBonuses,
    );
    if (this.hero) {
      this.hero.syncPhase4(this.phase4Mods, this.saveManager.getData());
    }
    if (this.buildings) {
      this.buildings.applyPhase4Modifiers(this.phase4Mods);
    }
    if (this.enemies) {
      this.enemies.weatherSpeedMult = this.phase4Mods.enemySpeedMult;
      this.enemies.weatherDamageMult = this.phase4Mods.enemyDamageMult;
    }
  }

  private grantLordXp(amount: number, worldPos?: THREE.Vector3): void {
    if (amount <= 0) return;
    const result = addLordXp(this.lordLevel, this.lordXp, amount);
    const levelsGained = result.level - this.lordLevel;
    this.lordLevel = result.level;
    this.lordXp = result.xp;
    if (result.leveledUp) {
      const queue = queueLordLevelUps(this.pendingLordChoices.length > 0, this.queuedLordLevelUps, levelsGained);
      this.queuedLordLevelUps = queue.queued;
      if (queue.showNewChoice) {
        this.pendingLordChoices = rollLordUpgradeChoices(this.lordUpgrades);
      }
      this.audio.playUpgrade();
      const fxPos = worldPos ?? this.hero.pos;
      this.combat.spawnGroundRing(fxPos.x, fxPos.y, fxPos.z, 5.2, 0xfacc15, 0.7);
      this.combat.spawnBurst(fxPos.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xfde047, 24, 8, 1.1, 0.65);
      this.showBanner(`¡NIVEL DEL SEÑOR ${this.lordLevel}! Pulsa [L] para elegir 1 de 3 mejoras`, 4.0);
    }
  }

  private grantRelicFrom(sourceKind: 'boss' | 'high_chest' | 'event', worldPos: THREE.Vector3): RelicId | null {
    const rolled = rollRelicDrop(this.relics, sourceKind);
    if (!rolled) {
      // All 6 slots full -> convert duplicate relic into generous Gold + Crowns!
      this.addGold(32, worldPos, false);
      this.addCrowns(4, worldPos);
      this.showBanner('Ranuras de Reliquia llenas (6/6) · Reliquia convertida en +32 Oro y +4 Coronas', 3.4);
      return null;
    }
    this.relics.push(rolled);
    this.recomputePhase4Modifiers();
    this.audio.playDawnFanfare();
    this.combat.spawnBurst(worldPos.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xc084fc, 28, 8.5, 1.2, 0.7);
    const cfg = RELICS[rolled];
    this.showBanner(`¡RELIQUIA EQUIPADA (${this.relics.length}/${MAX_RELIC_SLOTS}): ${cfg.name} — ${cfg.shortEffect}!`, 4.4);
    return rolled;
  }

  public triggerCommanderSkill(): void {
    if (this.screen !== 'playing' || this.sailing || this.modalPaused || this.activeDawnEvent) return;
    if (!this.hero.isAlive() || this.commanderSkillCooldown > 0) return;

    const cmd = COMMANDERS[this.commanderId];
    this.commanderSkillCooldown = Math.max(6, Math.round(cmd.skillCooldown * this.phase4Mods.cooldownMult));
    const locKey = this.getCurrentLocationKey();
    const localEnemies = this.enemies.enemies.filter((e) => e.alive && e.locationKey === locKey);

    this.audio.playSpecialAbility();
    this.combat.addShake(0.38);

    castCommanderSkill(this.commanderId, {
      heroPos: this.hero.pos,
      heroYaw: this.hero.yaw,
      heroMaxHp: this.hero.maxHp,
      localEnemies,
      combat: this.combat,
      getMods: () => this.phase4Mods,
      getGroundY: this.getGroundYForLocation,
      healHero: (amount) =>
        this.hero.heal(amount, this.combat, this.camera, this.viewportW, this.viewportH, true),
      healNearbySoldiers: (radius, ratio) =>
        this.buildings.healNearbySoldiers(this.hero.pos, locKey, radius, ratio, this.combat),
      healAllBuildings: (ratio) =>
        this.buildings.healAllLivingBuildings(ratio, this.combat) + this.buildings.wall.healStanding(ratio),
      damageEnemy: (enemy, damage, knockbackDir, knockbackStrength, slowFactor, slowDuration, source) =>
        this.enemies.applyDamage(
          enemy,
          damage,
          true,
          knockbackDir,
          knockbackStrength,
          this.combat,
          this.audio,
          this.camera,
          this.viewportW,
          this.viewportH,
          this.onEnemyKilled,
          slowFactor,
          slowDuration,
          source,
        ),
      startBuff: (seconds) => {
        this.commanderBuffTimer = seconds;
        this.recomputePhase4Modifiers();
      },
      showBanner: (message, duration) => this.showBanner(message, duration),
    });

    this.emitHud();
  }

  public chooseLordUpgrade(upgradeId: LordUpgradeId): void {
    if (!this.pendingLordChoices.includes(upgradeId)) return;
    this.lordUpgrades[upgradeId] = (this.lordUpgrades[upgradeId] ?? 0) + 1;
    this.pendingLordChoices = [];
    if (this.queuedLordLevelUps > 0) {
      this.queuedLordLevelUps -= 1;
      this.pendingLordChoices = rollLordUpgradeChoices(this.lordUpgrades);
    }

    if (upgradeId === 'granary_charter') {
      this.addGold(16, this.hero.pos, false);
    } else if (upgradeId === 'royal_treasury') {
      this.addGold(28, this.hero.pos, false);
    }

    this.recomputePhase4Modifiers();
    if (upgradeId === 'champion_vigor') {
      this.hero.hp = this.hero.maxHp;
    }

    this.audio.playUpgrade();
    const cfg = LORD_UPGRADES[upgradeId];
    this.showBanner(`Mejora del Señor activada: ${cfg.name} (${cfg.shortEffect})`, 3.4);
    this.emitHud();
  }

  public chooseDawnEventOption(optionId: string): void {
    const evt = this.activeDawnEvent;
    if (!evt) return;
    const opt = evt.options.find((o) => o.id === optionId);
    if (!opt) return;
    if (opt.goldCost && this.gold < opt.goldCost) {
      this.showBanner(`Necesitas ${opt.goldCost} Oro para esta decisión`, 2.2);
      return;
    }

    if (opt.goldCost) this.gold -= opt.goldCost;
    if (opt.goldDelta) this.addGold(opt.goldDelta, this.hero.pos, false);
    if (opt.crownsDelta) this.addCrowns(opt.crownsDelta, this.hero.pos);
    const applied = applyDawnOptionBonuses(this.eventBonuses, this.nextWaveHpReduction, opt);
    this.eventBonuses = applied.bonuses;
    this.nextWaveHpReduction = applied.nextWaveHpReduction;
    if (opt.weakenNextWavePct) {
      this.enemies.nextWaveHpMult = 1 - this.nextWaveHpReduction;
    }
    if (opt.healAllBuildings) {
      this.buildings.healAllLivingBuildings(1.0, this.combat);
    }
    if (opt.setWeather) {
      this.weatherId = opt.setWeather;
      this.weatherFX.setWeather(opt.setWeather);
    }

    this.activeDawnEvent = null;
    this.recomputePhase4Modifiers();
    if (opt.heroMaxHpDelta) {
      this.hero.hp = this.hero.maxHp;
    }
    if (opt.grantRelic) {
      this.grantRelicFrom('event', this.hero.pos);
    }
    if (opt.xpDelta) {
      this.grantLordXp(opt.xpDelta, this.hero.pos);
    }

    this.applyAtmosphere(this.nightBlend);
    this.audio.playUpgrade();
    this.captureDayCheckpoint();
    this.showBanner(`Decisión del Amanecer: ${opt.label}`, 3.0);
    this.emitHud();
  }

  public setModalPaused(paused: boolean): void {
    this.modalPaused = paused;
    if (paused) {
      this.input.keysHeld.clear();
      this.input.attackHeld = false;
      this.input.rightDragging = false;
    }
  }

  public resetAllStats(): void {
    this.saveManager.resetProgress();
    const fresh = this.saveManager.getData();
    this.difficulty = fresh.settings.difficulty;
    this.hero.syncWithSave(fresh);
    this.callbacks.onSaveChange({ ...fresh });
    this.showBanner('Estadísticas y progreso reiniciados desde cero', 3.0);
    this.emitHud();
  }

  public getSaveSlots(): SaveSlotInfo[] {
    return this.saveManager.listSlots();
  }

  public useSaveSlot(slot: SaveSlotId): void {
    if (this.screen !== 'title') return;
    this.saveManager.useSlot(slot);
    this.applySaveToTitle();
  }

  public deleteSaveSlot(slot: SaveSlotId): void {
    if (this.screen !== 'title') return;
    this.saveManager.deleteSlot(slot);
    this.applySaveToTitle();
  }

  public exportSave(slot = this.saveManager.getSlot()): { name: string; text: string } {
    return this.saveManager.exportSlot(slot);
  }

  public importSave(slot: SaveSlotId, text: string): string | null {
    if (this.screen !== 'title') return 'Vuelve al menú principal para cargar una partida.';
    const error = this.saveManager.importSlot(slot, text);
    if (!error) this.applySaveToTitle();
    return error;
  }

  // El título muestra el comandante, la dificultad y el sonido del espacio elegido.
  private applySaveToTitle(): void {
    const save = this.saveManager.getData();
    this.difficulty = save.settings.difficulty;
    if (this.audio.isMuted() !== save.settings.muted) this.audio.setMuted(save.settings.muted);
    this.setCommander(save.settings.commanderId);
  }

  public returnToTitle(): void {
    if (this.screen === 'playing' || this.screen === 'paused') {
      this.persistActiveRun();
    } else if (this.screen === 'gameover') {
      this.saveManager.clearActiveRun();
    }
    this.input.keysHeld.clear();
    this.input.virtualMoveX = 0;
    this.input.virtualMoveZ = 0;
    this.input.virtualAttackHeld = false;
    this.input.attackHeld = false;
    this.modalPaused = false;
    this.selectedFoundationId = null;
    this.placingFoundation = false;
    this.boatMenuOpen = false;
    this.loadBiomeWorld(this.biomeId, false, true);
    this.syncBodyState('title');
    this.emitHud();
  }

  public togglePause(): void {
    if (this.screen === 'playing') {
      this.persistActiveRun();
      this.input.keysHeld.clear();
      this.input.virtualMoveX = 0;
      this.input.virtualMoveZ = 0;
      this.input.virtualAttackHeld = false;
      this.input.attackHeld = false;
      this.syncBodyState('paused');
      this.emitHud();
    } else if (this.screen === 'paused') {
      this.syncBodyState('playing');
      this.emitHud();
    }
  }

  public toggleSpeed(): void {
    this.gameSpeed = this.gameSpeed === 1 ? 2 : 1;
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.saveManager.setMuted(muted);
    this.callbacks.onSaveChange({ ...this.saveManager.getData() });
    this.emitHud();
  }

  public toggleMusic(): void {
    this.audio.toggleMusic();
    this.emitHud();
  }

  public toggleAutoAttack(): void {
    const current = this.saveManager.getData().settings.autoAttack;
    this.saveManager.setAutoAttack(!current);
    this.callbacks.onSaveChange({ ...this.saveManager.getData() });
    this.emitHud();
  }

  public getControlScheme(): ControlScheme {
    return this.saveManager.getData().settings.controlScheme ?? 'wasd';
  }

  public setControlScheme(scheme: ControlScheme): void {
    this.saveManager.setControlScheme(scheme);
    this.input.keysHeld.clear();
    this.callbacks.onSaveChange({ ...this.saveManager.getData() });
    const kl = getControlKeyLabels(scheme);
    if (this.screen === 'playing' || this.screen === 'paused') {
      this.showBanner(`Controles cambiados a ${kl.schemeName}`, 2.4);
    }
    this.emitHud();
  }

  public selectWeapon(weaponId: WeaponId): void {
    if (this.hero.equipWeapon(weaponId, this.saveManager.getData())) {
      this.emitHud();
    }
  }

  public setExpeditionUnitCount(type: AllyUnitType, count: number): void {
    const locKey = this.getCurrentLocationKey();
    const ok = this.buildings.setSquadCountForType(type, count, locKey);
    if (!ok && locKey !== 'main') {
      const kl = getControlKeyLabels(this.getControlScheme());
      this.showBanner(`Asigna refuerzos adicionales desde la Isla Principal [${kl.army}]`, 2.6);
    }
    this.emitHud();
    this.emitMinimap();
  }

  public setAllExpeditionUnits(all: boolean): void {
    const locKey = this.getCurrentLocationKey();
    // Volver a la base también baja a los que defendían la muralla.
    if (!all && this.buildings.squadOrder === 'wall') {
      this.buildings.setSquadOrder('follow', this.hero.pos, locKey, this.getGroundYForLocation);
    }
    this.buildings.setAllExpedition(all, locKey);
    this.emitHud();
    this.emitMinimap();
  }

  public setSquadOrder(order: SquadOrder): void {
    if (this.screen !== 'playing' || this.sailing) return;
    const kl = getControlKeyLabels(this.getControlScheme());
    // Seguir sin escolta es llamarla: hace lo mismo que el botón "Llamar Escolta".
    if (order === 'follow' && this.buildings.squadCount === 0 && this.buildings.getAllAliveSoldiers().length > 0) {
      this.setAllExpeditionUnits(true);
    }
    if (order === 'wall') {
      // Defender muralla mueve a todas las tropas, no solo a la escolta.
      const problem = !this.buildings.wall.hasWall()
        ? `Todavía no tienes muralla: constrúyela con [${kl.wallButton}] o manda la escolta a la base con [${kl.dismiss}]`
        : this.location.kind !== 'main'
          ? 'Desde la cueva no pueden defender la muralla: sal primero a la isla'
          : this.buildings.getAllAliveSoldiers().length === 0
            ? 'No tienes tropas — Construye un Cuartel para reclutar'
            : null;
      if (problem) {
        this.showBanner(problem, 2.8);
        this.emitHud();
        return;
      }
    } else if (this.buildings.squadCount === 0 && this.buildings.squadOrder !== 'wall') {
      this.showBanner(
        `Sin tropas en escolta — Construye un Cuartel y llama tropas o abre [${kl.army}]`,
        2.8,
      );
      this.emitHud();
      return;
    }
    const locKey = this.getCurrentLocationKey();
    this.buildings.setSquadOrder(order, this.hero.pos, locKey, this.getGroundYForLocation, this.hero.yaw);
    const labels: Record<SquadOrder, string> = {
      follow: `Escolta: SEGUIR [${kl.orders.follow}] — Tu ejército marcha y combate a tu lado`,
      charge: `Escolta: CARGAR [${kl.orders.charge}] — Tu ejército avanza agresivamente al combate`,
      hold: `Escolta: MANTENER POSICIÓN [${kl.orders.hold}] — Estandarte plantado en este punto`,
      retreat: `Escolta: RETIRADA [${kl.orders.retreat}] — ¡Tropas replegándose al instante!`,
      wall: `Todas las tropas: DEFENDER MURALLA [${kl.orders.wall}] — Arqueros y ballesteros al adarve, el resto tras la puerta`,
    };
    if (order === 'hold') {
      this.audio.playBuild();
      this.combat.spawnBurst(this.hero.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x34d399, 14, 6, 0.9, 0.45);
    } else if (order === 'charge') {
      this.audio.playNightBell();
    } else {
      this.audio.playDash();
    }
    this.showBanner(labels[order], 2.6);
    this.emitHud();
    this.emitMinimap();
  }

  // La escolta deja de seguir al héroe y vuelve a cuidar sus edificios.
  public sendSquadToBase(): void {
    if (this.screen !== 'playing' || this.sailing) return;
    if (this.buildings.squadCount === 0 && this.buildings.squadOrder !== 'wall') {
      const { orders } = getControlKeyLabels(this.getControlScheme());
      this.showBanner(
        this.buildings.getAllAliveSoldiers().length > 0
          ? `Tus tropas ya están en la base. Llámalas con [${orders.follow}]`
          : 'No tienes tropas — Construye un Cuartel para reclutar',
        2.6,
      );
      this.emitHud();
      return;
    }
    this.audio.playDash();
    this.showBanner('Tus tropas vuelven a la base', 2.6);
    this.setAllExpeditionUnits(false);
  }

  // Ventana previa a la batalla: qué enemigos vienen y si ya se puede empezar.
  public setBattleMenuOpen(open: boolean): void {
    if (open) {
      if (this.screen !== 'playing' || this.phase !== 'day' || this.sailing || !this.currentWave) return;
      if (this.location.kind !== 'main') {
        const kl = getControlKeyLabels(this.getControlScheme());
        this.showBanner(`Vuelve a la Isla Principal antes de iniciar la Batalla [${kl.night}]`, 2.8);
        this.emitHud();
        return;
      }
      this.cancelWallMode();
      this.setTurretPlacing(false);
      this.cancelPlacement();
      this.selectedFoundationId = null;
    }
    this.battleMenuOpen = open;
    this.emitHud();
  }

  public triggerStartNight(): void {
    if (this.screen !== 'playing' || this.phase !== 'day' || !this.currentWave) return;
    if (this.sailing) return;

    if (this.location.kind !== 'main') {
      const kl = getControlKeyLabels(this.getControlScheme());
      this.showBanner(`Vuelve a la Isla Principal antes de iniciar la Batalla [${kl.night}]`, 2.8);
      this.emitHud();
      return;
    }

    const mission = pendingMission(this.campaignDay());
    if (mission) {
      this.audio.playHitImpact(false);
      this.showBanner(`Primero cumple la misión de hoy: ${mission.title} (${mission.locationLabel})`, 3.6);
      this.emitHud();
      return;
    }

    this.enterBattlePhase();
    // El rumbo se sortea al empezar: nada lo anuncia y repetir el día no lo revela.
    this.attackPlan = rollAttackPlan(this.world.portals.length, this.night, this.attackPlan);
    this.enemies.startWave({ ...this.currentWave, groups: spreadWave(this.currentWave.groups, this.attackPlan) }, this.isInfinite);
    this.audio.playNightBell();
    this.showBanner(
      this.currentWave.isBossNight
        ? `¡BATALLA ${this.night} — ${BIOMES[this.biomeId].bossName.toUpperCase()} SE ACERCA!`
        : `BATALLA ${this.night} — ¡Defiende el Bastión! (El Castillo se recuperará al ganar)`,
      3.6,
    );
    this.emitHud();
  }

  private enterBattlePhase(): void {
    this.cancelWallMode();
    this.setTurretPlacing(false);
    this.phase = 'night';
    this.selectedFoundationId = null;
    this.placingFoundation = false;
    this.boatMenuOpen = false;
    this.assaultMenuOpen = false;
    this.battleMenuOpen = false;
    this.placementGhost.group.visible = false;
  }

  // --------------------------------------------------------------------------
  // BATALLA FINAL: ataque a la fortaleza enemiga
  // --------------------------------------------------------------------------

  public setSquadFormation(formation: SquadFormation): void {
    this.buildings.squadFormation = formation;
    this.emitHud();
  }

  public setAssaultMenuOpen(open: boolean): void {
    if (open && (this.screen !== 'playing' || this.phase !== 'day' || this.sailing)) return;
    if (open && !isAssaultOpen(this.biomeId, this.night, this.isInfinite)) return;
    if (open && this.location.kind !== 'main') {
      this.showBanner('Vuelve a la Isla Principal para atacar la fortaleza', 2.8);
      this.emitHud();
      return;
    }
    if (open) {
      this.cancelWallMode();
      this.cancelPlacement();
      this.selectedFoundationId = null;
    }
    this.assaultMenuOpen = open;
    this.emitHud();
  }

  public startAssault(): void {
    const f = this.world.layout.fortress;
    if (this.screen !== 'playing' || this.phase !== 'day' || this.sailing || this.location.kind !== 'main' || !f) return;
    if (!isAssaultOpen(this.biomeId, this.night, this.isInfinite)) return;

    this.enterBattlePhase();
    const lord = getEnemyLord(this.biomeId);
    const gates = fortressGates(this.world.layout);
    const hp = (kind: StructureKind) => structureMaxHp(kind, this.biomeId, this.difficulty);
    const groundAt = (x: number, z: number) => groundHeightAt(x, z, this.biomeId);
    const wave = generateFinalWave(this.biomeId, this.night, this.difficulty, this.getMainBuildingCounts());
    this.currentWave = wave;
    this.enemies.startWave(wave, false, true);
    this.enemies.setupFortress(
      f,
      gates,
      [
        ...gates.map((g, index) => {
          const pos = { x: f.pos.x + g.x, z: f.pos.z + g.z };
          const n = gateNormal(f, g);
          return {
            kind: 'gate' as const,
            index,
            name: 'Puerta de la fortaleza',
            pos,
            y: groundAt(pos.x, pos.z),
            box: { hx: n.x === 0 ? 3.4 : 0.9, hz: n.x === 0 ? 0.9 : 3.4 },
            maxHp: hp('gate'),
          };
        }),
        {
          kind: 'castle' as const,
          index: 0,
          name: 'Castillo enemigo',
          pos: { x: f.pos.x, z: f.pos.z - 3 },
          y: groundAt(f.pos.x, f.pos.z - 3),
          box: { hx: 7.6, hz: 5.8 },
          maxHp: hp('castle'),
        },
        ...this.archers.posts().map((p, index) => ({
          kind: 'archer' as const,
          index,
          name: 'Arquero de la muralla',
          pos: { x: p.x, z: p.z },
          y: p.y,
          box: null,
          maxHp: hp('archer'),
        })),
      ],
      lord.reserve,
    );
    this.finalBattle = {
      lord,
      initial: this.enemies.mainForceCount(),
      openGates: [],
      retreated: false,
      reached: false,
      sallied: false,
      awayTimer: 0,
      castleDown: false,
      wonTimer: 0,
      heroWasAlive: true,
    };

    // Los que no van suben a la muralla; los que van siguen al héroe.
    this.buildings.garrisonOnWall = this.buildings.wall.hasWall();
    const center = this.world.portals[0];
    this.buildings.marchRoute = [...center.waypoints].reverse();
    this.buildings.fortressPass = (from, to) =>
      fortressStep(f, (this.finalBattle?.openGates ?? []).map((i) => gates[i]), from, to);
    this.buildings.fortressCover = {
      covered: (e, x, z) => this.enemies.isCovered(e, x, z),
      breached: () => this.enemies.isFortressBreached(),
    };
    if (this.buildings.squadOrder === 'wall') {
      this.buildings.setSquadOrder('follow', this.hero.pos, 'main', this.getGroundYForLocation);
    }

    this.audio.playNightBell();
    this.showBanner(`¡BATALLA FINAL! ${lord.name} salió de su fortaleza con todo su ejército. ¡Véncelo en el campo!`, 5);
    this.emitHud();
  }

  private endFinalBattle(): void {
    this.assaultMenuOpen = false;
    if (!this.finalBattle) return;
    this.finalBattle = null;
    this.buildings.garrisonOnWall = false;
    this.buildings.marchRoute = null;
    this.buildings.fortressPass = null;
    this.buildings.fortressCover = null;
    this.world.restoreFortress();
    this.archers.reviveAll();
  }

  private updateFinalBattle(dt: number): void {
    const fb = this.finalBattle;
    const f = this.world.layout.fortress;
    if (!fb || !f || dt <= 0) return;
    if (fb.castleDown) {
      fb.wonTimer -= dt;
      if (Math.random() < dt * 9) {
        const x = f.pos.x + (Math.random() - 0.5) * 16;
        const z = f.pos.z - 3 + (Math.random() - 0.5) * 12;
        this.combat.spawnBurst(new THREE.Vector3(x, groundHeightAt(x, z, this.biomeId) + 3 + Math.random() * 5, z), 0xf97316, 16, 9, 1.3, 0.7);
        this.combat.addShake(0.25);
      }
      if (fb.wonTimer <= 0) {
        this.addCrowns(this.currentWave?.crownReward ?? 0, undefined, true);
        this.finishRun(true);
      }
      return;
    }

    // Si el héroe cae, sus tropas no lo siguen hasta el castillo: esperan fuera del alcance de los arqueros.
    const alive = this.hero.isAlive();
    if (fb.heroWasAlive && !alive) {
      const order = this.buildings.squadOrder;
      if (this.buildings.squadCount > 0 && (order === 'follow' || order === 'charge')) {
        const route = this.buildings.marchRoute ?? [];
        let spot: Vec2 = { x: this.hero.pos.x, z: this.hero.pos.z };
        let s = progressAlongPath(route, spot.x, spot.z);
        while (s > 0 && distanceToFortress(f, spot.x, spot.z) < FORTRESS_ARCHERS.range + 6) {
          s -= 4;
          const p = pointAlongPath(route, s);
          spot = { x: p.x, z: p.z };
        }
        const pos = new THREE.Vector3(spot.x, groundHeightAt(spot.x, spot.z, this.biomeId), spot.z);
        this.buildings.setSquadOrder('hold', pos, 'main', this.getGroundYForLocation, Math.atan2(f.pos.x - spot.x, f.pos.z - spot.z));
        this.showBanner('¡Has caído! Tus tropas mantienen la posición mientras vuelves', 3.6);
      }
    }
    fb.heroWasAlive = alive;

    if (!fb.retreated) {
      const left = this.enemies.mainForceCount();
      if (shouldRetreat(fb.lord, fb.initial, left)) {
        fb.retreated = true;
        const fleeing = this.enemies.orderRetreat(this.hero.pos);
        this.audio.playDawnFanfare();
        this.showBanner(
          fleeing > 0
            ? '¡SE RETIRAN! Persíguelos hasta su muralla antes de que se refugien'
            : '¡Su ejército cayó! Marcha hacia la fortaleza y derriba la puerta',
          4.5,
        );
      }
    }

    // Si abandonas el asedio, los que se refugiaron salen a contraatacar (una sola vez).
    const near = [this.hero.pos, ...this.buildings.getExpeditionSoldiers().map((s) => s.pos)].some(
      (p) => distanceToFortress(f, p.x, p.z) < FINAL_BATTLE.sallyDistance,
    );
    if (near && fb.retreated) fb.reached = true;
    const gaveUp = !near && (fb.reached || Math.hypot(this.hero.pos.x, this.hero.pos.z) < 60);
    fb.awayTimer = fb.retreated && !fb.sallied && gaveUp ? fb.awayTimer + dt : 0;
    if (fb.awayTimer > FINAL_BATTLE.sallyDelay) {
      fb.sallied = true;
      if (this.enemies.orderSally() > 0) this.showBanner('¡Contraatacan! El enemigo salió otra vez de la fortaleza', 4);
    }
  }

  // Cae una puerta, un arquero o el castillo enemigo.
  private onStructureDestroyed(e: ActiveEnemy): void {
    const fb = this.finalBattle;
    const f = this.world.layout.fortress;
    if (!fb || !f) return;
    if (e.structure === 'archer') {
      this.archers.setAlive(e.structureIndex, false);
      return;
    }
    this.combat.addShake(0.8);
    this.audio.playBossStomp();
    if (e.structure === 'gate') {
      fb.openGates.push(e.structureIndex);
      this.world.breakFortressGate(e.structureIndex);
      this.enemies.openFortressGate(e.structureIndex);
      for (const a of this.enemies.getStructures('archer')) {
        if (Math.hypot(a.pos.x - e.pos.x, a.pos.z - e.pos.z) > FINAL_BATTLE.breachHalfWidth + 1.5) continue;
        this.archers.setAlive(a.structureIndex, false);
        this.enemies.removeStructure(a);
      }
      this.combat.spawnBurst(e.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 0x9ca3af, 40, 12, 1.6, 0.9);
      this.showBanner('¡CAYÓ LA PUERTA! Entra y destruye el castillo enemigo', 4.2);
      return;
    }
    fb.castleDown = true;
    fb.wonTimer = FINAL_BATTLE.collapseSeconds + 1.2;
    this.world.collapseFortressKeep();
    this.enemies.clearNightEnemies();
    this.archers.posts().forEach((_, i) => this.archers.setAlive(i, false));
    this.audio.playVictory();
    this.showBanner(`¡LA ${f.name.toUpperCase()} HA CAÍDO! Conquistaste ${BIOMES[this.biomeId].name}`, 5);
  }

  private buildAssaultInfo(): AssaultInfo | null {
    const f = this.world.layout.fortress;
    if (this.isInfinite || !f) return null;
    const open = isAssaultOpen(this.biomeId, this.night, false);
    return {
      open,
      openDay: BIOMES[this.biomeId].nights,
      menuOpen: this.assaultMenuOpen,
      fortressName: f.name,
      lordName: getEnemyLord(this.biomeId).name,
      enemies: this.assaultMenuOpen
        ? summarizeWave(generateFinalWave(this.biomeId, this.night, this.difficulty, this.getMainBuildingCounts()))
        : [],
      hasWall: this.buildings.wall.hasWall(),
    };
  }

  private buildFinalBattleInfo(): FinalBattleInfo | null {
    const fb = this.finalBattle;
    if (!fb) return null;
    const stage = finalStage({ castleDown: fb.castleDown, gateDown: fb.openGates.length > 0, retreated: fb.retreated });
    const objective = {
      field: `Derrota al ejército de ${fb.lord.name}`,
      siege: 'Derriba la puerta de la fortaleza',
      breach: 'Entra y destruye el castillo enemigo',
      won: '¡Victoria!',
    }[stage];
    const gates = this.enemies.getStructures('gate').sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    const target = stage === 'breach' ? this.enemies.getStructures('castle')[0] : gates[0];
    return {
      stage,
      objective,
      targetName: target?.name ?? '',
      targetHp: target ? Math.round(target.hp) : 0,
      targetMaxHp: target?.maxHp ?? 1,
    };
  }

  public triggerSpecialFromHud(): void {
    if (this.screen === 'playing') this.input.specialQueued = true;
  }

  public triggerDashFromHud(): void {
    if (this.screen === 'playing') this.input.dashQueued = true;
  }

  public triggerAttackFromHud(): void {
    if (this.screen === 'playing') this.input.attackQueued = true;
  }

  public setVirtualMove(x: number, z: number): void {
    this.input.virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.input.virtualMoveZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  public setVirtualAttackHeld(held: boolean): void {
    this.input.virtualAttackHeld = held;
    if (held && this.screen === 'playing') {
      this.input.attackQueued = true;
    }
  }

  public triggerInteractFromHud(): void {
    if (this.screen !== 'playing' || this.sailing) return;
    if (this.placingFoundation) {
      this.tryCommitFoundationPlacement();
      return;
    }
    this.handleInteract();
  }

  public confirmPlacementFromHud(): void {
    if (this.screen === 'playing' && this.placingFoundation) {
      this.tryCommitFoundationPlacement();
    }
  }

  // --------------------------------------------------------------------------
  // FREE FOUNDATION PLACEMENT MODE (Key C)
  // --------------------------------------------------------------------------

  public togglePlacementMode(): void {
    if (this.screen !== 'playing' || this.sailing) return;
    if (this.location.kind !== 'main') {
      this.showBanner('Solo puedes colocar cimientos en la Isla Principal', 2.4);
      this.emitHud();
      return;
    }
    if (this.phase !== 'day') {
      this.showBanner('Solo puedes colocar nuevos cimientos durante el Día', 2.4);
      this.emitHud();
      return;
    }
    this.placingFoundation = !this.placingFoundation;
    if (this.placingFoundation) {
      this.cancelWallMode();
      this.selectedFoundationId = null;
      this.boatMenuOpen = false;
      this.placementPos.copy(this.hero.pos).add(new THREE.Vector3(Math.sin(this.hero.yaw) * 6, 0, Math.cos(this.hero.yaw) * 6));
      this.updatePlacementPreview(this.placementPos.x, this.placementPos.z);
    } else {
      this.placementGhost.group.visible = false;
    }
    this.emitHud();
  }

  private updatePlacementPreview(wx: number, wz: number): void {
    if (!this.placingFoundation || this.location.kind !== 'main') {
      this.placementGhost.group.visible = false;
      return;
    }
    const existingPads = this.buildings.foundations.map((f) => ({ x: f.pos.x, z: f.pos.z }));
    const check = validateFoundationPlacement(wx, wz, this.biomeId, existingPads, this.world.obstacles);
    const cost = getFoundationCost(this.difficulty, this.buildings.foundations.length);
    const canAfford = this.gold >= cost;
    const onWall = this.buildings.wall.segments.some(
      (seg) => seg.hp > 0 && distancePointToSegment({ x: wx, z: wz }, seg.a, seg.b) < 2.55 + WALL_HALF_THICKNESS,
    );

    this.placementValid = check.valid && !onWall && canAfford;
    this.placementReason = !check.valid
      ? check.reason ?? 'Terreno bloqueado'
      : onWall
        ? 'Encima de la muralla'
        : !canAfford
          ? `Necesitas ${cost} Oro`
          : null;

    const wy = groundHeightAt(wx, wz, this.biomeId);
    this.placementPos.set(wx, wy, wz);
    this.placementGhost.group.position.set(wx, Math.max(0.15, wy), wz);
    this.placementGhost.group.visible = true;

    if (this.placementValid) {
      this.placementGhost.discMat.color.setHex(0x34d399);
      this.placementGhost.discMat.emissive.setHex(0x10b981);
      this.placementGhost.ringMat.color.setHex(0x6ee7b7);
      this.placementGhost.ringMat.emissive.setHex(0x34d399);
    } else {
      this.placementGhost.discMat.color.setHex(0xef4444);
      this.placementGhost.discMat.emissive.setHex(0xb91c1c);
      this.placementGhost.ringMat.color.setHex(0xfca5a5);
      this.placementGhost.ringMat.emissive.setHex(0xef4444);
    }
  }

  private tryCommitFoundationPlacement(): boolean {
    if (!this.placingFoundation || this.location.kind !== 'main') return false;
    this.updatePlacementPreview(this.placementPos.x, this.placementPos.z);
    const cost = getFoundationCost(this.difficulty, this.buildings.foundations.length);

    if (!this.placementValid) {
      this.showBanner(this.placementReason ?? 'No se puede colocar un cimiento aquí', 2.2);
      this.emitHud();
      return false;
    }

    this.gold -= cost;
    const slot = this.buildings.placeNewFoundation(
      this.placementPos.x,
      this.placementPos.z,
      this.combat,
      this.audio,
      false,
    );
    this.placingFoundation = false;
    this.placementGhost.group.visible = false;
    // Immediately open the Build Menu on the newly placed foundation!
    this.selectedFoundationId = slot.id;
    this.showBanner(`Cimiento colocado (-${cost} Oro). Elige qué construir.`, 2.6);
    this.emitHud();
    this.emitMinimap();
    return true;
  }

  public pressWallButton(): void {
    if (this.wallDraft) {
      this.cancelWallMode();
    } else if (this.buildings.wall.hasWall()) {
      this.toggleWallMenu();
    } else {
      this.toggleWallMode();
    }
  }

  public toggleWallMenu(): void {
    if (this.wallMenuOpen) {
      this.closeWallMenu();
      return;
    }
    if (this.screen !== 'playing' || this.location.kind !== 'main' || !this.buildings.wall.hasWall()) return;
    this.placingFoundation = false;
    this.placementGhost.group.visible = false;
    this.selectedFoundationId = null;
    this.boatMenuOpen = false;
    this.wallMenuOpen = true;
    this.emitHud();
  }

  public closeWallMenu(): void {
    if (!this.wallMenuOpen) return;
    this.wallMenuOpen = false;
    this.setTurretPlacing(false);
    this.emitHud();
  }

  public buyWallTurret(): void {
    const wall = this.buildings.wall;
    if (this.phase !== 'day') {
      this.showBanner('Solo puedes comprar torreones durante el Día', 2.4);
    } else if (wall.turrets.length >= wall.turretCap()) {
      this.showBanner(`Tu muralla nivel ${wall.level} admite ${wall.turretCap()} torreones; súbela de nivel para más`, 2.8);
    } else if (this.gold < WALL_TURRET_COST) {
      this.showBanner(`Necesitas ${WALL_TURRET_COST} Oro para un torreón`, 2.4);
    } else {
      wall.buyTurret();
      this.gold -= WALL_TURRET_COST;
      this.audio.playBuild();
      this.showBanner('Torreón comprado: colócalo en un tramo de la muralla', 2.8);
    }
    this.emitHud();
  }

  // Modo colocar: tocar un tramo pone un torreón del inventario o lo devuelve si ya había uno.
  public toggleTurretPlacing(): void {
    if (this.turretPlacing) {
      this.setTurretPlacing(false);
    } else if (this.phase !== 'day') {
      this.showBanner('Solo puedes mover torreones durante el Día', 2.4);
    } else if (this.buildings.wall.turrets.length === 0) {
      this.showBanner('Primero compra un torreón', 2.2);
    } else {
      this.setTurretPlacing(true);
    }
    this.emitHud();
  }

  // Al colocar torreones la cámara se aleja para ver toda la muralla y vuelve a su distancia al terminar.
  private setTurretPlacing(on: boolean): void {
    if (on === this.turretPlacing) return;
    this.turretPlacing = on;
    if (on) this.startWallOverview();
    else this.cameraRig.endOverview();
  }

  // Encuadra el castillo, la muralla y los edificios cercanos, sin importar cuántos haya.
  private startWallOverview(): void {
    const circle = wallViewCircle(
      this.buildings.castleLevel,
      this.buildings.foundations.map((f) => ({ x: f.pos.x, z: f.pos.z })),
      this.buildings.wall.segments,
    );
    this.cameraRig.startOverview({ ...circle, pitch: 0.98, panLimit: circle.radius + 60 });
  }

  // El panel de la muralla avisa qué parte de la pantalla deja libre, para centrar ahí la vista.
  public setWallViewArea(area: ViewArea | null): void {
    if (!this.fullMapOpen) this.cameraRig.setViewArea(area);
  }

  // Mapa completo del lugar donde está el héroe; null si en este momento no se puede abrir.
  public openFullMap(): MinimapSnapshot | null {
    if (this.screen !== 'playing' || this.sailing || this.activeDawnEvent || this.wallDraft || this.turretPlacing) return null;
    this.cancelPlacement();
    this.input.virtualMoveX = 0;
    this.input.virtualMoveZ = 0;
    this.fullMapOpen = true;
    return this.buildMinimap(true);
  }

  public closeFullMap(): void {
    if (!this.fullMapOpen) return;
    this.fullMapOpen = false;
    this.cameraRig.endOverview();
    this.cameraRig.setViewArea(null);
  }

  // Mientras se mantiene presionado el mapa, la cámara muestra ese punto; con null vuelve al héroe.
  public lookAtMapPoint(point: Vec2 | null, area: ViewArea): void {
    if (!this.fullMapOpen) return;
    this.cameraRig.setViewArea(area);
    if (!point) {
      this.cameraRig.endOverview();
      return;
    }
    const y = this.getGroundYForLocation(point.x, point.z);
    this.cameraRig.startOverview({ x: point.x, z: point.z, y, radius: 26, pitch: 0.8, panLimit: 1 });
  }

  private handleWallClick(object: THREE.Object3D, instanceId: number | null): void {
    if (!this.turretPlacing) {
      this.toggleWallMenu();
      return;
    }
    const wall = this.buildings.wall;
    const segmentIndex = wall.segmentIndexFromHit(object, instanceId);
    const result = segmentIndex === null ? 'invalid' : wall.toggleTurretAt(segmentIndex);
    if (result === 'none-available') this.showBanner('No te quedan torreones en el inventario', 2.2);
    else if (result === 'invalid') this.showBanner('La puerta no lleva torreón', 2.0);
    else if (result === 'placed' && wall.turrets.every((t) => t.segmentIndex !== null)) this.setTurretPlacing(false);
    this.emitHud();
  }

  public setWallTurretWeapon(turretId: number, weapon: BuildingType): void {
    if (!isTowerWeapon(weapon)) return;
    if (this.phase !== 'day') {
      this.showBanner('Solo puedes armar torreones durante el Día', 2.4);
      this.emitHud();
      return;
    }
    const cost = getBuildingActionCost(weapon, 0, this.difficulty, this.phase4Mods.buildingCostMult) ?? 0;
    if (this.gold < cost) {
      this.showBanner(`Necesitas ${cost} Oro para ${BUILDINGS[weapon].name}`, 2.4);
    } else {
      this.gold -= cost;
      this.buildings.wall.setTurretWeapon(turretId, weapon);
      this.audio.playBuild();
      this.showBanner(`Torreón armado: ${BUILDINGS[weapon].name} (-${cost} Oro)`, 2.6);
    }
    this.emitHud();
  }

  public upgradeWallTurret(turretId: number): void {
    const turret = this.buildings.wall.turrets.find((t) => t.id === turretId);
    if (!turret?.buildingType) return;
    const cost = getBuildingActionCost(turret.buildingType, turret.level, this.difficulty, this.phase4Mods.buildingCostMult);
    if (this.phase !== 'day') {
      this.showBanner('Solo puedes mejorar torreones durante el Día', 2.4);
    } else if (cost === null) {
      this.showBanner('Este torreón ya está en el nivel máximo', 2.2);
    } else if (this.gold < cost) {
      this.showBanner(`Necesitas ${cost} Oro para mejorar el torreón`, 2.4);
    } else {
      this.gold -= cost;
      this.buildings.wall.upgradeTurret(turretId);
      this.audio.playUpgrade();
      this.showBanner(`Torreón mejorado a nivel ${turret.level} (-${cost} Oro)`, 2.6);
    }
    this.emitHud();
  }

  // Reorganizar desde el menú de la muralla: pide la muralla sin daños para que no sirva como reparación gratis.
  public reorganizeWall(): void {
    const wall = this.buildings.wall;
    if (wall.hasWall() && wallRepairCost(wall.segments, wall.level) > 0) {
      this.showBanner('Repara la muralla antes de reorganizarla', 2.6);
      this.emitHud();
      return;
    }
    this.wallMenuOpen = false;
    this.toggleWallMode();
  }

  public toggleWallMode(): void {
    if (this.wallDraft) {
      this.cancelWallMode();
      return;
    }
    if (this.screen !== 'playing' || this.sailing) return;
    if (this.location.kind !== 'main') {
      this.showBanner('Solo puedes construir la muralla en la Isla Principal', 2.4);
      this.emitHud();
      return;
    }
    if (this.phase !== 'day') {
      this.showBanner('Solo puedes construir la muralla durante el Día', 2.4);
      this.emitHud();
      return;
    }
    this.placingFoundation = false;
    this.placementGhost.group.visible = false;
    this.selectedFoundationId = null;
    this.boatMenuOpen = false;
    this.wallMenuOpen = false;
    this.wallDraft = { stage: 'gate', gate: null, path: [], drawing: false, strokeStart: null, check: null };
    this.startWallOverview();
    this.showBanner(
      this.buildings.wall.hasWall()
        ? 'Reorganiza la muralla: coloca la puerta y dibuja de nuevo'
        : 'Coloca la puerta y luego dibuja la muralla alrededor del castillo hasta volver a ella',
      3.4,
    );
    this.emitHud();
  }

  public cancelWallMode(): void {
    if (!this.wallDraft) return;
    this.wallDraft = null;
    this.buildings.wall.clearPreview();
    this.cameraRig.endOverview();
    this.cameraRig.setViewArea(null);
    this.emitHud();
  }

  public resetWallDraft(): void {
    if (!this.wallDraft) return;
    this.wallDraft = { stage: 'gate', gate: null, path: [], drawing: false, strokeStart: null, check: null };
    this.buildings.wall.clearPreview();
    this.emitHud();
  }

  // Puntero en modo muralla: el primer toque fija la puerta; después, arrastrar o hacer clic agrega puntos al trazo.
  private handleWallPointer(phase: WallPointerPhase, x: number, z: number): void {
    const draft = this.wallDraft;
    if (!draft) return;
    if (phase === 'cancel') {
      this.undoWallStroke(draft);
      return;
    }
    if (draft.stage === 'gate') {
      if (phase === 'down') {
        draft.gate = { x, z };
        draft.stage = 'path';
        draft.drawing = true;
        draft.strokeStart = null;
        this.refreshWallDraft();
        this.emitHud();
      } else if (phase !== 'up') {
        this.buildings.wall.setPreview({ x, z }, [], []);
      }
      return;
    }
    if (phase === 'up') {
      draft.drawing = false;
      return;
    }
    if (phase === 'down') {
      draft.drawing = true;
      draft.strokeStart = draft.path.length;
    }
    if (!draft.drawing || draft.check?.closed || !draft.gate) return;
    const last = draft.path[draft.path.length - 1] ?? draft.gate;
    if (Math.hypot(x - last.x, z - last.z) < 1.0) return;
    draft.path.push({ x, z });
    this.refreshWallDraft();
  }

  // Quita lo que agregó el último trazo; si ese trazo puso la puerta, vuelve a pedirla.
  private undoWallStroke(draft: NonNullable<typeof this.wallDraft>): void {
    if (draft.stage === 'gate' || !draft.drawing) return;
    if (draft.strokeStart === null) {
      this.resetWallDraft();
      return;
    }
    draft.drawing = false;
    draft.path.length = draft.strokeStart;
    this.refreshWallDraft();
    this.emitHud();
  }

  private refreshWallDraft(): void {
    const draft = this.wallDraft;
    if (!draft || !draft.gate) return;
    draft.check = checkWallLayout(draft.gate, draft.path, {
      biomeId: this.biomeId,
      castleLevel: this.buildings.castleLevel,
      obstacles: this.world.obstacles,
      foundations: this.buildings.foundations.map((f) => ({ x: f.pos.x, z: f.pos.z })),
    });
    if (draft.check.closed) draft.drawing = false;
    this.buildings.wall.setPreview(draft.gate, draft.check.segments, draft.check.issues);
  }

  // Solo los tramos que pasen del saldo comprado, más la puerta si es la primera muralla.
  private getWallDraftCost(): number {
    const check = this.wallDraft?.check;
    if (!check) return 0;
    const wall = this.buildings.wall;
    return wallBuildCost(check.segments.length, wall.ownedSegments, wall.gateOwned, wall.level);
  }

  public confirmWall(): void {
    const draft = this.wallDraft;
    if (!draft || !draft.gate || !draft.check) return;
    if (!draft.check.valid) {
      this.showBanner(draft.check.reason ?? 'La muralla no se puede construir así', 2.6);
      this.emitHud();
      return;
    }
    const cost = this.getWallDraftCost();
    if (this.gold < cost) {
      this.showBanner(`Necesitas ${cost} Oro para esta muralla`, 2.6);
      this.emitHud();
      return;
    }
    const count = draft.check.segments.length;
    this.gold -= cost;
    this.buildings.wall.build(draft.gate, draft.path);
    this.audio.playBuild();
    this.cancelWallMode();
    this.showBanner(`¡Muralla levantada! ${count} tramos (-${cost} Oro)`, 3.0);
    this.emitHud();
    this.emitMinimap();
  }

  private buildWallInfo(): WallInfo {
    const wall = this.buildings.wall;
    const nextLevel = wall.level + 1;
    return {
      exists: wall.hasWall(),
      level: wall.level,
      segments: wall.segments.length,
      ownedSegments: wall.ownedSegments,
      segmentMaxHp: wallSegmentMaxHp(wall.level, false),
      nextLevelSegmentHp: wall.level < 3 ? wallSegmentMaxHp(wall.level + 1, false) : null,
      repairCost: wall.hasWall() ? wallRepairCost(wall.segments, wall.level) : 0,
      upgradeCost: wallUpgradeCost(wall.level, this.buildings.castleLevel),
      nextLevelCastleRequired: nextLevel <= 3 ? nextLevel : null,
      damagedSegments: wall.segments.filter((seg) => seg.hp > 0 && seg.hp < seg.maxHp).length,
      destroyedSegments: wall.segments.filter((seg) => seg.hp <= 0).length,
      menuOpen: this.wallMenuOpen,
      turretCap: wall.turretCap(),
      turretCost: WALL_TURRET_COST,
      turretPlacing: this.turretPlacing,
      turretsInInventory: wall.turrets.filter((t) => t.segmentIndex === null).length,
      turrets: wall.turrets.map((t) => ({
        id: t.id,
        placed: t.segmentIndex !== null,
        weapon: t.buildingType,
        weaponName: t.buildingType ? BUILDINGS[t.buildingType].name : null,
        level: t.level,
        upgradeCost: t.buildingType
          ? getBuildingActionCost(t.buildingType, t.level, this.difficulty, this.phase4Mods.buildingCostMult)
          : null,
        active: t.segmentIndex !== null && t.buildingType !== null && (wall.segments[t.segmentIndex]?.hp ?? 0) > 0,
      })),
      weaponOptions: TOWER_WEAPONS.map((type) => ({
        type,
        name: BUILDINGS[type].name,
        cost: getBuildingActionCost(type, 0, this.difficulty, this.phase4Mods.buildingCostMult) ?? 0,
      })),
    };
  }

  // Sube toda la muralla un nivel a costo fijo; pide que el castillo ya tenga ese nivel.
  public upgradeWall(): void {
    if (this.screen !== 'playing') return;
    const wall = this.buildings.wall;
    if (this.phase !== 'day') {
      this.showBanner('Solo puedes mejorar la muralla durante el Día', 2.4);
    } else if (!wall.hasWall()) {
      this.showBanner('Primero construye la muralla con el botón Muralla', 2.4);
    } else if (wall.level >= 3) {
      this.showBanner('La muralla ya está en el nivel máximo', 2.4);
    } else {
      const cost = wallUpgradeCost(wall.level, this.buildings.castleLevel);
      if (cost === null) {
        this.showBanner(`Para la muralla nivel ${wall.level + 1} necesitas el castillo en nivel ${wall.level + 1}`, 2.8);
      } else if (this.gold < cost) {
        this.showBanner(`Necesitas ${cost} Oro para mejorar la muralla`, 2.4);
      } else {
        this.gold -= cost;
        wall.setLevel(wall.level + 1);
        this.audio.playUpgrade();
        this.showBanner(`¡Muralla mejorada a nivel ${wall.level}! (-${cost} Oro)`, 3.0);
      }
    }
    this.emitHud();
  }

  // Repara la muralla con el oro que alcance: primero los huecos y luego los tramos más dañados.
  public repairWall(): void {
    if (this.screen !== 'playing') return;
    const wall = this.buildings.wall;
    const total = wall.hasWall() ? wallRepairCost(wall.segments, wall.level) : 0;
    if (this.phase !== 'day') {
      this.showBanner('Solo puedes reparar la muralla durante el Día', 2.4);
    } else if (total === 0) {
      this.showBanner('La muralla no tiene daños', 2.2);
    } else {
      const { spent, repaired } = wall.repair(this.gold);
      if (repaired === 0) {
        this.showBanner(`Necesitas oro para reparar la muralla (total ${total} Oro)`, 2.6);
      } else {
        this.gold -= spent;
        this.audio.playBuild();
        this.showBanner(
          spent < total
            ? `Reparaste ${repaired} tramos (-${spent} Oro). Falta oro para el resto`
            : `Muralla reparada (-${spent} Oro)`,
          3.0,
        );
      }
    }
    this.emitHud();
    this.emitMinimap();
  }

  private buildWallDraftInfo(): WallDraftInfo | null {
    const draft = this.wallDraft;
    if (!draft) return null;
    const check = draft.check;
    const wall = this.buildings.wall;
    const cost = this.getWallDraftCost();
    return {
      stage: draft.stage,
      segments: check?.segments.length ?? 0,
      cap: check?.cap ?? WALL_SEGMENT_CAP[Math.max(0, Math.min(2, this.buildings.castleLevel - 1))],
      cost,
      ownedSegments: wall.ownedSegments,
      closed: check?.closed ?? false,
      valid: check?.valid ?? false,
      canAfford: this.gold >= cost,
      reason: check?.reason ?? null,
      rebuilding: wall.hasWall(),
    };
  }

  // --------------------------------------------------------------------------
  // BUILDING & ARMORY ACTIONS
  // --------------------------------------------------------------------------

  public selectFoundation(id: string | null): void {
    this.selectedFoundationId = id;
    if (id) {
      this.wallMenuOpen = false;
      this.setTurretPlacing(false);
      this.placingFoundation = false;
      this.placementGhost.group.visible = false;
      this.boatMenuOpen = false;
    }
    this.emitHud();
  }

  public buildOnSelectedFoundation(type: BuildingType): void {
    if (!this.selectedFoundationId || this.selectedFoundationId === 'castle') return;
    const res = this.buildings.buildOrUpgrade(
      this.selectedFoundationId,
      type,
      this.gold,
      this.difficulty,
      this.combat,
      this.audio,
    );
    if (res) {
      this.gold -= res.cost;
      this.selectedFoundationId = null;
      if (res.supplyCapped) {
        this.showBanner('¡Suministros llenos! Construye o mejora Granjas para desplegar más tropas', 3.0);
      }
      this.emitHud();
      this.emitMinimap();
    }
  }

  public upgradeSelectedFoundation(): void {
    if (!this.selectedFoundationId) return;
    if (this.selectedFoundationId === 'castle') {
      const res = this.buildings.upgradeCastle(this.gold, this.difficulty, this.combat, this.audio);
      if (res) {
        this.gold -= res.cost;
        this.showBanner(`Castillo mejorado a Nivel ${res.newLevel}`, 2.4);
        this.selectedFoundationId = null;
        this.emitHud();
      }
      return;
    }

    const res = this.buildings.buildOrUpgrade(
      this.selectedFoundationId,
      null,
      this.gold,
      this.difficulty,
      this.combat,
      this.audio,
    );
    if (res) {
      this.gold -= res.cost;
      this.selectedFoundationId = null;
      if (res.supplyCapped) {
        this.showBanner('¡Suministros llenos! Mejora tus Granjas para entrenar el resto del pelotón', 3.0);
      }
      this.emitHud();
    }
  }

  public buyArmoryWeapon(weaponId: WeaponId): boolean {
    const ok = this.saveManager.unlockOrUpgradeWeapon(weaponId);
    if (ok) {
      const save = this.saveManager.getData();
      this.hero.syncWithSave(save);
      this.audio.playUpgrade();
      this.callbacks.onSaveChange({ ...save });
      this.emitHud();
    }
    return ok;
  }

  public buyArmoryUpgrade(upgradeId: UpgradeId): boolean {
    const ok = this.saveManager.buyPermanentUpgrade(upgradeId);
    if (ok) {
      const save = this.saveManager.getData();
      this.hero.syncWithSave(save);
      this.audio.playUpgrade();
      this.callbacks.onSaveChange({ ...save });
      this.emitHud();
    }
    return ok;
  }

  // --------------------------------------------------------------------------
  // CAVE ENTRY / EXIT (Works on Main Island AND Remote Boat Islands!)
  // --------------------------------------------------------------------------

  private enterCave(caveId: string): void {
    const cave = this.world.getCaveById(caveId);
    if (!cave) return;
    if (this.phase !== 'day') {
      this.showBanner('No puedes entrar a una cueva durante la batalla', 2.4);
      return;
    }
    if (this.night < cave.layout.unlockNight) {
      this.showBanner(`${cave.layout.name} se desbloquea el Día ${cave.layout.unlockNight}`, 2.8);
      return;
    }

    this.cancelWallMode();
    this.wallMenuOpen = false;
    this.setTurretPlacing(false);
    this.enemies.resetGuardiansAtHome(this.getCurrentLocationKey());
    this.location = { kind: 'cave', caveId };
    this.selectedFoundationId = null;
    this.placingFoundation = false;
    this.boatMenuOpen = false;
    this.placementGhost.group.visible = false;

    this.world.setActiveCaveRoom(caveId);
    this.buildings.root.visible = false;
    this.enemies.setActiveLocation(caveId);

    const spawn = cave.layout.system?.spawn ?? { x: 0, z: cave.layout.roomRadius - 6.8 };
    this.hero.teleportTo(spawn.x, 0, spawn.z, Math.PI);
    this.buildings.clearHoldIfLocationMismatch(caveId);
    this.buildings.relocateExpeditionSquad(this.hero.pos, caveId, this.getGroundYForLocation);
    this.cameraRig.look.copy(this.hero.pos);

    this.applyAtmosphere(this.nightBlend);
    this.audio.playNightBell();
    const kl = getControlKeyLabels(this.getControlScheme());
    this.showBanner(`Has entrado a ${cave.layout.name}. Usa [${kl.interact}] o clic en el portal verde para salir.`, 3.5);
    this.emitHud();
    this.emitMinimap();
  }

  private exitCaveToSurface(): void {
    if (this.location.kind !== 'cave') return;
    this.enemies.resetGuardiansAtHome(this.location.caveId);
    const cave = this.world.getCaveById(this.location.caveId);
    const parentLoc = cave?.parentLocation ?? 'main';

    if (parentLoc === 'main') {
      this.location = { kind: 'main' };
    } else {
      this.location = { kind: 'island', islandId: parentLoc };
    }

    this.world.setActiveCaveRoom(null);
    this.buildings.root.visible = true;
    this.enemies.setActiveLocation(parentLoc);

    if (cave) {
      const spawn = getCaveExitSpawn(cave, this.world);
      this.hero.teleportTo(spawn.x, this.getGroundYForLocation(spawn.x, spawn.z), spawn.z, spawn.yaw);
    } else {
      this.hero.teleportTo(0, groundHeightAt(0, 8.2, this.biomeId), 8.2, 0);
    }
    this.buildings.clearHoldIfLocationMismatch(parentLoc);
    this.buildings.relocateExpeditionSquad(this.hero.pos, parentLoc, this.getGroundYForLocation);
    this.cameraRig.look.copy(this.hero.pos);

    this.applyAtmosphere(this.nightBlend);
    this.showBanner(`Has regresado a ${this.getLocationLabel()} a salvo`, 2.4);
    this.emitHud();
    this.emitMinimap();
  }

  public closeBoatMenu(): void {
    this.boatMenuOpen = false;
    this.emitHud();
  }

  public sailToDestination(destId: 'main' | string): void {
    if (this.screen !== 'playing' || this.sailing) return;
    if (this.phase !== 'day') {
      this.showBanner('Solo puedes zarpar durante el Día', 2.4);
      return;
    }

    if (destId !== 'main') {
      const targetIsl = this.world.getBoatIslandById(destId);
      if (!targetIsl) return;
      if (this.night < targetIsl.layout.unlockNight) {
        this.showBanner(`${targetIsl.layout.name} se desbloquea el Día ${targetIsl.layout.unlockNight}`, 2.6);
        return;
      }
    }

    this.cancelWallMode();
    this.wallMenuOpen = false;
    this.setTurretPlacing(false);
    this.boatMenuOpen = false;
    this.selectedFoundationId = null;
    this.placingFoundation = false;
    this.placementGhost.group.visible = false;

    const fromIslandId = this.location.kind === 'island' ? this.location.islandId : null;
    const glide = this.world.layout.glide;
    if (glide) {
      // Desde una isla solo se vuelve por el portal; a las islas se planea desde el saliente.
      if (destId === 'main') {
        if (fromIslandId) this.returnThroughCultPortal(glide.returnPoint);
        return;
      }
      if (fromIslandId) return;
    }
    const plan = planVoyage(destId, this.world, this.biomeId, fromIslandId);
    if (!plan) return;
    this.enemies.resetGuardiansAtHome(this.getCurrentLocationKey());
    if (glide) {
      const startPos = this.world.mainBoatAnchorPos.clone();
      this.sailing = {
        targetId: destId,
        startPos,
        endPos: plan.endPos,
        path: [
          { x: startPos.x, z: startPos.z },
          { x: plan.endPos.x, z: plan.endPos.z },
        ],
        disembarkPos: plan.disembarkPos,
        progress: 0,
        duration: getGlideDuration(startPos, plan.endPos),
        wakeTimer: 0,
        glide: true,
      };
      this.audio.playDash();
      this.showBanner(`Planeando hacia ${plan.destinationLabel}...`, 2.4);
      this.emitHud();
      return;
    }
    const startPos = this.world.boatGroup.position.clone();
    const path: Vec2[] = [
      { x: startPos.x, z: startPos.z },
      ...plan.via,
      { x: plan.endPos.x, z: plan.endPos.z },
    ];
    this.sailing = {
      targetId: destId,
      startPos,
      endPos: plan.endPos,
      path,
      disembarkPos: plan.disembarkPos,
      progress: 0,
      duration: getVoyageDuration(path),
      wakeTimer: 0,
      glide: false,
    };

    this.audio.playDash();
    this.showBanner(`Zarpando hacia ${plan.destinationLabel}...`, 2.4);
    this.emitHud();
  }

  // Portal del Culto: de la isla al lado del castillo al instante, con el escuadrón; el planeador vuelve a su saliente.
  private returnThroughCultPortal(returnPoint: Vec2): void {
    this.enemies.resetGuardiansAtHome(this.getCurrentLocationKey());
    this.combat.spawnBurst(this.hero.pos.clone(), 0xf97316, 16, 6, 1, 0.6, 2);
    this.location = { kind: 'main' };
    const key = this.getCurrentLocationKey();
    this.enemies.setActiveLocation(key);
    // Aparece 4 m delante del portal, del lado del castillo.
    const len = Math.hypot(returnPoint.x, returnPoint.z) || 1;
    const x = returnPoint.x - (returnPoint.x / len) * 4;
    const z = returnPoint.z - (returnPoint.z / len) * 4;
    this.hero.teleportTo(x, groundHeightAt(x, z, this.biomeId), z, Math.atan2(-x, -z));
    this.buildings.clearHoldIfLocationMismatch(key);
    this.buildings.relocateExpeditionSquad(this.hero.pos, key, this.getGroundYForLocation);
    this.world.boatGroup.position.copy(this.world.mainBoatAnchorPos);
    this.world.boatGroup.rotation.set(0, this.world.boatRestYaw, 0);
    this.combat.spawnBurst(this.hero.pos.clone(), 0xf97316, 16, 6, 1, 0.6, 2);
    this.audio.playDash();
    this.showBanner('Cruzaste el Portal del Culto: estás junto al castillo', 2.8);
    this.emitHud();
    this.emitMinimap();
  }

  private updateSailing(dt: number): void {
    if (!this.sailing) return;
    this.sailing.progress = Math.min(1, this.sailing.progress + dt / this.sailing.duration);
    const pose = this.sailing.glide
      ? getGlidePose(this.sailing.startPos, this.sailing.endPos, this.sailing.progress, this.elapsed)
      : getSailingPoseOnPath(this.sailing.path, this.sailing.progress, this.elapsed);
    const { boatX: bx, boatY: by, boatZ: bz, yaw } = pose;

    this.world.boatGroup.position.set(bx, by, bz);
    this.world.boatGroup.rotation.y = yaw;
    this.world.boatGroup.rotation.z = pose.roll;

    this.hero.teleportTo(pose.heroX, by + 1.0, pose.heroZ, yaw);
    this.buildings.positionSquadOnBoat(this.world.boatGroup.position, yaw);

    this.sailing.wakeTimer -= dt;
    if (!this.sailing.glide && this.sailing.wakeTimer <= 0) {
      this.sailing.wakeTimer = 0.09;
      this.combat.spawnBurst(
        new THREE.Vector3(bx - Math.sin(yaw) * 2.5, 0.1, bz - Math.cos(yaw) * 2.5),
        0xe0f2fe,
        4,
        3.5,
        0.55,
        0.35,
        3,
      );
    }

    if (this.sailing.progress >= 1) {
      const targetId = this.sailing.targetId;
      const land = this.sailing.disembarkPos;
      if (this.sailing.glide) this.world.boatGroup.rotation.z = 0;
      this.sailing = null;

      this.location = targetId === 'main' ? { kind: 'main' } : { kind: 'island', islandId: targetId };
      const newLocKey = this.getCurrentLocationKey();
      this.enemies.setActiveLocation(newLocKey);
      this.hero.teleportTo(land.x, land.y, land.z);
      this.buildings.clearHoldIfLocationMismatch(newLocKey);
      this.buildings.relocateExpeditionSquad(this.hero.pos, newLocKey, this.getGroundYForLocation);

      this.showBanner(`Has desembarcado en ${this.getLocationLabel()}`, 2.8);
      this.emitHud();
      this.emitMinimap();
    }
  }

  // --------------------------------------------------------------------------
  // INTERACTION (Key C — Chests, Caves on Main & Islands, Boat Dock, Foundations & Castle)
  // --------------------------------------------------------------------------

  private handleInteract(): void {
    if (this.screen !== 'playing' || this.sailing) return;

    if (this.placingFoundation) {
      this.tryCommitFoundationPlacement();
      return;
    }

    const target = findInteractTarget({
      heroPos: this.hero.pos,
      location: this.location,
      world: this.world,
      buildings: this.buildings,
      foundationRadius: 5.8,
      wallSegments: this.buildings.wall.segments,
    });
    const locKey = this.getCurrentLocationKey();

    if (target?.kind === 'chest') {
      this.openChest(target.chest, locKey);
      return;
    }
    if (target?.kind === 'caveExit') {
      this.exitCaveToSurface();
      return;
    }
    if (this.location.kind === 'cave') return;
    if (target?.kind === 'caveEntrance') {
      this.enterCave(target.cave.layout.id);
      return;
    }
    if (target?.kind === 'islandDock') {
      this.boatMenuOpen = !this.boatMenuOpen;
      this.emitHud();
      return;
    }
    if (this.location.kind === 'island') return;
    if (target?.kind === 'mainDock') {
      if (this.phase !== 'day') {
        this.showBanner(this.world.layout.glide ? 'Solo puedes planear durante el Día' : 'Solo puedes zarpar en barco durante el Día', 2.4);
      } else {
        this.boatMenuOpen = !this.boatMenuOpen;
      }
      this.emitHud();
      return;
    }

    if (target?.kind === 'wall') {
      this.toggleWallMenu();
    } else if (target?.kind === 'castle') {
      this.selectedFoundationId = this.selectedFoundationId === 'castle' ? null : 'castle';
      this.emitHud();
    } else if (target?.kind === 'foundation') {
      this.selectedFoundationId = this.selectedFoundationId === target.slot.id ? null : target.slot.id;
      this.emitHud();
    } else {
      const kl = getControlKeyLabels(this.getControlScheme());
      this.showBanner(
        `Acércate a un cimiento para construir [${kl.interact}] o pulsa [${kl.foundation}] para colocar uno nuevo`,
        2.6,
      );
      this.emitHud();
    }
  }

  // Abre el cofre si ya no lo protege ningún guardián: oro, coronas, XP del Señor y posible reliquia.
  private openChest(c: WorldChest, locKey: string): void {
    const sealedUntil = sealedChestDay(this.campaignDay(), c.id);
    if (sealedUntil !== null) {
      this.audio.playHitImpact(false);
      this.showBanner(`Este cofre es la misión del Día ${sealedUntil}. Hasta entonces está sellado`, 2.8);
      this.emitHud();
      return;
    }
    const remainingGuards = countRemainingChestGuardians(c.pos, c.tier, locKey, this.enemies.enemies);
    if (remainingGuards > 0) {
      this.enemies.alertGuardiansNear(locKey, c.pos.x, c.pos.z, 20, 10);
      this.combat.spawnGroundRing(c.pos.x, c.pos.y, c.pos.z, 3.8, 0xef4444, 0.5, undefined, true);
      this.audio.playHitImpact(false);
      this.showBanner(
        remainingGuards === 1
          ? 'Cofre sellado — Derrota al guardián que lo protege antes de abrirlo'
          : `Cofre sellado — Derrota a los ${remainingGuards} guardianes que lo protegen`,
        2.8,
      );
      this.emitHud();
      return;
    }
    c.opened = true;
    this.runChestsOpened += 1;
    this.audio.playChestOpen();
    const diff = DIFFICULTIES[this.difficulty];
    const goldAmt = Math.max(6, Math.round(c.gold * diff.killGoldMult));
    this.addGold(goldAmt, c.pos);
    if (c.crowns > 0) this.addCrowns(c.crowns, c.pos);
    const xpGain = c.tier === 'boss' ? 55 : c.tier === 'epic' ? 35 : c.tier === 'hard' ? 22 : 12;
    this.grantLordXp(xpGain, c.pos);
    this.combat.spawnBurst(
      c.pos.clone().add(new THREE.Vector3(0, 1.4, 0)),
      c.tier === 'boss' ? 0xff4560 : 0xffd24c,
      c.tier === 'boss' ? 36 : 22,
      c.tier === 'boss' ? 9.5 : 7.5,
      c.tier === 'boss' ? 1.3 : 1.0,
      0.65,
    );
    const droppedRelic =
      c.tier === 'boss' ||
      (c.tier === 'epic' && Math.random() < 0.65) ||
      (c.tier === 'hard' && Math.random() < 0.25)
        ? this.grantRelicFrom(c.tier === 'boss' ? 'boss' : 'high_chest', c.pos)
        : null;
    if (!droppedRelic) {
      this.showBanner(
        c.crowns > 0
          ? `¡${c.label}: +${goldAmt} Oro y +${c.crowns} Coronas!`
          : `¡${c.label}: +${goldAmt} Oro!`,
        3.4,
      );
    }
    this.evaluateMissions();
    this.emitHud();
    this.emitMinimap();
  }

  private getNearbyInteractHint(): string | null {
    return getNearbyInteractHint({
      screen: this.screen,
      heroAlive: this.hero.isAlive(),
      isSailing: this.sailing !== null,
      controlScheme: this.getControlScheme(),
      placingFoundation: this.placingFoundation,
      placementValid: this.placementValid,
      placementReason: this.placementReason,
      difficulty: this.difficulty,
      heroPos: this.hero.pos,
      location: this.location,
      night: this.night,
      world: this.world,
      enemies: this.enemies,
      buildings: this.buildings,
      glideTravel: !!this.world.layout.glide,
      chestSealedUntil: (id) => sealedChestDay(this.campaignDay(), id),
    });
  }

  // --------------------------------------------------------------------------
  // MISSIONS EVALUATION & BOAT DESTINATIONS
  // --------------------------------------------------------------------------

  private campaignDay(): CampaignDay {
    return { biomeId: this.biomeId, night: this.night, isInfinite: this.isInfinite, completed: this.completedMissionIds };
  }

  private canRepeatDay(): boolean {
    return canRepeatDay(this.phase, this.dayCheckpoint !== null, !!this.finalBattle?.castleDown);
  }

  private isMissionCompletedCheck(missionId: string): boolean {
    if (this.completedMissionIds.has(missionId)) return true;
    const m = getMissions(this.biomeId).find((x) => x.id === missionId);
    if (!m) return false;

    if (m.targetKind === 'chest' || m.targetKind === 'camp_clear') {
      const chest = this.world.chests.find((c) => c.id === m.targetId);
      return Boolean(chest?.opened);
    }

    const chestsInLoc = this.world.chests.filter((c) => c.locationKey === m.targetId);
    const allChestsOpened = chestsInLoc.length > 0 && chestsInLoc.every((c) => c.opened);
    const remainingEnemies = this.enemies.getLivingCountInLocation(m.targetId);
    return allChestsOpened && remainingEnemies === 0;
  }

  private evaluateMissions(): void {
    for (const m of getMissions(this.biomeId)) {
      if (!canCompleteMission(this.campaignDay(), m)) continue;
      if (this.isMissionCompletedCheck(m.id)) {
        this.completedMissionIds.add(m.id);
        this.audio.playDawnFanfare();
        this.addGold(m.rewardGold, this.hero.pos);
        this.addCrowns(m.rewardCrowns, this.hero.pos);
        this.grantLordXp(45, this.hero.pos);
        this.showBanner(
          `¡MISIÓN COMPLETADA: ${m.title}! +${m.rewardGold} Oro y +${m.rewardCrowns} Coronas` +
            (missionOfDay(this.campaignDay())?.id === m.id ? ' · Ya puedes iniciar la batalla de hoy' : ''),
          4.6,
        );
      }
    }
  }

  private buildMissionSnapshot(): MissionProgressItem[] {
    for (const m of getMissions(this.biomeId)) {
      if (this.night >= m.unlockNight && isAtMission(m, this.location, this.hero.pos, this.world.chests)) {
        this.reachedMissionIds.add(m.id);
      }
    }
    return buildMissionSnapshot(
      this.biomeId,
      this.completedMissionIds,
      this.night,
      this.reachedMissionIds,
      !!this.world.layout.glide,
      this.world,
      this.enemies,
    );
  }

  private buildBoatOptions(): BoatTravelOption[] {
    return buildBoatOptions(this.biomeId, this.night, this.world, this.location.kind === 'island');
  }

  // --------------------------------------------------------------------------
  // ECONOMY, REWARDS & OUTCOME TRANSITIONS
  // --------------------------------------------------------------------------

  private addGold(amount: number, worldPos: THREE.Vector3, applyRewardMult = true): void {
    if (amount <= 0) return;
    const finalAmt = applyRewardMult
      ? Math.max(1, Math.round(amount * (this.phase4Mods?.goldRewardMult ?? 1)))
      : Math.round(amount);
    this.gold += finalAmt;
    this.runGoldEarned += finalAmt;
    this.audio.playCoinCollect();
    this.combat.emitFloatingText(
      worldPos.clone().add(new THREE.Vector3(0, 2.2, 0)),
      `+${finalAmt} Oro`,
      'gold',
      this.camera,
      this.viewportW,
      this.viewportH,
    );
  }

  /**
   * Crowns earned from chests/missions/ambushes during the day stay provisional
   * until the player survives a Night (banked at Dawn) or achieves Victory,
   * eliminating the Day-1 enter->loot->quit crown farming exploit!
   */
  private addCrowns(amount: number, worldPos?: THREE.Vector3, immediate = false): void {
    if (amount <= 0) return;
    const amt = Math.floor(amount);
    if (immediate) {
      this.runCrownsEarned += amt;
      this.saveManager.addCrowns(amt);
      this.callbacks.onSaveChange({ ...this.saveManager.getData() });
    } else {
      this.pendingCrowns += amt;
    }
    if (worldPos) {
      this.combat.emitFloatingText(
        worldPos.clone().add(new THREE.Vector3(0, 2.9, 0)),
        immediate ? `+${amt} Coronas` : `+${amt} Coronas (pend.)`,
        'crown',
        this.camera,
        this.viewportW,
        this.viewportH,
      );
    }
  }

  private onEnemyKilled = (e: ActiveEnemy): void => {
    if (e.structure) this.onStructureDestroyed(e);
    if (e.box) return;
    this.runEnemiesDefeated += 1;
    this.saveManager.recordEnemyKill();

    const marketBonus = e.locationKey === 'main' ? this.buildings.getMarketBonusGold(e.pos) : 0;
    const totalGold = e.goldReward + marketBonus;
    this.addGold(totalGold, e.pos);

    if (this.phase4Mods.heroLifesteal > 0) {
      this.hero.heal(this.phase4Mods.heroLifesteal, this.combat, this.camera, this.viewportW, this.viewportH, false);
    }

    const xpAmt = e.isBoss
      ? 60
      : e.type === 'brute' || e.type === 'shieldbearer' || e.type === 'shaman' || e.type === 'pyromancer'
        ? 14
        : 7;
    this.grantLordXp(xpAmt, e.pos);

    if (e.isBoss) {
      this.grantRelicFrom('boss', e.pos);
    }
    this.evaluateMissions();
  };

  private triggerDawnSequence(): void {
    this.phase = 'dawn';
    this.dawnTimer = 2.8;
    this.audio.playDawnFanfare();

    this.buildings.repairAllAtDawn(this.difficulty, this.combat);
    const upkeep = armyUpkeepCost(this.buildings.getSuppliesUsed(), this.buildings.getSuppliesCapacity());
    this.gold = Math.max(0, this.gold - upkeep);
    this.hero.healFullAtDawn(this.combat, this.camera, this.viewportW, this.viewportH);
    this.enemies.nextWaveHpMult = 1;
    this.nextWaveHpReduction = 0;

    const income = this.buildings.spawnDawnIncomeCoins(this.combat);

    const crownBonus =
      this.currentWave?.crownReward ??
      computeDawnCrownReward(this.night, this.biomeId, false, this.difficulty);
    const { totalBanked, nextPending } = computeCrownBankingOnDawn(this.pendingCrowns, crownBonus);
    const securedFromDay = this.pendingCrowns;
    this.pendingCrowns = nextPending;
    this.addCrowns(totalBanked, this.hero.pos, true);
    this.grantLordXp(45, this.hero.pos);

    if (this.isInfinite) {
      this.saveManager.recordInfiniteNight(this.night);
    }

    const crownMsg =
      securedFromDay > 0
        ? `¡+${totalBanked} Coronas aseguradas (${securedFromDay} botín + ${crownBonus} batalla)!`
        : `+${totalBanked} Coronas aseguradas`;
    const upkeepMsg = upkeep > 0 ? ` · Mantenimiento del ejército -${upkeep} Oro` : '';
    this.showBanner(`¡BATALLA GANADA! Amanece un nuevo día · Castillo 100% · +${income} Oro${upkeepMsg} · ${crownMsg}`, 4.0);
    this.emitHud();
  }

  private finishRun(victory: boolean): void {
    const biome = BIOMES[this.biomeId];
    if (victory) {
      this.audio.playVictory();
      this.saveManager.recordBiomeComplete(this.biomeId);
      const victoryCrowns = this.difficulty === 'hard' ? 24 : 16;
      const { totalBanked, nextPending } = computeCrownBankingOnDawn(this.pendingCrowns, victoryCrowns);
      this.pendingCrowns = nextPending;
      this.addCrowns(totalBanked, undefined, true);
      this.saveManager.clearActiveRun();
    } else {
      this.audio.playDefeat();
      this.saveManager.save();
    }

    this.runStats = {
      victory,
      biomeId: this.biomeId,
      biomeName: biome.name,
      difficulty: this.difficulty,
      isInfinite: this.isInfinite,
      nightsSurvived: victory ? this.night : Math.max(0, this.night - 1),
      totalNights: biome.nights,
      enemiesDefeated: this.runEnemiesDefeated,
      chestsOpened: this.runChestsOpened,
      missionsCompleted: this.completedMissionIds.size,
      totalGoldEarned: this.runGoldEarned,
      crownsEarned: this.runCrownsEarned,
      elapsedSeconds: Math.round(this.runElapsed),
      castleHpPercent: Math.round((this.buildings.castleHp / this.buildings.castleMaxHp) * 100),
      retryDayNumber: this.dayCheckpoint?.night ?? this.night,
    };

    this.selectedFoundationId = null;
    this.placingFoundation = false;
    this.boatMenuOpen = false;
    this.syncBodyState('gameover');
    this.callbacks.onSaveChange({ ...this.saveManager.getData() });
    this.emitHud();
  }

  private showBanner(msg: string, duration = 2.8): void {
    this.bannerMessage = msg;
    this.bannerTimer = duration;
  }

  // --------------------------------------------------------------------------
  // ATMOSPHERE & CAMERA RIG
  // --------------------------------------------------------------------------

  private applyAtmosphere(nightBlend: number): void {
    applyAtmosphere(
      {
        scene: this.scene,
        fog: this.fog,
        sun: this.dirLight,
        hemi: this.hemiLight,
        villageTorch: this.villageTorchLight,
      },
      this.biomeId,
      this.weatherId,
      this.location.kind === 'cave',
      nightBlend,
    );
    // Desde la vista general la niebla taparía el suelo: se aclara en proporción a la distancia.
    const far = this.cameraRig.overviewDistance();
    if (far !== null) this.fog.density *= Math.min(1, 45 / far);
  }

  // La vista cercana cede el paso a la de arriba mientras se construye, se mira el mapa o se navega.
  private closeViewActive(): boolean {
    return (
      this.screen !== 'title' &&
      this.saveManager.getData().settings.closeView &&
      !this.placingFoundation &&
      !this.wallDraft &&
      !this.sailing &&
      !this.cameraRig.isOverview()
    );
  }

  // Con un panel o una ventana abierta hace falta el cursor.
  private syncMouseLook(): void {
    this.input.setMouseLook(
      this.screen === 'playing' &&
        !this.modalPaused &&
        !this.activeDawnEvent &&
        !this.selectedFoundationId &&
        !this.boatMenuOpen &&
        !this.wallMenuOpen &&
        this.closeViewActive() &&
        window.matchMedia('(pointer: fine)').matches,
    );
  }

  public toggleView(): void {
    const close = !this.saveManager.getData().settings.closeView;
    this.saveManager.setCloseView(close);
    this.callbacks.onSaveChange({ ...this.saveManager.getData() });
    if (close && this.screen === 'playing') this.showBanner('Acerca la cámara (rueda o dos dedos) para ver por los ojos del héroe', 3);
    this.emitHud();
  }

  private cameraSpace(): CameraSpace {
    const onMain = this.location.kind === 'main';
    const cave = this.location.kind === 'cave' ? this.world.getCaveById(this.location.caveId) : null;
    return {
      groundY: this.getGroundYForLocation,
      cave: cave ? { system: cave.layout.system, radius: cave.layout.roomRadius } : null,
      buildings: onMain ? this.buildings.foundations.filter((f) => f.buildingType !== null).map((f) => f.pos) : null,
      walls: onMain ? this.buildings.wall.segments : [],
      fortress: onMain && !this.finalBattle?.openGates.length ? (this.world.layout.fortress ?? null) : null,
      rocks: this.world.solidObstaclesByLocation[this.getCurrentLocationKey()] ?? [],
    };
  }

  // De cerca se apunta al centro de la pantalla: el primer punto de suelo en esa línea, o lejos si se mira al horizonte.
  private aimFromCloseView(): Vec2 | null {
    if (!this.cameraRig.isCloseView()) return null;
    const dir = this.cameraRig.closeDirection(_closeAim);
    const aim = this.input.aimWorldPos;
    const from = this.camera.position;
    for (let d = 2; d <= 48; d += 1) {
      aim.copy(from).addScaledVector(dir, d);
      if (aim.y <= this.getGroundYForLocation(aim.x, aim.z) + 0.1) break;
    }
    const flat = Math.hypot(dir.x, dir.z) || 1;
    return { x: dir.x / flat, z: dir.z / flat };
  }

  // Cielo, pasto y textura del suelo que solo se usan de cerca.
  private updateCloseScene(): void {
    const amount = this.cameraRig.closeAmount;
    closeLook.amount.value = amount;
    const outside = amount > 0 && this.location.kind !== 'cave';
    this.closeSky.mesh.visible = outside;
    if (outside) {
      this.closeSky.update({
        sky: this.scene.background as THREE.Color,
        fog: this.fog.color,
        sunColor: this.dirLight.color,
        sunDir: _closeAim.set(34, 52, 28),
        night: this.nightBlend,
        clouds: SKY_CLOUDS[this.weatherId],
        elapsed: this.elapsed,
      });
    }
    if (!this.grass) return;
    this.grass.mesh.visible = amount > 0 && this.location.kind === 'main' && !this.isSoftwareGl;
    if (this.grass.mesh.visible) this.grass.update(this.elapsed, this.camera.position.x, this.camera.position.z);
  }

  private updateCamera(realDt: number): void {
    const close = this.closeViewActive();
    const space = close ? this.cameraSpace() : null;
    const scheme = this.getControlScheme();
    const wasClose = this.cameraRig.isCloseView();
    this.cameraRig.update(realDt, {
      screen: this.screen,
      viewportW: this.viewportW,
      viewportH: this.viewportH,
      rotateLeft: this.input.keysHeld.has('BracketLeft'),
      rotateRight: (scheme === 'classic' && this.input.keysHeld.has('KeyR')) || this.input.keysHeld.has('BracketRight'),
      placingFoundation: this.placingFoundation,
      placementPos: this.placementPos,
      heroPos: this.hero.pos,
      inCave: this.location.kind === 'cave',
      shakeTrauma: this.combat.shakeTrauma,
      closeView: close,
      isBlocked: space ? (x, y, z) => isCameraBlocked(space, x, y, z) : undefined,
    });
    // La mira aparece y se va en el mismo cuadro que cambia la cámara, sin esperar el refresco de la pantalla.
    if (this.cameraRig.isCloseView() !== wasClose) this.emitHud();
    this.hero.setFirstPerson(this.cameraRig.isFirstPerson(), this.cameraRig.lookPitch);
    this.updateCloseScene();
    this.buildings.fadeCoveringTroops(realDt, close ? this.camera.position : null, this.hero.pos);
    this.followSunShadow();
    this.world.updateTrees(realDt, this.elapsed, this.camera, this.hero.pos);
  }

  // La caja de sombras del sol (±56 m) acompaña al héroe, o a la vista general; se mueve en pasos de texel para no titilar.
  private followSunShadow(): void {
    const cam = this.dirLight.shadow.camera;
    const step = ((cam.right - cam.left) / this.dirLight.shadow.mapSize.x) * 8;
    const focus = this.cameraRig.isOverview() ? this.cameraRig.look : this.hero.pos;
    // De cerca se ve hacia adelante y no alrededor: la caja se corre en esa dirección.
    const ahead = this.cameraRig.closeAmount * 26;
    const tx = Math.round((focus.x - Math.sin(this.cameraRig.yaw) * ahead) / step) * step;
    const tz = Math.round((focus.z - Math.cos(this.cameraRig.yaw) * ahead) / step) * step;
    this.dirLight.position.set(tx + 34, 52, tz + 28);
    this.dirLight.target.position.set(tx, 0, tz);
    this.dirLight.target.updateMatrixWorld();
  }

  // --------------------------------------------------------------------------
  // MAIN SIMULATION & RENDER LOOP
  // --------------------------------------------------------------------------

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const realDt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += realDt;

    const save = this.saveManager.getData();
    this.syncMouseLook();

    if (this.screen === 'title') {
      this.world.update(realDt, this.elapsed, this.nightBlend, false);
      this.buildings.update(
        realDt,
        this.elapsed,
        'day',
        this.nightBlend,
        'main',
        this.hero.pos,
        false,
        [],
        this.combat,
        this.audio,
        save,
        this.getGroundYForLocation,
        this.clampPosForLocation,
        () => {},
      );
      this.combat.update(realDt, realDt, this.hero.pos);
      this.updateCamera(realDt);
    } else if (this.screen === 'playing') {
      const simDt = this.modalPaused || this.combat.hitstopTimer > 0 ? 0 : realDt * this.gameSpeed;
      this.runElapsed += simDt;

      // Solo oscurece si la batalla es de noche. Tras una batalla de día cae la noche un momento y amanece.
      const nightFalls = this.phase === 'night' ? this.battleAtNight : this.phase === 'dawn' && !this.battleAtNight && this.dawnTimer > 1.5;
      const targetNight = nightFalls ? 1.0 : 0.0;
      const atmoDt = Math.min(Math.max(rawDt, 0.001), 0.25);
      this.nightBlend = THREE.MathUtils.damp(this.nightBlend, targetNight, 3.6, atmoDt);
      this.applyAtmosphere(this.nightBlend);

      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - realDt);
        if (this.bannerTimer === 0) this.bannerMessage = null;
      }

      // Movement: WASD + Arrows in Modern mode; Arrows in Classic mode — always combined with Mobile Virtual Joystick!
      const scheme = this.getControlScheme();
      let arrowX = this.input.virtualMoveX;
      let arrowZ = this.input.virtualMoveZ;
      if (this.input.keysHeld.has('ArrowLeft') || (scheme === 'wasd' && this.input.keysHeld.has('KeyA'))) arrowX -= 1;
      if (this.input.keysHeld.has('ArrowRight') || (scheme === 'wasd' && this.input.keysHeld.has('KeyD'))) arrowX += 1;
      if (this.input.keysHeld.has('ArrowUp') || (scheme === 'wasd' && this.input.keysHeld.has('KeyW'))) arrowZ -= 1;
      if (this.input.keysHeld.has('ArrowDown') || (scheme === 'wasd' && this.input.keysHeld.has('KeyS'))) arrowZ += 1;

      if (this.placingFoundation && (Math.abs(arrowX) > 0.05 || Math.abs(arrowZ) > 0.05)) {
        const len = Math.max(1, Math.hypot(arrowX, arrowZ));
        const nx = arrowX / len;
        const nz = arrowZ / len;
        const sinY = Math.sin(this.cameraRig.yaw);
        const cosY = Math.cos(this.cameraRig.yaw);
        const wx = nx * cosY + nz * sinY;
        const wz = -nx * sinY + nz * cosY;
        const speed = 28 * realDt;
        const clamped = clampToPlayableIsland(
          this.placementPos.x + wx * speed,
          this.placementPos.z + wz * speed,
          this.biomeId,
          2.0,
        );
        this.updatePlacementPreview(clamped.x, clamped.z);
      }

      // Al trazar la muralla o colocar torreones, las teclas mueven la vista y el héroe se queda quieto.
      const movingView = this.cameraRig.isOverview();
      if (movingView && (arrowX !== 0 || arrowZ !== 0)) this.cameraRig.panOverview(arrowX, arrowZ, realDt);

      const heroStays = this.placingFoundation || movingView;
      const moveX = heroStays ? 0 : THREE.MathUtils.clamp(arrowX, -1, 1);
      const moveZ = heroStays ? 0 : THREE.MathUtils.clamp(arrowZ, -1, 1);
      const kbAttackHeld = scheme === 'wasd' ? this.input.keysHeld.has('KeyJ') : this.input.keysHeld.has('KeyA');
      const attackHeldEffective = this.input.attackHeld || this.input.virtualAttackHeld || kbAttackHeld;

      const locKey = this.getCurrentLocationKey();
      const lookDir = this.aimFromCloseView();

      if (simDt > 0 && !this.activeDawnEvent) {
        this.commanderSkillCooldown = Math.max(0, this.commanderSkillCooldown - simDt);
        if (this.commanderBuffTimer > 0) {
          this.commanderBuffTimer = Math.max(0, this.commanderBuffTimer - simDt);
          if (this.commanderBuffTimer === 0) {
            this.recomputePhase4Modifiers();
          }
        }
        this.weatherFX.update(simDt, this.hero.pos.x, this.hero.pos.z, this.location.kind === 'cave');
        this.world.update(simDt, this.elapsed, this.nightBlend, this.sailing !== null);

        if (this.sailing) {
          this.updateSailing(simDt);
        } else {
          this.hero.update(
            simDt,
            this.elapsed,
            this.phase === 'day',
            locKey,
            {
              moveX,
              moveZ,
              dashPressed: this.input.dashQueued,
              attackPressed: this.input.attackQueued,
              attackHeld: attackHeldEffective,
              specialPressed: this.input.specialQueued,
              cameraYaw: this.cameraRig.yaw,
              aimWorldPos: this.input.aimWorldPos,
              lookDir,
              firstPerson: this.cameraRig.isFirstPerson(),
            },
            save,
            this.enemies,
            this.world.resourceNodes,
            this.combat,
            this.audio,
            this.camera,
            this.viewportW,
            this.viewportH,
            this.getGroundYForLocation,
            this.clampPosForLocation,
            this.onEnemyKilled,
            (goldAmt, pos) => this.addGold(goldAmt, pos),
            () => {
              // If hero fell inside a cave or remote island, respawn safely at Main Island Castle
              if (this.location.kind !== 'main') {
                this.enemies.resetGuardiansAtHome(this.getCurrentLocationKey());
                this.location = { kind: 'main' };
                this.world.setActiveCaveRoom(null);
                this.buildings.root.visible = true;
                this.enemies.setActiveLocation('main');
                this.buildings.relocateExpeditionSquad(
                  new THREE.Vector3(0, groundHeightAt(0, 8.2, this.biomeId), 8.2),
                  'main',
                  this.getGroundYForLocation,
                );
                this.applyAtmosphere(this.nightBlend);
                this.showBanner('Has sido rescatado y llevado al Castillo', 2.8);
              }
            },
          );
        }

        this.buildings.ranksAllowed = this.location.kind !== 'cave';
        this.buildings.closeViewGap = this.cameraRig.isCloseView() ? Math.max(6, this.cameraRig.closeRange + 3.2) : null;

        // Sync Hero War Banner + Phase 4 damage multiplier
        this.hero.damageMultiplier =
          this.buildings.getWarBannerDamageMultiplier(this.hero.pos, locKey) * this.phase4Mods.heroDamageMult;

        this.buildings.update(
          simDt,
          this.elapsed,
          this.phase,
          this.nightBlend,
          locKey,
          this.hero.pos,
          this.sailing !== null,
          this.enemies.enemies,
          this.combat,
          this.audio,
          save,
          this.getGroundYForLocation,
          this.clampPosForLocation,
          (enemy, dmg, isCrit, slowFactor, slowDuration, source) => {
            this.enemies.applyDamage(
              enemy,
              dmg,
              isCrit,
              null,
              0,
              this.combat,
              this.audio,
              this.camera,
              this.viewportW,
              this.viewportH,
              this.onEnemyKilled,
              slowFactor,
              slowDuration,
              source ?? 'melee',
            );
          },
          {
            needsHeal: this.hero.isAlive() && this.hero.hp < this.hero.maxHp,
            heal: (amount, showPopup) => {
              this.hero.heal(amount, this.combat, this.camera, this.viewportW, this.viewportH, Boolean(showPopup));
            },
          },
        );

        if (!this.sailing) {
          this.enemies.update(
            simDt,
            this.elapsed,
            this.phase === 'night',
            locKey,
            this.camera,
            this.buildings,
            {
              pos: this.hero.pos,
              isAlive: () => this.hero.isAlive(),
              takeDamage: (dmg) =>
                this.hero.takeDamage(dmg, this.combat, this.audio, this.camera, this.viewportW, this.viewportH),
            },
            this.combat,
            this.audio,
            this.getGroundYForLocation,
            this.clampEnemyPosForLocation,
            (lostName) => {
              this.showBanner(`¡${lostName} destruido permanentemente! (Cimiento intacto)`, 3.2);
            },
            (boss, newPhase) => {
              this.showBanner(
                newPhase === 2
                  ? `¡${boss.name} entra en FASE 2/3 — Invoca refuerzos de facción y volea!`
                  : `¡${boss.name} entra en FASE 3/3 (FURIA FINAL) — Bombardeo desatado!`,
                4.0,
              );
            },
          );

          this.updateFortress(simDt);
          this.updateFinalBattle(simDt);
          this.updateSwampLakeAmbush(simDt, moveX, moveZ);
        }

        this.updateRunOutcome(realDt);
      }

      this.input.dashQueued = false;
      this.input.attackQueued = false;
      this.input.specialQueued = false;

      this.combat.update(simDt, realDt, this.hero.pos);
      this.updateCamera(realDt);

      this.hudThrottleTimer += realDt;
      if (this.hudThrottleTimer >= 0.1) {
        this.hudThrottleTimer = 0;
        this.emitHud();
      }
      this.minimapThrottleTimer += realDt;
      if (this.minimapThrottleTimer >= 0.14) {
        this.minimapThrottleTimer = 0;
        this.emitMinimap();
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  // Fortaleza enemiga: puertas que se abren al salir el ejército y arqueros que disparan a quien se acerque.
  private updateFortress(simDt: number): void {
    const onMain = this.location.kind === 'main';
    this.archers.root.visible = onMain;
    this.world.setFortressGatesOpen(this.phase === 'night' && this.enemies.isArmyLeaving());
    if (!onMain) return;
    this.archers.update(
      simDt,
      {
        hero: {
          pos: this.hero.pos,
          isAlive: () => this.hero.isAlive(),
          takeDamage: (dmg) =>
            this.hero.takeDamage(dmg, this.combat, this.audio, this.camera, this.viewportW, this.viewportH),
        },
        soldiers: this.buildings.getAllAliveSoldiers().filter((s) => s.locationKey === 'main'),
        damageSoldier: (s, dmg) => this.buildings.damageSoldier(s, dmg, this.combat, true),
      },
      this.combat,
      this.audio,
    );
    this.archerWarningTimer = Math.max(0, this.archerWarningTimer - simDt);
    if (this.archers.heroInRange && this.archerWarningTimer === 0 && !this.finalBattle) {
      this.showBanner('¡Arqueros en la muralla! Aléjate de la fortaleza', 2.8);
      this.archerWarningTimer = 14;
    }
  }

  // Lago del pantano: salpicaduras al caminar, emboscada una vez por ciclo de cofres y premio al despejarla.
  private updateSwampLakeAmbush(simDt: number, moveX: number, moveZ: number): void {
    if (this.location.kind === 'main' && this.hero.isAlive()) {
      const hx = this.hero.pos.x;
      const hz = this.hero.pos.z;
      const lake = getAmbushLake(this.biomeId);
      const distLake = Math.hypot(hx - lake.x, hz - lake.z);
      if (distLake <= lake.outerRadius && (Math.abs(moveX) > 0.05 || Math.abs(moveZ) > 0.05)) {
        if (Math.random() < simDt * 8) {
          this.combat.spawnBurst(
            new THREE.Vector3(hx, lake.waterY + 0.06, hz),
            0x5eead4,
            3,
            3.2,
            0.45,
            0.32,
            3,
          );
        }
      }
      if (
        isInsideSwampLakeAmbush(hx, hz, this.location.kind, this.biomeId) &&
        this.lakeAmbushTriggeredCycle < this.chestRespawnCycle
      ) {
        this.lakeAmbushTriggeredCycle = this.chestRespawnCycle;
        this.lakeAmbushActive = true;
        const cycleScale = getChestCycleScaling(this.chestRespawnCycle).guardianScaleMult;
        this.enemies.spawnLakeAmbush(
          lake.x,
          lake.z,
          lake.waterY,
          hx,
          hz,
          this.night,
          cycleScale,
          this.combat,
          this.audio,
        );
        this.combat.addShake(0.48);
        this.showBanner('¡EMBOSCADA EN EL LAGO! ¡Monstruos emergen del agua!', 3.8);
      }
      if (this.lakeAmbushActive && !this.enemies.hasAliveLakeAmbushers()) {
        this.lakeAmbushActive = false;
        const rewardPos = this.hero.pos.clone();
        this.addGold(45, rewardPos);
        this.addCrowns(8, rewardPos);
        this.grantLordXp(35, rewardPos);
        this.combat.spawnBurst(rewardPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfacc15, 22, 7.5, 1.0, 0.65, 5);
        this.audio.playChestOpen();
        this.showBanner('¡Lago Sombrío despejado! +45 Oro y +8 Coronas', 3.4);
      }
    }
  }

  // Sin tropas la misión del día puede quedar imposible: se recuerda que el día se puede repetir.
  private warnArmyLost(): void {
    const hasArmy = this.buildings.getAllAliveSoldiers().length > 0;
    if (this.hadArmy && !hasArmy && this.phase === 'day' && pendingMission(this.campaignDay())) {
      this.showBanner('Te quedaste sin tropas. Si las necesitas para la misión, repite el día desde la pausa', 5);
    }
    this.hadArmy = hasArmy;
  }

  // Derrota si cae el castillo, amanecer al limpiar la noche y paso al día siguiente o victoria.
  private updateRunOutcome(realDt: number): void {
    this.warnArmyLost();
    if (this.finalBattle?.castleDown) return;

    // Check Defeat (Castle destroyed)
    if (this.buildings.castleHp <= 0) {
      if (this.defeatBeatTimer === 0) {
        this.defeatBeatTimer = 0.55;
        this.combat.addShake(0.75);
        this.combat.spawnBurst(new THREE.Vector3(0, 4.5, 0), 0xff5a1f, 38, 11, 1.4, 0.75);
      } else {
        this.defeatBeatTimer -= realDt;
        if (this.defeatBeatTimer <= 0) {
          this.finishRun(false);
        }
      }
    }

    // Check Battle Clear -> Dawn Transition
    // La batalla final solo se gana al destruir el castillo enemigo.
    if (this.phase === 'night' && !this.finalBattle && this.enemies.getRemainingNightEnemies() === 0 && this.buildings.castleHp > 0) {
      this.triggerDawnSequence();
    }

    // Dawn sequence -> Next Day OR Victory!
    if (this.phase === 'dawn') {
      this.dawnTimer -= realDt;
      if (this.dawnTimer <= 0) {
        this.prepareDayWave(this.night + 1);
      }
    }
  }

  // --------------------------------------------------------------------------
  // HUD & MINIMAP SNAPSHOT EMISSION
  // --------------------------------------------------------------------------

  private buildSelectedFoundationInfo(): SelectedFoundationInfo | null {
    return buildSelectedFoundationInfo(
      this.selectedFoundationId,
      this.location.kind,
      this.buildings,
      this.camera,
      this.viewportW,
      this.viewportH,
    );
  }

  private computeCurrentDangerZone(): DangerZoneInfo {
    let unlockNight = 1;
    if (this.location.kind === 'cave') {
      unlockNight = this.world.getCaveById(this.location.caveId)?.layout.unlockNight ?? 1;
    } else if (this.location.kind === 'island') {
      unlockNight = this.world.getBoatIslandById(this.location.islandId)?.layout.unlockNight ?? 2;
    }
    return getDangerZoneAt(this.hero.pos.x, this.hero.pos.z, this.location.kind, unlockNight, this.biomeId);
  }

  private emitHud(): void {
    const missions = this.buildMissionSnapshot();
    const today = missionOfDay(this.campaignDay());
    const save = this.saveManager.getData();
    const biome = BIOMES[this.biomeId];
    const faction = FACTIONS[biome.factionId];
    const locKey = this.getCurrentLocationKey();
    const boss = this.enemies.getActiveBoss(locKey, this.hero.pos);
    const weaponCfg = WEAPONS[this.hero.equippedWeapon];
    const dangerZone = this.computeCurrentDangerZone();
    const terrainRegion = getTerrainRegionAt(this.hero.pos.x, this.hero.pos.z, this.location.kind, this.biomeId);
    const soloDangerWarning = shouldShowSoloDangerWarning(dangerZone.tier, this.buildings.squadCount);

    // Sync adaptive procedural soundtrack mood seamlessly
    if (this.screen === 'title') {
      this.audio.setMusicMood('title');
    } else if (boss) {
      this.audio.setMusicMood('boss');
    } else if (this.phase === 'night') {
      this.audio.setMusicMood('night');
    } else if (this.location.kind === 'cave') {
      this.audio.setMusicMood('cave');
    } else {
      this.audio.setMusicMood('day');
    }

    this.callbacks.onHudUpdate({
      screen: this.screen,
      biomeId: this.biomeId,
      biomeName: biome.name,
      factionId: biome.factionId,
      factionName: faction.name,
      factionTagline: faction.tagline,
      factionAccent: faction.accentColor,
      difficulty: this.difficulty,
      isInfinite: this.isInfinite,
      phase: this.phase,
      night: this.night,
      totalNights: biome.nights,
      heroHp: Math.round(this.hero.hp),
      heroMaxHp: this.hero.maxHp,
      heroRespawnTimer: Number(this.hero.respawnTimer.toFixed(1)),
      castleHp: Math.round(this.buildings.castleHp),
      castleMaxHp: this.buildings.castleMaxHp,
      castleLevel: this.buildings.castleLevel,
      gold: Math.round(this.gold),
      crowns: save.crowns,
      pendingCrowns: this.pendingCrowns,
      // Solo el título la muestra; leer el guardado en cada actualización de la partida sería un desperdicio.
      savedRunSummary: this.screen === 'title' ? summarizeSavedActiveRun(this.saveManager.loadActiveRun()) : null,
      saveFailed: this.saveManager.hasFailed(),
      enemiesRemaining: this.phase === 'night' ? this.enemies.getRemainingNightEnemies() : 0,
      incomingSummary: this.currentWave ? summarizeWave(this.currentWave) : [],
      battleAtNight: this.battleAtNight,
      assault: this.buildAssaultInfo(),
      finalBattle: this.buildFinalBattleInfo(),
      adaptationNotice: this.currentWave?.adaptation?.counterLabel ?? null,
      view: {
        close: save.settings.closeView,
        active: this.cameraRig.isCloseView(),
        firstPerson: this.cameraRig.isFirstPerson(),
        mouseReleased: this.input.isMouseReleased(),
      },
      equippedWeapon: this.hero.equippedWeapon,
      specialCooldown: Number(this.hero.specialCooldown.toFixed(1)),
      specialMaxCooldown: weaponCfg.specialCooldown,
      dashCooldown: Number(this.hero.dashCooldown.toFixed(1)),
      dashMaxCooldown: getHeroDashCooldown(save),
      gameSpeed: this.gameSpeed,
      autoAttack: save.settings.autoAttack,
      muted: this.audio.isMuted(),
      bossActive: boss !== null,
      bossName: boss?.name ?? biome.bossName,
      bossHp: boss ? Math.round(boss.hp) : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      bossPhase: boss?.bossPhase ?? 1,
      nearbyInteractHint: this.getNearbyInteractHint(),
      selectedFoundation: this.buildSelectedFoundationInfo(),
      bannerMessage: this.bannerMessage,
      runStats: this.runStats,

      // New gameplay state
      placingFoundation: this.placingFoundation,
      foundationCost: getFoundationCost(this.difficulty, this.buildings.foundations.length),
      placementValid: this.placementValid,
      placementReason: this.placementReason,
      locationKind: this.location.kind,
      locationLabel: this.getLocationLabel(),
      isSailing: this.sailing !== null,
      boatMenuOpen: this.boatMenuOpen,
      boatOptions: this.buildBoatOptions(),
      travelMode: this.world.layout.glide ? 'glide' : 'boat',
      totalSoldiersAvailable: this.buildings.getAllAliveSoldiers().length,
      suppliesUsed: this.buildings.getSuppliesUsed(),
      suppliesMax: this.buildings.getSuppliesCapacity(),
      warBannerBuffPct: Math.round((this.buildings.getWarBannerDamageMultiplier(this.hero.pos, locKey) - 1) * 100),
      squadCount: this.buildings.squadCount,
      armySquad: this.buildings.getArmySquadSummary(),
      squadOrder: this.buildings.squadOrder,
      squadFormation: this.buildings.squadFormation,
      hasHoldAnchor: this.buildings.getHoldFlagPosition(locKey) !== null,
      dangerZone,
      soloDangerWarning,
      missions,
      missionOfDay: missions.find((m) => m.id === today?.id) ?? null,
      battleMenuOpen: this.battleMenuOpen,
      canRepeatDay: this.canRepeatDay(),
      chestRespawnInDays: getDaysUntilNextChestRespawn(this.night),
      commanderId: this.commanderId,
      commanderName: COMMANDERS[this.commanderId].name,
      commanderSkillName: COMMANDERS[this.commanderId].skillName,
      commanderSkillCooldown: Number(this.commanderSkillCooldown.toFixed(1)),
      commanderSkillMaxCooldown: Math.max(
        6,
        Math.round(COMMANDERS[this.commanderId].skillCooldown * (this.phase4Mods?.cooldownMult ?? 1)),
      ),
      commanderBuffTimer: Number(this.commanderBuffTimer.toFixed(1)),
      relics: [...this.relics],
      lordLevel: this.lordLevel,
      lordXp: this.lordXp,
      lordXpToNext: getXpRequiredForLordLevel(this.lordLevel),
      pendingLordChoices: [...this.pendingLordChoices],
      pendingLordUpgrades: (this.pendingLordChoices.length > 0 ? 1 : 0) + this.queuedLordLevelUps,
      lordUpgrades: { ...this.lordUpgrades },
      weatherId: this.weatherId,
      weatherName: WEATHERS[this.weatherId].name,
      weatherSummary: WEATHERS[this.weatherId].effectSummary,
      activeDawnEvent: this.activeDawnEvent,
      buildingCostMult: this.phase4Mods?.buildingCostMult ?? 1,
      musicMuted: this.audio.isMusicMuted(),
      terrainRegion,
      controlScheme: this.getControlScheme(),
      wallDraft: this.buildWallDraftInfo(),
      wall: this.buildWallInfo(),
    });
  }

  private emitMinimap(): void {
    this.callbacks.onMinimapUpdate(this.buildMinimap(false));
  }

  private buildMinimap(full: boolean): MinimapSnapshot {
    const mission = pendingMission(this.campaignDay());
    return buildMinimapSnapshot({
      biomeId: this.biomeId,
      location: this.location,
      locationKey: this.getCurrentLocationKey(),
      locationLabel: this.getLocationLabel(),
      heroPos: this.hero.pos,
      heroYaw: this.hero.yaw,
      world: this.world,
      enemies: this.enemies,
      buildings: this.buildings,
      missionTarget: mission && this.phase === 'day' ? missionPoint(mission, this.world) : null,
      full,
    });
  }

  // --------------------------------------------------------------------------
  // EVENT LISTENERS (Exact Rebound Controls!)
  // --------------------------------------------------------------------------

  private createInputHost(): InputHost {
    return {
      getScreen: () => this.screen,
      isModalPaused: () => this.modalPaused,
      getControlScheme: () => this.getControlScheme(),
      isPlacingFoundation: () => this.placingFoundation,
      isWallMode: () => this.wallDraft !== null,
      wallPointer: (phase, x, z) => this.handleWallPointer(phase, x, z),
      isSailing: () => this.sailing !== null,
      isCloseView: () => this.cameraRig.isCloseView(),
      getLocationKind: () => this.location.kind,
      getClickProxies: () => [...this.buildings.clickProxies, ...this.buildings.wall.clickTargets()],
      unlockAudio: () => this.audio.unlock(),
      startFromTitle: () => {
        if (!this.continueSavedRun()) this.startGame(this.biomeId, false);
      },
      handleEscape: () => this.handleEscape(),
      toggleMute: () => this.toggleMute(),
      selectWeapon: (weaponId) => this.selectWeapon(weaponId),
      runKeyAction: (action) => this.runKeyAction(action),
      updatePlacementPreview: (x, z) => this.updatePlacementPreview(x, z),
      commitPlacement: () => {
        this.tryCommitFoundationPlacement();
      },
      cancelPlacement: () => this.cancelPlacement(),
      toggleFoundationSelection: (fid) => this.selectFoundation(this.selectedFoundationId === fid ? null : fid),
      wallClicked: (object, instanceId) => this.handleWallClick(object, instanceId),
      clearSelection: () => {
        if (this.selectedFoundationId) this.selectFoundation(null);
      },
      clearSelectionAndBoatMenu: () => {
        if (this.selectedFoundationId) {
          this.selectFoundation(null);
        }
        if (this.boatMenuOpen) {
          this.boatMenuOpen = false;
          this.emitHud();
        }
      },
    };
  }

  private cancelPlacement(): void {
    this.placingFoundation = false;
    this.placementGhost.group.visible = false;
    this.emitHud();
  }

  // Escape o P: cierra lo que esté abierto (cimiento, barco, selección) y si no hay nada, pausa.
  private handleEscape(): void {
    if (this.wallDraft) {
      this.cancelWallMode();
    } else if (this.turretPlacing) {
      this.setTurretPlacing(false);
      this.emitHud();
    } else if (this.wallMenuOpen) {
      this.closeWallMenu();
    } else if (this.placingFoundation) {
      this.cancelPlacement();
    } else if (this.assaultMenuOpen) {
      this.setAssaultMenuOpen(false);
    } else if (this.battleMenuOpen) {
      this.setBattleMenuOpen(false);
    } else if (this.boatMenuOpen) {
      this.boatMenuOpen = false;
      this.emitHud();
    } else if (this.selectedFoundationId) {
      this.selectFoundation(null);
    } else if (this.screen === 'playing' || this.screen === 'paused') {
      this.togglePause();
    }
  }

  private runKeyAction(action: GameplayKeyAction): void {
    switch (action.kind) {
      case 'commanderSkill':
        this.triggerCommanderSkill();
        break;
      case 'interactOrConfirm':
        if (this.placingFoundation) {
          this.tryCommitFoundationPlacement();
        } else {
          this.handleInteract();
        }
        break;
      case 'interact':
        this.handleInteract();
        break;
      case 'confirmPlacement':
        if (this.placingFoundation) {
          this.tryCommitFoundationPlacement();
        }
        break;
      case 'togglePlacement':
        this.togglePlacementMode();
        break;
      case 'startNight':
        this.setBattleMenuOpen(true);
        break;
      case 'toggleView':
        this.toggleView();
        break;
      case 'squadOrder':
        this.setSquadOrder(action.order);
        break;
      case 'dismissSquad':
        this.sendSquadToBase();
        break;
      case 'wallButton':
        if (this.phase === 'day' && this.location.kind === 'main') this.pressWallButton();
        break;
      case 'toggleSpeed':
        this.toggleSpeed();
        break;
      case 'openAssault':
        this.setAssaultMenuOpen(true);
        break;
    }
  }

  private onResize = (): void => {
    const rect = this.container.getBoundingClientRect();
    const vv = window.visualViewport;
    this.viewportW = Math.max(300, Math.round(rect.width || vv?.width || window.innerWidth));
    this.viewportH = Math.max(240, Math.round(rect.height || vv?.height || window.innerHeight));
    if (!this.cameraRig.isCloseView()) this.camera.fov = getResponsiveFov(this.viewportW, this.viewportH);
    this.camera.aspect = this.viewportW / this.viewportH;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.viewportW, this.viewportH);
  };

  private onBlur = (): void => {
    this.input.releaseAll();
  };

  private onGlobalAudioUnlock = (): void => {
    this.audio.unlock();
  };

  private onPageShow = (): void => {
    this.audio.resumeIfUnlocked();
  };

  private onWindowFocus = (): void => {
    this.audio.resumeIfUnlocked();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.persistActiveRun();
      this.input.keysHeld.clear();
      this.input.virtualMoveX = 0;
      this.input.virtualMoveZ = 0;
      this.input.virtualAttackHeld = false;
      this.input.attackHeld = false;
      this.input.rightDragging = false;
      this.input.touchOrbitPointerId = null;
      this.input.pinchStartDist = null;
    } else {
      this.audio.resumeIfUnlocked();
    }
  };

  private onBeforeUnload = (): void => {
    this.persistActiveRun();
  };

  private bindEvents(): void {
    this.input.bind();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('focus', this.onWindowFocus);
    window.addEventListener('pageshow', this.onPageShow);
    window.addEventListener('beforeunload', this.onBeforeUnload);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    // Capture-phase gesture hooks using events iOS standalone Home Screen WebApps
    // trust for AVAudioSession + Web Audio activation (avoiding premature touchstart).
    window.addEventListener('touchend', this.onGlobalAudioUnlock, { capture: true, passive: true });
    window.addEventListener('pointerup', this.onGlobalAudioUnlock, { capture: true, passive: true });
    window.addEventListener('click', this.onGlobalAudioUnlock, { capture: true, passive: true });
    window.addEventListener('keydown', this.onGlobalAudioUnlock, { capture: true, passive: true });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    this.input.unbind();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('focus', this.onWindowFocus);
    window.removeEventListener('pageshow', this.onPageShow);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('touchend', this.onGlobalAudioUnlock, true);
    window.removeEventListener('pointerup', this.onGlobalAudioUnlock, true);
    window.removeEventListener('click', this.onGlobalAudioUnlock, true);
    window.removeEventListener('keydown', this.onGlobalAudioUnlock, true);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.world?.dispose();
    this.grass?.dispose();
    this.closeSky.dispose();
    this.buildings?.dispose();
    this.enemies?.dispose();
    this.combat?.dispose();
    this.weatherFX?.dispose();
    this.audio?.dispose();
    this.envTex?.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
