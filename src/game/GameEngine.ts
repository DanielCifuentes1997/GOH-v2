// ============================================================================
// BASTIÓN DEL ALBA — GameEngine (Main Three.js Scene, Loop & Orchestrator)
// Exact Control Rebinds, Free Foundation Placement Ghost, Enterable 3D Caves,
// Animated 3D Boat Sailing to Remote Islands, Difficulty Modes & Missions
// ============================================================================

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioManager } from './AudioManager';
import { BuildingSystem, type FoundationSlot } from './BuildingSystem';
import { CombatAndFX } from './CombatAndFX';
import { BIOMES, DANGER_RING_RADII, DIFFICULTIES, FACTIONS, MISSIONS, WEAPONS } from './config';
import { EnemyManager, type ActiveEnemy } from './EnemyManager';
import { HeroController } from './HeroController';
import {
  COMMANDERS,
  LORD_UPGRADES,
  MAX_RELIC_SLOTS,
  RELICS,
  WEATHERS,
} from './phase4Data';
import { createPlacementPreviewPad } from './ProceduralModels';
import {
  clampToCircleArea,
  clampToPlayableIsland,
  computeCrownBankingOnDawn,
  computeDawnCrownReward,
  computePhase4Modifiers,
  countRemainingChestGuardians,
  generateWaveDefinition,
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
  remoteIslandGroundHeight,
  resolveObstacleCollisions,
  rollDawnWeather,
  rollLordUpgradeChoices,
  rollRelicDrop,
  shouldShowSoloDangerWarning,
  summarizeSavedActiveRun,
  summarizeWave,
  SWAMP_AMBUSH_LAKE,
  validateFoundationPlacement,
  type Phase4EventAccumulatedBonuses,
} from './rules';
import { SaveManager } from './SaveManager';
import type {
  AllyUnitType,
  BiomeId,
  BoatTravelOption,
  BuildingType,
  CommanderId,
  ControlScheme,
  DangerZoneInfo,
  DangerZoneTier,
  DawnEventConfig,
  DayCheckpoint,
  DayNightPhase,
  DifficultyId,
  FloatingNumberItem,
  GameScreenState,
  HudSnapshot,
  LordUpgradeId,
  MinimapEntity,
  MinimapSnapshot,
  MissionProgressItem,
  Phase4RuntimeModifiers,
  RelicId,
  RunStats,
  SaveData,
  SavedActiveRun,
  SelectedFoundationInfo,
  SquadOrder,
  UpgradeId,
  Vec2,
  WaveDefinition,
  WeaponId,
  WeatherId,
  WorldZoneLocation,
} from './types';
import { WeatherFX, getWeatherAtmosphere } from './WeatherFX';
import { WorldGenerator } from './WorldGenerator';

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
  disembarkPos: THREE.Vector3;
  progress: number;
  duration: number;
  wakeTimer: number;
}

const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _skyColorA = new THREE.Color();
const _skyColorB = new THREE.Color();
const _fogColorA = new THREE.Color();
const _fogColorB = new THREE.Color();
const _sunColorA = new THREE.Color();
const _sunColorB = new THREE.Color();
const _hemiSkyA = new THREE.Color();
const _hemiSkyB = new THREE.Color();
const _hemiGndA = new THREE.Color();
const _hemiGndB = new THREE.Color();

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
  private dawnTimer = 0;

  // World Location, Sailing, Missions, Checkpoints & Chest Respawn Cycle
  private location: WorldZoneLocation = { kind: 'main' };
  private sailing: SailingState | null = null;
  private boatMenuOpen = false;
  private completedMissionIds = new Set<string>();
  private dayCheckpoint: DayCheckpoint | null = null;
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
  private lastDangerTier: DangerZoneTier = 0;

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
  private weatherId: WeatherId = 'clear';
  private activeDawnEvent: DawnEventConfig | null = null;
  private seenDawnEventIds: string[] = [];
  private eventBonuses: Phase4EventAccumulatedBonuses = {
    supplies: 0,
    heroMaxHp: 0,
    allyDamage: 0,
    allyHp: 0,
    towerDamage: 0,
  };
  private nextWaveHpReduction = 0;
  private phase4Mods!: Phase4RuntimeModifiers;

  // Camera Rig
  private camYaw = 0.55;
  private camDistance = 30;
  private camPitch = 0.72;
  private pinchStartDist: number | null = null;
  private pinchStartCamDist = 30;
  private camLook = new THREE.Vector3(0, 1.6, 0);
  private titleOrbitAngle = 0.4;

  // Input State (Desktop + Mobile Virtual Joystick & Touch Camera)
  private keysHeld = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualAttackHeld = false;
  private dashQueued = false;
  private attackQueued = false;
  private attackHeld = false;
  private specialQueued = false;
  private rightDragging = false;
  private rightDownX = 0;
  private rightDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchOrbitPointerId: number | null = null;
  private touchOrbitLastX = 0;
  private touchOrbitStartX = 0;
  private touchOrbitStartY = 0;
  private raycaster = new THREE.Raycaster();
  private mouseNdc = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.6);
  private aimWorldPos = new THREE.Vector3();

  // Loop & Timers
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudThrottleTimer = 0;
  private minimapThrottleTimer = 0;
  private viewportW = 1280;
  private viewportH = 720;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    const initialSave = this.saveManager.getData();
    this.difficulty = initialSave.settings.difficulty;
    this.audio = new AudioManager(initialSave.settings.muted);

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
      this.getResponsiveFov(this.viewportW, this.viewportH),
      this.viewportW / this.viewportH,
      0.5,
      940,
    );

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
    if (this.location.kind === 'cave') return this.location.caveId;
    if (this.location.kind === 'island') return this.location.islandId;
    return 'main';
  }

  private getLocationLabel(): string {
    if (this.location.kind === 'cave') {
      return this.world.getCaveById(this.location.caveId)?.layout.name ?? 'Cueva Subterránea';
    }
    if (this.location.kind === 'island') {
      return this.world.getBoatIslandById(this.location.islandId)?.layout.name ?? 'Isla Remota';
    }
    return BIOMES[this.biomeId].name;
  }

  private getGroundYForLocation = (x: number, z: number): number => {
    if (this.location.kind === 'cave') return 0;
    if (this.location.kind === 'island') {
      const isl = this.world.getBoatIslandById(this.location.islandId);
      if (isl) {
        return remoteIslandGroundHeight(x - isl.layout.center.x, z - isl.layout.center.z, isl.layout.radius);
      }
    }
    return groundHeightAt(x, z, this.biomeId);
  };

  private clampPosForLocation = (x: number, z: number, pad: number): Vec2 => {
    const skipSolidProps = pad < 0;
    const effectivePad = Math.abs(pad);
    let cx = x;
    let cz = z;

    if (!skipSolidProps) {
      const locKey = this.getCurrentLocationKey();
      const solids = this.world.solidObstaclesByLocation[locKey];
      if (solids && solids.length > 0) {
        const resolved = resolveObstacleCollisions(cx, cz, effectivePad, solids);
        cx = resolved.x;
        cz = resolved.z;
      }
    }

    if (this.location.kind === 'cave') {
      const cave = this.world.getCaveById(this.location.caveId);
      const r = cave ? cave.layout.roomRadius - 1.5 - effectivePad : 21;
      return clampToCircleArea(cx, cz, 0, 0, r);
    }
    if (this.location.kind === 'island') {
      const isl = this.world.getBoatIslandById(this.location.islandId);
      if (isl) {
        return clampToCircleArea(cx, cz, isl.layout.center.x, isl.layout.center.z, isl.layout.radius - 3.5 - effectivePad);
      }
    }
    return clampToPlayableIsland(cx, cz, this.biomeId, effectivePad);
  };

  // --------------------------------------------------------------------------
  // BIOME LOADING & MATCH START / RESET
  // --------------------------------------------------------------------------

  private loadBiomeWorld(biomeId: BiomeId, isInfinite: boolean, isTitlePreview: boolean): void {
    this.biomeId = biomeId;
    this.isInfinite = isInfinite;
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
    if (this.hero) {
      this.scene.remove(this.hero.rig.root);
    }
    this.combat.clearAll();

    this.world = new WorldGenerator(biomeId);
    this.scene.add(this.world.root);

    this.buildings = new BuildingSystem(biomeId);
    this.scene.add(this.buildings.root);
    this.scene.add(this.buildings.soldiersRoot);

    this.enemies = new EnemyManager(biomeId, this.world.portals, this.difficulty);
    this.enemies.spawnWildGuardians(this.world.layout.outerZones);
    this.enemies.spawnCaveGuardians(this.world.layout.caves);
    this.enemies.spawnBoatIslandGuardians(this.world.layout.boatIslands);
    this.enemies.setActiveLocation('main');
    this.scene.add(this.enemies.root);

    this.hero = new HeroController(biomeId, save);
    this.scene.add(this.hero.rig.root);

    this.location = { kind: 'main' };
    this.sailing = null;
    this.boatMenuOpen = false;
    this.placingFoundation = false;
    this.placementGhost.group.visible = false;
    this.completedMissionIds.clear();
    this.dayCheckpoint = null;
    this.chestRespawnCycle = 0;
    this.lakeAmbushTriggeredCycle = -1;
    this.lakeAmbushActive = false;
    this.pendingCrowns = 0;
    this.modalPaused = false;
    this.lastDangerTier = 0;

    // Reset Phase 4 run state
    this.commanderId = save.settings.commanderId ?? 'aldric';
    this.commanderSkillCooldown = 0;
    this.commanderBuffTimer = 0;
    this.relics = [];
    this.lordLevel = 1;
    this.lordXp = 0;
    this.lordUpgrades = {};
    this.pendingLordChoices = [];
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
      this.world.setActiveWarningPortals(new Set(), false);
    } else {
      this.prepareDayWave(1);
    }

    this.camLook.copy(this.hero.pos);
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
      openedChestIds: this.world.chests.filter((c) => c.opened).map((c) => c.id),
      completedMissionIds: Array.from(this.completedMissionIds),
      chestRespawnCycle: this.chestRespawnCycle,
      commanderId: this.commanderId,
      relics: [...this.relics],
      lordLevel: this.lordLevel,
      lordXp: this.lordXp,
      lordUpgrades: { ...this.lordUpgrades },
      pendingLordChoices: [...this.pendingLordChoices],
      weatherId: this.weatherId,
      eventSuppliesBonus: this.eventBonuses.supplies,
      eventHeroMaxHpBonus: this.eventBonuses.heroMaxHp,
      eventAllyDamageBonus: this.eventBonuses.allyDamage,
      eventAllyHpBonus: this.eventBonuses.allyHp,
      eventTowerDamageBonus: this.eventBonuses.towerDamage,
      nextWaveHpReduction: this.nextWaveHpReduction,
      pendingCrowns: this.pendingCrowns,
      lakeAmbushTriggeredCycle: this.lakeAmbushTriggeredCycle,
      equippedWeapon: this.hero.equippedWeapon,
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
    // During a live Night wave, persist the clean Day N checkpoint so resuming never spawns mid-wave broken state
    if (this.phase === 'night' && this.dayCheckpoint) {
      this.saveManager.saveActiveRun({
        ...this.dayCheckpoint,
        biomeId: this.biomeId,
        difficulty: this.difficulty,
        isInfinite: this.isInfinite,
        savedAt: Date.now(),
        runElapsed: Math.round(this.runElapsed),
        runEnemiesDefeated: this.runEnemiesDefeated,
        runChestsOpened: this.runChestsOpened,
        runGoldEarned: this.runGoldEarned,
        runCrownsEarned: this.runCrownsEarned,
      });
      return;
    }
    this.saveManager.saveActiveRun(this.buildCurrentActiveRunSnapshot());
  }

  private captureDayCheckpoint(): void {
    const snap = this.buildCurrentActiveRunSnapshot();
    this.dayCheckpoint = snap;
    if (this.screen === 'playing' || this.screen === 'paused') {
      this.saveManager.saveActiveRun(snap);
    }
  }

  private getMainBuildingCounts(): Partial<Record<BuildingType, number>> {
    const counts: Partial<Record<BuildingType, number>> = {};
    for (const f of this.buildings.foundations) {
      if (f.buildingType && f.level > 0) {
        counts[f.buildingType] = (counts[f.buildingType] ?? 0) + 1;
      }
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
    const activePortals = new Set(this.currentWave.groups.map((g) => g.portalIndex));
    this.world.setActiveWarningPortals(activePortals, true);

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
      this.weatherId = rollDawnWeather(nightNum, this.currentWave.isBossNight, this.biomeId);
      this.weatherFX.setWeather(this.weatherId);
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
    let extraHint = `${faction.name} acecha · Cimientos [${kl.foundation}] · Interactuar [${kl.interact}] · Ejército [${kl.army}]`;
    if (chestCycleRefilled) {
      extraHint = `¡NUEVOS COFRES NV.${this.chestRespawnCycle + 1} con más botín y guardianes más duros en todo el mundo!`;
    } else if (this.currentWave.adaptation) {
      extraHint = `¡${faction.name} se adapta: ${this.currentWave.adaptation.counterLabel}!`;
    } else if (nightNum === 2) {
      extraHint = '¡Puerto listo! Zarpa a la gran Isla del Contrabandista (con 2 cavernas)';
    } else if (nightNum === 3) {
      extraHint = '¡Fosa Profunda (Cueva Este) desbloqueada! Lleva caballería y osos';
    } else if (nightNum === 4) {
      extraHint = '¡Isla de la Reliquia desbloqueada en el Muelle!';
    }

    this.showBanner(
      this.currentWave.isBossNight
        ? `DÍA ${nightNum} — ¡JEFE DE 3 FASES ESTA NOCHE: ${BIOMES[this.biomeId].bossName.toUpperCase()}!`
        : `DÍA ${nightNum} — ${extraHint}`,
      4.6,
    );
  }

  /**
   * Restores the exact start of the current Day N after Castle Defeat!
   */
  public retryCurrentDay(): void {
    const cp = this.dayCheckpoint;
    if (!cp) {
      this.startGame(this.biomeId, this.isInfinite);
      return;
    }

    this.keysHeld.clear();
    this.attackHeld = false;
    this.rightDragging = false;
    this.modalPaused = false;
    this.sailing = null;
    this.boatMenuOpen = false;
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

    // Clear night horde enemies and restore world state to exact Day N checkpoint
    this.enemies.clearNightEnemies();
    this.combat.clearAll();
    this.gold = cp.gold;
    this.chestRespawnCycle = cp.chestRespawnCycle;
    this.completedMissionIds = new Set(cp.completedMissionIds);
    this.world.syncChestsToCheckpoint(new Set(cp.openedChestIds), cp.chestRespawnCycle);
    this.buildings.restoreFromCheckpoint(
      cp.castleLevel,
      cp.castleHp,
      cp.foundations,
      cp.squadByType,
      this.combat,
      this.audio,
      cp.squadOrder ?? 'follow',
    );
    this.lastDangerTier = 0;
    this.enemies.setActiveLocation('main');

    // Restore Phase 4 state cleanly from Day Checkpoint
    this.commanderId = cp.commanderId ?? this.commanderId;
    this.relics = cp.relics ? [...cp.relics] : [];
    this.lordLevel = cp.lordLevel ?? 1;
    this.lordXp = cp.lordXp ?? 0;
    this.lordUpgrades = cp.lordUpgrades ? { ...cp.lordUpgrades } : {};
    this.pendingLordChoices = cp.pendingLordChoices ? [...cp.pendingLordChoices] : [];
    this.weatherId = cp.weatherId ?? 'clear';
    this.weatherFX.setWeather(this.weatherId);
    this.activeDawnEvent = null;
    this.commanderSkillCooldown = 0;
    this.commanderBuffTimer = 0;
    this.eventBonuses = {
      supplies: cp.eventSuppliesBonus ?? 0,
      heroMaxHp: cp.eventHeroMaxHpBonus ?? 0,
      allyDamage: cp.eventAllyDamageBonus ?? 0,
      allyHp: cp.eventAllyHpBonus ?? 0,
      towerDamage: cp.eventTowerDamageBonus ?? 0,
    };
    this.nextWaveHpReduction = cp.nextWaveHpReduction ?? 0;
    this.recomputePhase4Modifiers();

    this.pendingCrowns = cp.pendingCrowns ?? 0;
    this.lakeAmbushTriggeredCycle = cp.lakeAmbushTriggeredCycle ?? -1;
    this.lakeAmbushActive = false;
    if (cp.equippedWeapon) {
      this.hero.equipWeapon(cp.equippedWeapon, this.saveManager.getData());
    }

    // Reset Hero safely at Castle full HP
    const startY = groundHeightAt(0, 8.2, this.biomeId);
    this.hero.respawnTimer = 0;
    this.hero.rig.bodyPivot.visible = true;
    this.hero.syncWithSave(this.saveManager.getData());
    this.hero.hp = this.hero.maxHp;
    this.hero.teleportTo(0, startY, 8.2, 0);
    this.buildings.relocateExpeditionSquad(this.hero.pos, 'main', this.getGroundYForLocation);
    this.camLook.copy(this.hero.pos);

    this.nightBlend = 0;
    this.dawnTimer = 0;
    this.applyAtmosphere(0);
    this.prepareDayWave(cp.night, true);
    this.syncBodyState('playing');
    this.persistActiveRun();
    this.showBanner(`Reintentando DÍA ${cp.night} — Estado restaurado al inicio del día`, 3.6);
    this.emitHud();
    this.emitMinimap();
  }

  public startGame(biomeId: BiomeId = this.biomeId, isInfinite = false): void {
    this.keysHeld.clear();
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualAttackHeld = false;
    this.attackHeld = false;
    this.rightDragging = false;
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

    this.keysHeld.clear();
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualAttackHeld = false;
    this.attackHeld = false;
    this.rightDragging = false;
    this.modalPaused = false;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    this.difficulty = savedRun.difficulty;
    this.saveManager.setDifficulty(savedRun.difficulty);
    this.loadBiomeWorld(savedRun.biomeId, savedRun.isInfinite, true);

    this.gold = savedRun.gold;
    this.chestRespawnCycle = savedRun.chestRespawnCycle;
    this.completedMissionIds = new Set(savedRun.completedMissionIds);
    this.world.syncChestsToCheckpoint(new Set(savedRun.openedChestIds), savedRun.chestRespawnCycle);
    this.buildings.restoreFromCheckpoint(
      savedRun.castleLevel,
      savedRun.castleHp,
      savedRun.foundations,
      savedRun.squadByType,
      this.combat,
      this.audio,
      savedRun.squadOrder ?? 'follow',
    );

    this.commanderId = savedRun.commanderId ?? this.commanderId;
    this.relics = savedRun.relics ? [...savedRun.relics] : [];
    this.lordLevel = savedRun.lordLevel ?? 1;
    this.lordXp = savedRun.lordXp ?? 0;
    this.lordUpgrades = savedRun.lordUpgrades ? { ...savedRun.lordUpgrades } : {};
    this.pendingLordChoices = savedRun.pendingLordChoices ? [...savedRun.pendingLordChoices] : [];
    this.weatherId = savedRun.weatherId ?? 'clear';
    this.weatherFX.setWeather(this.weatherId);
    this.eventBonuses = {
      supplies: savedRun.eventSuppliesBonus ?? 0,
      heroMaxHp: savedRun.eventHeroMaxHpBonus ?? 0,
      allyDamage: savedRun.eventAllyDamageBonus ?? 0,
      allyHp: savedRun.eventAllyHpBonus ?? 0,
      towerDamage: savedRun.eventTowerDamageBonus ?? 0,
    };
    this.nextWaveHpReduction = savedRun.nextWaveHpReduction ?? 0;
    this.pendingCrowns = savedRun.pendingCrowns ?? 0;
    this.lakeAmbushTriggeredCycle = savedRun.lakeAmbushTriggeredCycle ?? -1;
    this.lakeAmbushActive = false;
    this.runElapsed = savedRun.runElapsed ?? 0;
    this.runEnemiesDefeated = savedRun.runEnemiesDefeated ?? 0;
    this.runChestsOpened = savedRun.runChestsOpened ?? 0;
    this.runGoldEarned = savedRun.runGoldEarned ?? 0;
    this.runCrownsEarned = savedRun.runCrownsEarned ?? 0;

    this.recomputePhase4Modifiers();
    if (savedRun.equippedWeapon) {
      this.hero.equipWeapon(savedRun.equippedWeapon, this.saveManager.getData());
    }

    const startY = groundHeightAt(0, 8.2, this.biomeId);
    this.hero.respawnTimer = 0;
    this.hero.rig.bodyPivot.visible = true;
    this.hero.syncWithSave(this.saveManager.getData());
    this.hero.hp = this.hero.maxHp;
    this.hero.teleportTo(0, startY, 8.2, 0);
    this.buildings.relocateExpeditionSquad(this.hero.pos, 'main', this.getGroundYForLocation);
    this.camLook.copy(this.hero.pos);

    this.nightBlend = 0;
    this.dawnTimer = 0;
    this.applyAtmosphere(0);
    this.syncBodyState('playing');
    this.prepareDayWave(savedRun.night, true);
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
    this.lordXp += Math.round(amount);
    let leveledUp = false;
    while (this.lordXp >= getXpRequiredForLordLevel(this.lordLevel)) {
      this.lordXp -= getXpRequiredForLordLevel(this.lordLevel);
      this.lordLevel += 1;
      leveledUp = true;
    }
    if (leveledUp) {
      if (this.pendingLordChoices.length === 0) {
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

    if (this.commanderId === 'aldric') {
      // Égida del Alba: Hero +35% HP, nearby soldiers +30% HP, protective shockwave pushback
      this.hero.heal(Math.round(this.hero.maxHp * 0.35), this.combat, this.camera, this.viewportW, this.viewportH, true);
      const healed = this.buildings.healNearbySoldiers(this.hero.pos, locKey, 16, 0.3, this.combat);
      this.combat.spawnGroundRing(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, 10.5, 0x60a5fa, 0.65);
      this.combat.spawnBurst(this.hero.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xfacc15, 28, 9.5, 1.2, 0.6);
      for (const e of localEnemies) {
        const dx = e.pos.x - this.hero.pos.x;
        const dz = e.pos.z - this.hero.pos.z;
        const d = Math.hypot(dx, dz);
        if (d <= 10.5 + e.radius) {
          const kb = new THREE.Vector3(dx / (d || 1), 0, dz / (d || 1));
          this.enemies.applyDamage(
            e,
            Math.round(48 * this.phase4Mods.heroDamageMult),
            true,
            kb,
            15,
            this.combat,
            this.audio,
            this.camera,
            this.viewportW,
            this.viewportH,
            this.onEnemyKilled,
            0.65,
            2.2,
            'magic',
          );
        }
      }
      this.showBanner(`¡Égida del Alba! Héroe y ${healed} tropas restaurados`, 2.6);
    } else if (this.commanderId === 'lyra') {
      // Lluvia de Flechas: Piercing volley around nearest enemy or forward aim
      let center = this.hero.pos.clone().add(new THREE.Vector3(Math.sin(this.hero.yaw) * 11, 0, Math.cos(this.hero.yaw) * 11));
      let bestDist = 26;
      for (const e of localEnemies) {
        const d = Math.hypot(e.pos.x - this.hero.pos.x, e.pos.z - this.hero.pos.z);
        if (d < bestDist) {
          bestDist = d;
          center = e.pos.clone();
        }
      }
      const cy = this.getGroundYForLocation(center.x, center.z);
      this.combat.spawnGroundRing(center.x, cy, center.z, 8.5, 0x4ade80, 0.85);
      const dmg = Math.round(78 * this.phase4Mods.heroDamageMult * this.phase4Mods.rangedDamageMult);
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const rad = 1.4 + (i % 3) * 2.2;
        const tx = center.x + Math.cos(ang) * rad;
        const tz = center.z + Math.sin(ang) * rad;
        this.combat.spawnProjectile({
          kind: 'arrow',
          start: new THREE.Vector3(tx + 2, cy + 16, tz - 2),
          targetPos: new THREE.Vector3(tx, cy + 0.3, tz),
          speed: 48,
          arcHeight: 0,
          damage: dmg,
          onImpact: (p) => this.combat.spawnBurst(p, 0x86efac, 5, 4.5, 0.55, 0.28),
        });
      }
      for (const e of localEnemies) {
        if (Math.hypot(e.pos.x - center.x, e.pos.z - center.z) <= 8.8 + e.radius) {
          this.enemies.applyDamage(
            e,
            dmg,
            true,
            null,
            0,
            this.combat,
            this.audio,
            this.camera,
            this.viewportW,
            this.viewportH,
            this.onEnemyKilled,
            0.55,
            3.5,
            'siege',
          );
        }
      }
      this.showBanner('¡Lluvia de Flechas perforantes lanzada!', 2.4);
    } else if (this.commanderId === 'torvald') {
      // Forja de Guerra: +22% heal to all living structures + 12s +40% tower damage buff
      const repaired = this.buildings.healAllLivingBuildings(0.22, this.combat);
      this.commanderBuffTimer = 12;
      this.recomputePhase4Modifiers();
      this.combat.spawnGroundRing(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, 7.5, 0xfb923c, 0.65);
      this.combat.spawnBurst(this.hero.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfb923c, 26, 9, 1.1, 0.55);
      this.showBanner(`¡Forja de Guerra! +40% daño de Torres (12s) · ${repaired} estructuras reparadas`, 3.0);
    } else if (this.commanderId === 'valerius') {
      // Tormenta Estelar: 3 arcane meteors hitting clusters with magic damage + frost slow
      const targets = [...localEnemies]
        .sort((a, b) => a.pos.distanceToSquared(this.hero.pos) - b.pos.distanceToSquared(this.hero.pos))
        .slice(0, 3);
      const impactPoints =
        targets.length > 0
          ? targets.map((t) => t.pos.clone())
          : [0, 1, 2].map((idx) => {
              const ang = this.hero.yaw + (idx - 1) * 0.55;
              return this.hero.pos.clone().add(new THREE.Vector3(Math.sin(ang) * 9, 0, Math.cos(ang) * 9));
            });
      const meteorDmg = Math.round(92 * this.phase4Mods.heroDamageMult * this.phase4Mods.magicDamageMult);
      for (const pt of impactPoints) {
        const py = this.getGroundYForLocation(pt.x, pt.z);
        this.combat.spawnGroundRing(pt.x, py, pt.z, 5.5, 0xc084fc, 0.7);
        this.combat.spawnProjectile({
          kind: 'arcaneOrb',
          start: new THREE.Vector3(pt.x - 4, py + 18, pt.z - 3),
          targetPos: new THREE.Vector3(pt.x, py + 0.5, pt.z),
          speed: 36,
          arcHeight: 0,
          damage: meteorDmg,
          onImpact: (pos) => {
            this.combat.spawnBurst(pos, 0xc084fc, 22, 9.5, 1.2, 0.55);
            for (const e of localEnemies) {
              if (e.alive && Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z) <= 5.8 + e.radius) {
                this.enemies.applyDamage(
                  e,
                  meteorDmg,
                  true,
                  null,
                  0,
                  this.combat,
                  this.audio,
                  this.camera,
                  this.viewportW,
                  this.viewportH,
                  this.onEnemyKilled,
                  0.5,
                  3.5,
                  'magic',
                );
              }
            }
          },
        });
      }
      this.showBanner('¡Tormenta Estelar invocada!', 2.4);
    } else if (this.commanderId === 'kaelen') {
      // Aullido de la Manada: 12s +35% hero & ally damage + 25% ally speed + shockwave roar
      this.commanderBuffTimer = 12;
      this.recomputePhase4Modifiers();
      this.combat.spawnGroundRing(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, 11, 0xf87171, 0.65);
      this.combat.spawnBurst(this.hero.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xf87171, 28, 10, 1.2, 0.55);
      for (const e of localEnemies) {
        if (Math.hypot(e.pos.x - this.hero.pos.x, e.pos.z - this.hero.pos.z) <= 9.5 + e.radius) {
          this.enemies.applyDamage(
            e,
            Math.round(52 * this.phase4Mods.heroDamageMult),
            true,
            null,
            0,
            this.combat,
            this.audio,
            this.camera,
            this.viewportW,
            this.viewportH,
            this.onEnemyKilled,
            0.7,
            2.5,
            'melee',
          );
        }
      }
      this.showBanner('¡Aullido de la Manada! +35% Daño y +25% Velocidad (12s)', 2.8);
    }

    this.emitHud();
  }

  public chooseLordUpgrade(upgradeId: LordUpgradeId): void {
    if (!this.pendingLordChoices.includes(upgradeId)) return;
    this.lordUpgrades[upgradeId] = (this.lordUpgrades[upgradeId] ?? 0) + 1;
    this.pendingLordChoices = [];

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
    if (opt.suppliesDelta) this.eventBonuses.supplies += opt.suppliesDelta;
    if (opt.heroMaxHpDelta) this.eventBonuses.heroMaxHp += opt.heroMaxHpDelta;
    if (opt.allyDamageBonus) this.eventBonuses.allyDamage += opt.allyDamageBonus;
    if (opt.allyHpBonus) this.eventBonuses.allyHp += opt.allyHpBonus;
    if (opt.towerDamageBonus) this.eventBonuses.towerDamage += opt.towerDamageBonus;
    if (opt.weakenNextWavePct) {
      this.nextWaveHpReduction = Math.min(0.35, this.nextWaveHpReduction + opt.weakenNextWavePct);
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
      this.keysHeld.clear();
      this.attackHeld = false;
      this.rightDragging = false;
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

  public returnToTitle(): void {
    if (this.screen === 'playing' || this.screen === 'paused') {
      this.persistActiveRun();
    } else if (this.screen === 'gameover') {
      this.saveManager.clearActiveRun();
    }
    this.keysHeld.clear();
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualAttackHeld = false;
    this.attackHeld = false;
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
      this.keysHeld.clear();
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
      this.virtualAttackHeld = false;
      this.attackHeld = false;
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
    this.keysHeld.clear();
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
    this.buildings.setAllExpedition(all, locKey);
    this.emitHud();
    this.emitMinimap();
  }

  public setSquadOrder(order: SquadOrder): void {
    if (this.screen !== 'playing' || this.sailing) return;
    const kl = getControlKeyLabels(this.getControlScheme());
    if (this.buildings.squadCount === 0) {
      this.showBanner(
        `Sin tropas en escolta — Construye un Cuartel y llama tropas o abre [${kl.army}]`,
        2.8,
      );
      this.emitHud();
      return;
    }
    const locKey = this.getCurrentLocationKey();
    this.buildings.setSquadOrder(order, this.hero.pos, locKey, this.getGroundYForLocation);
    const labels: Record<SquadOrder, string> = {
      follow: `Escolta: SEGUIR [${kl.orders.follow}] — Tu ejército marcha y combate a tu lado`,
      charge: `Escolta: CARGAR [${kl.orders.charge}] — Tu ejército avanza agresivamente al combate`,
      hold: `Escolta: MANTENER POSICIÓN [${kl.orders.hold}] — Estandarte plantado en este punto`,
      retreat: `Escolta: RETIRADA [${kl.orders.retreat}] — ¡Tropas replegándose al instante!`,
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

  public triggerStartNight(): void {
    if (this.screen !== 'playing' || this.phase !== 'day' || !this.currentWave) return;
    if (this.sailing) return;

    if (this.location.kind !== 'main') {
      const kl = getControlKeyLabels(this.getControlScheme());
      this.showBanner(`Vuelve a la Isla Principal antes de iniciar la Noche [${kl.night}]`, 2.8);
      this.emitHud();
      return;
    }

    this.phase = 'night';
    this.selectedFoundationId = null;
    this.placingFoundation = false;
    this.boatMenuOpen = false;
    this.placementGhost.group.visible = false;
    this.world.setActiveWarningPortals(new Set(), false);
    this.enemies.startWave(this.currentWave, this.isInfinite);
    this.audio.playNightBell();
    this.showBanner(
      this.currentWave.isBossNight
        ? `¡NOCHE ${this.night} — ${BIOMES[this.biomeId].bossName.toUpperCase()} SE ACERCA!`
        : `NOCHE ${this.night} — ¡Defiende el Bastión! (El Castillo se recuperará al ganar)`,
      3.6,
    );
    this.emitHud();
  }

  public triggerSpecialFromHud(): void {
    if (this.screen === 'playing') this.specialQueued = true;
  }

  public triggerDashFromHud(): void {
    if (this.screen === 'playing') this.dashQueued = true;
  }

  public triggerAttackFromHud(): void {
    if (this.screen === 'playing') this.attackQueued = true;
  }

  public setVirtualMove(x: number, z: number): void {
    this.virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualMoveZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  public setVirtualAttackHeld(held: boolean): void {
    this.virtualAttackHeld = held;
    if (held && this.screen === 'playing') {
      this.attackQueued = true;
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

    this.placementValid = check.valid && canAfford;
    this.placementReason = !check.valid ? check.reason ?? 'Terreno bloqueado' : !canAfford ? `Necesitas ${cost} Oro` : null;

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

  // --------------------------------------------------------------------------
  // BUILDING & ARMORY ACTIONS
  // --------------------------------------------------------------------------

  public selectFoundation(id: string | null): void {
    this.selectedFoundationId = id;
    if (id) {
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
      this.showBanner('No puedes entrar a una cueva durante la Noche', 2.4);
      return;
    }
    if (this.night < cave.layout.unlockNight) {
      this.showBanner(`${cave.layout.name} se desbloquea en la Noche ${cave.layout.unlockNight}`, 2.8);
      return;
    }

    this.location = { kind: 'cave', caveId };
    this.selectedFoundationId = null;
    this.placingFoundation = false;
    this.boatMenuOpen = false;
    this.placementGhost.group.visible = false;

    this.world.setActiveCaveRoom(caveId);
    this.buildings.root.visible = false;
    this.enemies.setActiveLocation(caveId);

    const spawnZ = cave.layout.roomRadius - 6.8;
    this.hero.teleportTo(0, 0, spawnZ, Math.PI);
    this.buildings.clearHoldIfLocationMismatch(caveId);
    this.buildings.relocateExpeditionSquad(this.hero.pos, caveId, this.getGroundYForLocation);
    this.camLook.copy(this.hero.pos);

    this.applyAtmosphere(this.nightBlend);
    this.audio.playNightBell();
    const kl = getControlKeyLabels(this.getControlScheme());
    this.showBanner(`Has entrado a ${cave.layout.name}. Usa [${kl.interact}] o clic en el portal verde para salir.`, 3.5);
    this.emitHud();
    this.emitMinimap();
  }

  private exitCaveToSurface(): void {
    if (this.location.kind !== 'cave') return;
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
      let targetX = 0;
      let targetZ = 0;
      if (parentLoc !== 'main') {
        const isl = this.world.getBoatIslandById(parentLoc);
        if (isl) {
          targetX = isl.layout.center.x;
          targetZ = isl.layout.center.z;
        }
      }
      const inwardDir = new THREE.Vector2(targetX - cave.entrancePos.x, targetZ - cave.entrancePos.z).normalize();
      const sx = cave.entrancePos.x + inwardDir.x * 6.5;
      const sz = cave.entrancePos.z + inwardDir.y * 6.5;
      const sy = this.getGroundYForLocation(sx, sz);
      this.hero.teleportTo(sx, sy, sz, Math.atan2(inwardDir.x, inwardDir.y));
    } else {
      this.hero.teleportTo(0, groundHeightAt(0, 8.2, this.biomeId), 8.2, 0);
    }
    this.buildings.clearHoldIfLocationMismatch(parentLoc);
    this.buildings.relocateExpeditionSquad(this.hero.pos, parentLoc, this.getGroundYForLocation);
    this.camLook.copy(this.hero.pos);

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
        this.showBanner(`${targetIsl.layout.name} se desbloquea en la Noche ${targetIsl.layout.unlockNight}`, 2.6);
        return;
      }
    }

    this.boatMenuOpen = false;
    this.selectedFoundationId = null;
    this.placingFoundation = false;
    this.placementGhost.group.visible = false;

    const startPos = this.world.boatGroup.position.clone();
    let endPos: THREE.Vector3;
    let disembarkPos: THREE.Vector3;

    if (destId === 'main') {
      endPos = this.world.mainBoatAnchorPos.clone();
      disembarkPos = this.world.mainDockPos.clone().add(new THREE.Vector3(-2.5, 0, -4.5));
      disembarkPos.y = groundHeightAt(disembarkPos.x, disembarkPos.z, this.biomeId);
    } else {
      const targetIsl = this.world.getBoatIslandById(destId)!;
      endPos = targetIsl.boatAnchorPos.clone();
      const towardCenter = new THREE.Vector2(
        targetIsl.layout.center.x - targetIsl.dockPos.x,
        targetIsl.layout.center.z - targetIsl.dockPos.z,
      ).normalize();
      const dx = targetIsl.dockPos.x + towardCenter.x * 5.2;
      const dz = targetIsl.dockPos.z + towardCenter.y * 5.2;
      disembarkPos = new THREE.Vector3(
        dx,
        remoteIslandGroundHeight(dx - targetIsl.layout.center.x, dz - targetIsl.layout.center.z, targetIsl.layout.radius),
        dz,
      );
    }

    this.sailing = {
      targetId: destId,
      startPos,
      endPos,
      disembarkPos,
      progress: 0,
      duration: 2.35,
      wakeTimer: 0,
    };

    const destLabel =
      destId === 'main'
        ? BIOMES[this.biomeId].name
        : this.world.getBoatIslandById(destId)?.layout.name ?? 'Isla Remota';
    this.audio.playDash();
    this.showBanner(`Zarpando hacia ${destLabel}...`, 2.4);
    this.emitHud();
  }

  private updateSailing(dt: number): void {
    if (!this.sailing) return;
    this.sailing.progress = Math.min(1, this.sailing.progress + dt / this.sailing.duration);
    const t = this.sailing.progress;
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    const bx = THREE.MathUtils.lerp(this.sailing.startPos.x, this.sailing.endPos.x, eased);
    const bz = THREE.MathUtils.lerp(this.sailing.startPos.z, this.sailing.endPos.z, eased);
    const by = -0.2 + Math.sin(this.elapsed * 5.0) * 0.14;
    const yaw = Math.atan2(
      this.sailing.endPos.x - this.sailing.startPos.x,
      this.sailing.endPos.z - this.sailing.startPos.z,
    );

    this.world.boatGroup.position.set(bx, by, bz);
    this.world.boatGroup.rotation.y = yaw;
    this.world.boatGroup.rotation.z = Math.sin(this.elapsed * 4.2) * 0.06;

    const heroX = bx + Math.sin(yaw) * 1.4;
    const heroZ = bz + Math.cos(yaw) * 1.4;
    this.hero.teleportTo(heroX, by + 1.0, heroZ, yaw);
    this.buildings.positionSquadOnBoat(this.world.boatGroup.position, yaw);

    this.sailing.wakeTimer -= dt;
    if (this.sailing.wakeTimer <= 0) {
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

    const locKey = this.getCurrentLocationKey();

    // 1. Check nearby unopened treasure chest in current location
    for (const c of this.world.chests) {
      if (c.opened || c.locationKey !== locKey) continue;
      const openRadius = c.tier === 'boss' ? 5.2 : 4.5;
      if (Math.hypot(this.hero.pos.x - c.pos.x, this.hero.pos.z - c.pos.z) <= openRadius) {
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
        return;
      }
    }

    // 2. If inside Cave: check Exit Portal
    if (this.location.kind === 'cave') {
      const cave = this.world.getCaveById(this.location.caveId);
      if (cave && Math.hypot(this.hero.pos.x - cave.exitPortalPos.x, this.hero.pos.z - cave.exitPortalPos.z) <= 5.5) {
        this.exitCaveToSurface();
        return;
      }
      return;
    }

    // 3. Check Cave Entrances in current surface location (Main Island OR Remote Boat Island!)
    for (const cave of this.world.caves) {
      if (cave.parentLocation !== locKey) continue;
      if (Math.hypot(this.hero.pos.x - cave.entrancePos.x, this.hero.pos.z - cave.entrancePos.z) <= 6.2) {
        this.enterCave(cave.layout.id);
        return;
      }
    }

    // 4. If on Remote Boat Island: check Island Dock -> return menu
    if (this.location.kind === 'island') {
      const isl = this.world.getBoatIslandById(this.location.islandId);
      if (isl && Math.hypot(this.hero.pos.x - isl.dockPos.x, this.hero.pos.z - isl.dockPos.z) <= 6.8) {
        this.boatMenuOpen = !this.boatMenuOpen;
        this.emitHud();
        return;
      }
      return;
    }

    // 5. On Main Island: Check Harbor Dock
    if (Math.hypot(this.hero.pos.x - this.world.mainDockPos.x, this.hero.pos.z - this.world.mainDockPos.z) <= 7.0) {
      if (this.phase !== 'day') {
        this.showBanner('Solo puedes zarpar en barco durante el Día', 2.4);
      } else {
        this.boatMenuOpen = !this.boatMenuOpen;
      }
      this.emitHud();
      return;
    }

    // 6. Check nearby Foundation or Castle (Build / Upgrade Menu)
    const near = this.buildings.getNearestFoundation(this.hero.pos, 5.8);
    if (near === 'castle') {
      this.selectedFoundationId = this.selectedFoundationId === 'castle' ? null : 'castle';
      this.emitHud();
    } else if (near) {
      this.selectedFoundationId = this.selectedFoundationId === near.id ? null : near.id;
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

  private getNearbyInteractHint(): string | null {
    if (this.screen !== 'playing' || !this.hero.isAlive() || this.sailing) return null;

    const kl = getControlKeyLabels(this.getControlScheme());
    const ik = kl.interact;

    if (this.placingFoundation) {
      const cost = getFoundationCost(this.difficulty, this.buildings.foundations.length);
      return this.placementValid
        ? `[${kl.moveShort}] Mover · [${kl.confirmFoundation}] Colocar Cimiento (${cost} Oro) · [${kl.foundation}] Cancelar`
        : `No válido: ${this.placementReason ?? 'Terreno bloqueado'} · [${kl.moveShort}] Mover · [${kl.foundation}] Cancelar`;
    }

    const locKey = this.getCurrentLocationKey();

    for (const c of this.world.chests) {
      const openRadius = c.tier === 'boss' ? 5.2 : 4.5;
      if (!c.opened && c.locationKey === locKey && Math.hypot(this.hero.pos.x - c.pos.x, this.hero.pos.z - c.pos.z) <= openRadius) {
        const remainingGuards = countRemainingChestGuardians(c.pos, c.tier, locKey, this.enemies.enemies);
        if (remainingGuards > 0) {
          return `🔒 Cofre sellado — Derrota a ${remainingGuards === 1 ? '1 guardián' : `${remainingGuards} guardianes`} para abrirlo`;
        }
        const tag = c.tier === 'boss' ? 'COFRE DE JEFE' : 'Cofre';
        return `[${ik}] Abrir ${tag}: ${c.label}`;
      }
    }

    if (this.location.kind === 'cave') {
      const cave = this.world.getCaveById(this.location.caveId);
      if (cave && Math.hypot(this.hero.pos.x - cave.exitPortalPos.x, this.hero.pos.z - cave.exitPortalPos.z) <= 5.5) {
        return `[${ik}] Salir de la Caverna a la superficie`;
      }
      return null;
    }

    for (const cave of this.world.caves) {
      if (cave.parentLocation !== locKey) continue;
      if (Math.hypot(this.hero.pos.x - cave.entrancePos.x, this.hero.pos.z - cave.entrancePos.z) <= 6.2) {
        if (this.night < cave.layout.unlockNight) {
          return `${cave.layout.name} (Se desbloquea en Noche ${cave.layout.unlockNight})`;
        }
        return `[${ik}] Entrar a ${cave.layout.name} (${cave.layout.difficultyLabel})`;
      }
    }

    if (this.location.kind === 'island') {
      const isl = this.world.getBoatIslandById(this.location.islandId);
      if (isl && Math.hypot(this.hero.pos.x - isl.dockPos.x, this.hero.pos.z - isl.dockPos.z) <= 6.8) {
        return `[${ik}] Subir al Barco (Volver o cambiar isla)`;
      }
      return null;
    }

    if (Math.hypot(this.hero.pos.x - this.world.mainDockPos.x, this.hero.pos.z - this.world.mainDockPos.z) <= 7.0) {
      return `[${ik}] Puerto del Alba — Zarpar en Barco`;
    }

    const near = this.buildings.getNearestFoundation(this.hero.pos, 5.5);
    if (near === 'castle') {
      return this.buildings.castleLevel < 3 ? `[${ik}] Mejorar Castillo` : null;
    }
    if (near) {
      if (!near.buildingType) return `[${ik}] Abrir menú de Construcción`;
      if (near.level < 3) return `[${ik}] Mejorar edificio (Nv.${near.level})`;
    }
    return null;
  }

  // --------------------------------------------------------------------------
  // MISSIONS EVALUATION & BOAT DESTINATIONS
  // --------------------------------------------------------------------------

  private isMissionCompletedCheck(missionId: string): boolean {
    if (this.completedMissionIds.has(missionId)) return true;
    const m = MISSIONS.find((x) => x.id === missionId);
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
    for (const m of MISSIONS) {
      if (this.completedMissionIds.has(m.id)) continue;
      if (this.isMissionCompletedCheck(m.id)) {
        this.completedMissionIds.add(m.id);
        this.audio.playDawnFanfare();
        this.addGold(m.rewardGold, this.hero.pos);
        this.addCrowns(m.rewardCrowns, this.hero.pos);
        this.grantLordXp(45, this.hero.pos);
        this.showBanner(
          `¡MISIÓN COMPLETADA: ${m.title}! +${m.rewardGold} Oro y +${m.rewardCrowns} Coronas`,
          4.0,
        );
      }
    }
  }

  private buildMissionSnapshot(): MissionProgressItem[] {
    return MISSIONS.map((m) => {
      const completed = this.completedMissionIds.has(m.id);
      const unlocked = this.night >= m.unlockNight;

      let progressText = '';
      if (completed) {
        progressText = 'Completada y recompensada';
      } else if (!unlocked) {
        progressText = `Se desbloquea en Noche ${m.unlockNight}`;
      } else if (m.targetKind === 'chest' || m.targetKind === 'camp_clear') {
        progressText = 'Pendiente: Abre el cofre custodiado';
      } else {
        const chests = this.world.chests.filter((c) => c.locationKey === m.targetId);
        const opened = chests.filter((c) => c.opened).length;
        const enemiesLeft = this.enemies.getLivingCountInLocation(m.targetId);
        progressText = `Cofres ${opened}/${chests.length} · Guardianes restantes: ${enemiesLeft}`;
      }

      return {
        id: m.id,
        title: m.title,
        description: m.description,
        locationLabel: m.locationLabel,
        unlockNight: m.unlockNight,
        unlocked,
        completed,
        claimed: completed,
        progressText,
        rewardGold: m.rewardGold,
        rewardCrowns: m.rewardCrowns,
      };
    });
  }

  private buildBoatOptions(): BoatTravelOption[] {
    const opts: BoatTravelOption[] = [
      {
        id: 'main',
        name: `${BIOMES[this.biomeId].name} (Castillo)`,
        difficultyLabel: 'Base',
        description: 'Regresa al bastión principal para fortificar antes de la noche.',
        unlockNight: 1,
        unlocked: true,
        isHome: true,
      },
    ];

    for (const isl of this.world.boatIslands) {
      const chestsLeft = this.world.chests.filter((c) => c.locationKey === isl.layout.id && !c.opened).length;
      opts.push({
        id: isl.layout.id,
        name: isl.layout.name,
        difficultyLabel: isl.layout.difficultyLabel,
        description: `${isl.layout.description} (Cofres restantes: ${chestsLeft})`,
        unlockNight: isl.layout.unlockNight,
        unlocked: this.night >= isl.layout.unlockNight,
        isHome: false,
      });
    }
    return opts;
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
        ? `¡+${totalBanked} Coronas aseguradas (${securedFromDay} botín + ${crownBonus} noche)!`
        : `+${totalBanked} Coronas aseguradas`;
    this.showBanner(`¡AMANECER! Castillo 100% · +${income} Oro · ${crownMsg}`, 4.0);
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
    if (this.location.kind === 'cave') {
      // Moody underground cavern lighting
      (this.scene.background as THREE.Color).setHex(0x0c1018);
      this.fog.color.setHex(0x0f1522);
      this.fog.density = 0.011;
      this.dirLight.color.setHex(0x88b4e6);
      this.dirLight.intensity = 0.65;
      this.hemiLight.color.setHex(0x4c688a);
      this.hemiLight.groundColor.setHex(0x1b1e26);
      this.hemiLight.intensity = 0.55;
      this.scene.environmentIntensity = 0.14;
      this.villageTorchLight.intensity = 0;
      return;
    }

    const p = BIOMES[this.biomeId].palette;
    const wAtmo = getWeatherAtmosphere(this.weatherId);

    _skyColorA.setHex(p.skyDay);
    _skyColorB.setHex(p.skyNight);
    _skyColorA.lerp(_skyColorB, nightBlend);
    if (wAtmo.skyTintStrength > 0) {
      _skyColorA.lerp(wAtmo.skyTint, wAtmo.skyTintStrength);
    }
    (this.scene.background as THREE.Color).copy(_skyColorA);

    _fogColorA.setHex(p.fogDay);
    _fogColorB.setHex(p.fogNight);
    _fogColorA.lerp(_fogColorB, nightBlend);
    if (wAtmo.skyTintStrength > 0) {
      _fogColorA.lerp(wAtmo.skyTint, wAtmo.skyTintStrength * 0.85);
    }
    this.fog.color.copy(_fogColorA);
    this.fog.density = (0.0023 + nightBlend * 0.0024) * wAtmo.fogDensityMult;

    _sunColorA.setHex(p.sunDay);
    _sunColorB.setHex(p.moonNight);
    _sunColorA.lerp(_sunColorB, nightBlend);
    this.dirLight.color.copy(_sunColorA);
    this.dirLight.intensity = (1.65 - nightBlend * 1.12) * wAtmo.sunIntensityMult;

    _hemiSkyA.setHex(p.hemiSkyDay);
    _hemiSkyB.setHex(p.hemiSkyNight);
    _hemiSkyA.lerp(_hemiSkyB, nightBlend);
    _hemiGndA.setHex(p.hemiGroundDay);
    _hemiGndB.setHex(p.hemiGroundNight);
    _hemiGndA.lerp(_hemiGndB, nightBlend);
    this.hemiLight.color.copy(_hemiSkyA);
    this.hemiLight.groundColor.copy(_hemiGndA);
    this.hemiLight.intensity = 0.64 - nightBlend * 0.4;

    this.scene.environmentIntensity = 0.36 * (1 - nightBlend) + 0.08 * nightBlend;
    this.villageTorchLight.intensity = 0.25 + nightBlend * 24.0;
  }

  private getResponsiveFov(w: number, h: number): number {
    if (w < h && w < 768) return 50; // Portrait phone: balanced framing without fisheye zoom-out
    if (h < 520) return 46; // Landscape phone: keep hero bold and close
    return 46; // Desktop
  }

  private getMobileCameraScale(): number {
    if (this.viewportW < this.viewportH && this.viewportW < 768) return 1.05;
    if (this.viewportH < 520) return 0.88; // Closer hero view on short landscape phones
    return 1.0;
  }

  private updateCamera(realDt: number): void {
    const mobileScale = this.getMobileCameraScale();
    if (this.screen === 'title') {
      this.titleOrbitAngle += realDt * 0.14;
      const isCompactLandscape = this.viewportH < 520 && this.viewportW > this.viewportH;
      const dist = isCompactLandscape ? 33 : 36;
      this.camera.position.set(
        Math.sin(this.titleOrbitAngle) * dist,
        isCompactLandscape ? 19 + Math.sin(this.titleOrbitAngle * 0.5) * 1.8 : 21 + Math.sin(this.titleOrbitAngle * 0.5) * 2.2,
        Math.cos(this.titleOrbitAngle) * dist,
      );
      this.camera.lookAt(isCompactLandscape ? 0 : this.viewportW < 768 ? 0 : -5.5, 3.2, 0);
      return;
    }

    // Smooth camera rotation with Brackets or Right-Click Drag (KeyR rotates only in Classic Arrows mode)
    const scheme = this.getControlScheme();
    if (this.keysHeld.has('BracketLeft')) {
      this.camYaw -= realDt * 1.95;
    }
    if ((scheme === 'classic' && this.keysHeld.has('KeyR')) || this.keysHeld.has('BracketRight')) {
      this.camYaw += realDt * 1.95;
    }

    const dampFactor = 1 - Math.exp(-8.5 * realDt);
    if (this.placingFoundation) {
      _camTarget.set(this.placementPos.x, this.placementPos.y + 1.0, this.placementPos.z);
    } else {
      _camTarget.set(this.hero.pos.x, this.hero.pos.y + 1.2, this.hero.pos.z);
    }
    this.camLook.lerp(_camTarget, dampFactor);

    const baseDist = this.location.kind === 'cave' ? Math.min(this.camDistance, 29) : this.camDistance;
    const effectiveDist = baseDist * mobileScale;
    const horiz = Math.cos(this.camPitch) * effectiveDist;
    const vert = Math.sin(this.camPitch) * effectiveDist;
    _camDesired.set(
      this.camLook.x + Math.sin(this.camYaw) * horiz,
      this.camLook.y + vert,
      this.camLook.z + Math.cos(this.camYaw) * horiz,
    );

    const shake = this.combat.shakeTrauma * this.combat.shakeTrauma * 0.85;
    if (shake > 0.002) {
      _camDesired.x += (Math.random() - 0.5) * shake;
      _camDesired.y += (Math.random() - 0.5) * shake * 0.7;
      _camDesired.z += (Math.random() - 0.5) * shake;
    }

    this.camera.position.lerp(_camDesired, 1 - Math.exp(-12 * realDt));
    this.camera.lookAt(this.camLook);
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

      const targetNight = this.phase === 'night' ? 1.0 : 0.0;
      const atmoDt = Math.min(Math.max(rawDt, 0.001), 0.25);
      this.nightBlend = THREE.MathUtils.damp(this.nightBlend, targetNight, 3.6, atmoDt);
      this.applyAtmosphere(this.nightBlend);

      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - realDt);
        if (this.bannerTimer === 0) this.bannerMessage = null;
      }

      // Movement: WASD + Arrows in Modern mode; Arrows in Classic mode — always combined with Mobile Virtual Joystick!
      const scheme = this.getControlScheme();
      let arrowX = this.virtualMoveX;
      let arrowZ = this.virtualMoveZ;
      if (this.keysHeld.has('ArrowLeft') || (scheme === 'wasd' && this.keysHeld.has('KeyA'))) arrowX -= 1;
      if (this.keysHeld.has('ArrowRight') || (scheme === 'wasd' && this.keysHeld.has('KeyD'))) arrowX += 1;
      if (this.keysHeld.has('ArrowUp') || (scheme === 'wasd' && this.keysHeld.has('KeyW'))) arrowZ -= 1;
      if (this.keysHeld.has('ArrowDown') || (scheme === 'wasd' && this.keysHeld.has('KeyS'))) arrowZ += 1;

      if (this.placingFoundation && (Math.abs(arrowX) > 0.05 || Math.abs(arrowZ) > 0.05)) {
        const len = Math.max(1, Math.hypot(arrowX, arrowZ));
        const nx = arrowX / len;
        const nz = arrowZ / len;
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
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

      const moveX = this.placingFoundation ? 0 : THREE.MathUtils.clamp(arrowX, -1, 1);
      const moveZ = this.placingFoundation ? 0 : THREE.MathUtils.clamp(arrowZ, -1, 1);
      const kbAttackHeld = scheme === 'wasd' ? this.keysHeld.has('KeyJ') : this.keysHeld.has('KeyA');
      const attackHeldEffective = this.attackHeld || this.virtualAttackHeld || kbAttackHeld;

      const locKey = this.getCurrentLocationKey();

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
              dashPressed: this.dashQueued,
              attackPressed: this.attackQueued,
              attackHeld: attackHeldEffective,
              specialPressed: this.specialQueued,
              cameraYaw: this.camYaw,
              aimWorldPos: this.aimWorldPos,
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
            this.clampPosForLocation,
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

          // Southwest Swamp Ambush Lake: wading splash FX + aquatic monster ambush + clear reward!
          if (this.location.kind === 'main' && this.hero.isAlive()) {
            const hx = this.hero.pos.x;
            const hz = this.hero.pos.z;
            const distLake = Math.hypot(hx - SWAMP_AMBUSH_LAKE.x, hz - SWAMP_AMBUSH_LAKE.z);
            if (distLake <= SWAMP_AMBUSH_LAKE.outerRadius && (Math.abs(moveX) > 0.05 || Math.abs(moveZ) > 0.05)) {
              if (Math.random() < simDt * 8) {
                this.combat.spawnBurst(
                  new THREE.Vector3(hx, SWAMP_AMBUSH_LAKE.waterY + 0.06, hz),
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
              isInsideSwampLakeAmbush(hx, hz, this.location.kind) &&
              this.lakeAmbushTriggeredCycle < this.chestRespawnCycle
            ) {
              this.lakeAmbushTriggeredCycle = this.chestRespawnCycle;
              this.lakeAmbushActive = true;
              const cycleScale = getChestCycleScaling(this.chestRespawnCycle).guardianScaleMult;
              this.enemies.spawnLakeAmbush(
                SWAMP_AMBUSH_LAKE.x,
                SWAMP_AMBUSH_LAKE.z,
                SWAMP_AMBUSH_LAKE.waterY,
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

        // Check Night Clear -> Dawn Transition
        if (this.phase === 'night' && this.enemies.getRemainingNightEnemies() === 0 && this.buildings.castleHp > 0) {
          this.triggerDawnSequence();
        }

        // Dawn sequence -> Next Day OR Victory!
        if (this.phase === 'dawn') {
          this.dawnTimer -= realDt;
          if (this.dawnTimer <= 0) {
            const biome = BIOMES[this.biomeId];
            if (!this.isInfinite && this.night >= biome.nights) {
              this.finishRun(true);
            } else {
              this.prepareDayWave(this.night + 1);
            }
          }
        }
      }

      this.dashQueued = false;
      this.attackQueued = false;
      this.specialQueued = false;

      this.combat.update(simDt, realDt, this.hero.pos);
      this.updateCamera(realDt);

      this.hudThrottleTimer += realDt;
      if (this.hudThrottleTimer >= 0.1) {
        this.hudThrottleTimer = 0;
        const currentDz = this.computeCurrentDangerZone();
        this.lastDangerTier = currentDz.tier;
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

  // --------------------------------------------------------------------------
  // HUD & MINIMAP SNAPSHOT EMISSION
  // --------------------------------------------------------------------------

  private buildSelectedFoundationInfo(): SelectedFoundationInfo | null {
    if (!this.selectedFoundationId || this.location.kind !== 'main') return null;

    if (this.selectedFoundationId === 'castle') {
      _projVec.copy(this.buildings.castlePos).add(new THREE.Vector3(0, 4.5, 0)).project(this.camera);
      return {
        id: 'castle',
        isCastle: true,
        buildingType: null,
        level: this.buildings.castleLevel,
        hp: Math.round(this.buildings.castleHp),
        maxHp: this.buildings.castleMaxHp,
        screenX: Math.round(((_projVec.x + 1) * 0.5) * this.viewportW),
        screenY: Math.round(((-_projVec.y + 1) * 0.5) * this.viewportH),
      };
    }

    const slot: FoundationSlot | undefined = this.buildings.getFoundationById(this.selectedFoundationId);
    if (!slot) return null;
    _projVec.copy(slot.pos).add(new THREE.Vector3(0, 2.2, 0)).project(this.camera);
    return {
      id: slot.id,
      isCastle: false,
      buildingType: slot.buildingType,
      level: slot.level,
      hp: Math.round(slot.hp),
      maxHp: slot.maxHp,
      screenX: Math.round(((_projVec.x + 1) * 0.5) * this.viewportW),
      screenY: Math.round(((-_projVec.y + 1) * 0.5) * this.viewportH),
    };
  }

  private computeCurrentDangerZone(): DangerZoneInfo {
    let unlockNight = 1;
    if (this.location.kind === 'cave') {
      unlockNight = this.world.getCaveById(this.location.caveId)?.layout.unlockNight ?? 1;
    } else if (this.location.kind === 'island') {
      unlockNight = this.world.getBoatIslandById(this.location.islandId)?.layout.unlockNight ?? 2;
    }
    return getDangerZoneAt(this.hero.pos.x, this.hero.pos.z, this.location.kind, unlockNight);
  }

  private emitHud(): void {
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
      savedRunSummary: summarizeSavedActiveRun(this.saveManager.loadActiveRun()),
      enemiesRemaining: this.phase === 'night' ? this.enemies.getRemainingNightEnemies() : 0,
      incomingSummary: this.currentWave ? summarizeWave(this.currentWave) : [],
      adaptationNotice: this.currentWave?.adaptation?.counterLabel ?? null,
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
      totalSoldiersAvailable: this.buildings.getAllAliveSoldiers().length,
      suppliesUsed: this.buildings.getSuppliesUsed(),
      suppliesMax: this.buildings.getSuppliesCapacity(),
      warBannerBuffPct: Math.round((this.buildings.getWarBannerDamageMultiplier(this.hero.pos, locKey) - 1) * 100),
      squadCount: this.buildings.squadCount,
      armySquad: this.buildings.getArmySquadSummary(),
      squadOrder: this.buildings.squadOrder,
      hasHoldAnchor: this.buildings.getHoldFlagPosition(locKey) !== null,
      dangerZone,
      soloDangerWarning,
      missions: this.buildMissionSnapshot(),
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
      lordUpgrades: { ...this.lordUpgrades },
      weatherId: this.weatherId,
      weatherName: WEATHERS[this.weatherId].name,
      weatherSummary: WEATHERS[this.weatherId].effectSummary,
      activeDawnEvent: this.activeDawnEvent,
      buildingCostMult: this.phase4Mods?.buildingCostMult ?? 1,
      musicMuted: this.audio.isMusicMuted(),
      terrainRegion,
      controlScheme: this.getControlScheme(),
    });
  }

  private emitMinimap(): void {
    const biome = BIOMES[this.biomeId];
    const locKey = this.getCurrentLocationKey();
    const entities: MinimapEntity[] = [];

    let centerX = 0;
    let centerZ = 0;
    let radius = biome.islandRadius;

    if (this.location.kind === 'cave') {
      const cave = this.world.getCaveById(this.location.caveId);
      radius = cave ? cave.layout.roomRadius + 2 : 36;
      if (cave) {
        entities.push({ x: cave.exitPortalPos.x, z: cave.exitPortalPos.z, kind: 'cave' });
      }
    } else if (this.location.kind === 'island') {
      const isl = this.world.getBoatIslandById(this.location.islandId);
      if (isl) {
        centerX = isl.layout.center.x;
        centerZ = isl.layout.center.z;
        radius = isl.layout.radius + 4;
        entities.push({ x: isl.dockPos.x, z: isl.dockPos.z, kind: 'dock' });
        for (const c of this.world.caves) {
          if (c.parentLocation === isl.layout.id) {
            entities.push({ x: c.entrancePos.x, z: c.entrancePos.z, kind: 'cave' });
          }
        }
      }
    } else {
      entities.push({ x: 0, z: 0, kind: 'castle' });
      entities.push({ x: this.world.mainDockPos.x, z: this.world.mainDockPos.z, kind: 'dock' });
      for (const c of this.world.caves) {
        if (c.parentLocation === 'main') {
          entities.push({ x: c.entrancePos.x, z: c.entrancePos.z, kind: 'cave' });
        }
      }
      for (const f of this.buildings.foundations) {
        if (!f.buildingType) {
          entities.push({ x: f.pos.x, z: f.pos.z, kind: 'foundation' });
        } else {
          const isEcon =
            f.buildingType === 'farm' ||
            f.buildingType === 'mine' ||
            f.buildingType === 'market' ||
            f.buildingType === 'infirmary';
          entities.push({ x: f.pos.x, z: f.pos.z, kind: isEcon ? 'economy' : 'defense' });
        }
      }
      for (const p of this.world.portals) {
        entities.push({ x: p.pos.x, z: p.pos.z, kind: 'portal' });
      }
    }

    entities.push({ x: this.hero.pos.x, z: this.hero.pos.z, kind: 'hero' });

    for (const s of this.buildings.getAllAliveSoldiers()) {
      if (s.locationKey === locKey) {
        entities.push({ x: s.pos.x, z: s.pos.z, kind: 'soldier' });
      }
    }

    for (const c of this.world.chests) {
      if (!c.opened && c.locationKey === locKey) {
        entities.push({ x: c.pos.x, z: c.pos.z, kind: c.tier === 'boss' ? 'boss_chest' : 'chest' });
      }
    }

    for (const r of this.world.resourceNodes) {
      if (r.hitsLeft > 0 && r.locationKey === locKey) entities.push({ x: r.pos.x, z: r.pos.z, kind: 'resource' });
    }

    for (const e of this.enemies.enemies) {
      if (!e.alive || e.locationKey !== locKey) continue;
      entities.push({ x: e.pos.x, z: e.pos.z, kind: e.isBoss ? 'boss' : 'enemy' });
    }

    const activePaths =
      this.location.kind === 'main'
        ? this.world.portals.filter((p) => p.pathGroup.visible).map((p) => p.waypoints)
        : [];

    this.callbacks.onMinimapUpdate({
      islandRadius: radius,
      centerX,
      centerZ,
      locationKind: this.location.kind,
      locationLabel: this.getLocationLabel(),
      biomeId: this.biomeId,
      heroYaw: this.hero.yaw,
      entities,
      activePaths,
      dangerRings:
        this.location.kind === 'main'
          ? [DANGER_RING_RADII.safeEnd, DANGER_RING_RADII.frontierEnd, DANGER_RING_RADII.wildsEnd]
          : undefined,
      holdFlag: this.buildings.getHoldFlagPosition(locKey),
    });
  }

  // --------------------------------------------------------------------------
  // EVENT LISTENERS (Exact Rebound Controls!)
  // --------------------------------------------------------------------------

  private updatePointerRay(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    this.groundPlane.constant = this.location.kind === 'cave' ? 0 : -1.6;
    this.raycaster.ray.intersectPlane(this.groundPlane, this.aimWorldPos);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    const scheme = this.getControlScheme();

    if (
      e.repeat &&
      (e.code === 'Space' ||
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'KeyE' ||
        e.code === 'KeyR' ||
        e.code === 'KeyF' ||
        e.code === 'KeyX' ||
        e.code === 'KeyH' ||
        e.code === 'KeyJ' ||
        e.code === 'KeyQ' ||
        e.code === 'KeyC' ||
        e.code === 'KeyK' ||
        e.code === 'KeyB' ||
        e.code === 'KeyN' ||
        e.code === 'KeyM' ||
        e.code === 'KeyZ' ||
        e.code === 'KeyV' ||
        (scheme === 'classic' && (e.code === 'KeyS' || e.code === 'KeyD' || e.code === 'KeyW')))
    ) {
      return;
    }

    // Prevent browser scrolling / focus tabbing on Arrow keys, Space, and Tab during gameplay
    if (
      this.screen === 'playing' &&
      (e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space' ||
        (scheme === 'wasd' && e.code === 'Tab'))
    ) {
      e.preventDefault();
    }

    // Title screen Enter/Space start handshake
    if (this.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      if (!document.querySelector('[data-modal-open="true"]')) {
        e.preventDefault();
        this.startGame(this.biomeId, false);
      }
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (document.querySelector('[data-modal-open="true"]')) {
        return;
      }
      if (this.placingFoundation) {
        this.placingFoundation = false;
        this.placementGhost.group.visible = false;
        this.emitHud();
      } else if (this.boatMenuOpen) {
        this.boatMenuOpen = false;
        this.emitHud();
      } else if (this.selectedFoundationId) {
        this.selectFoundation(null);
      } else if (this.screen === 'playing' || this.screen === 'paused') {
        this.togglePause();
      }
      return;
    }

    // Mute shortcut: M in WASD Modern (so V is Retreat), V in Classic Arrows
    if ((scheme === 'wasd' && e.code === 'KeyM') || (scheme === 'classic' && e.code === 'KeyV')) {
      this.toggleMute();
      return;
    }

    if (this.screen !== 'playing' || this.modalPaused) return;

    this.keysHeld.add(e.code);

    // Weapon swap (always 1 / 2 / 3 in both control schemes)
    if (e.code === 'Digit1') {
      this.selectWeapon('sword');
      return;
    }
    if (e.code === 'Digit2') {
      this.selectWeapon('bow');
      return;
    }
    if (e.code === 'Digit3') {
      this.selectWeapon('staff');
      return;
    }

    if (scheme === 'wasd') {
      // WASD MODERN SCHEME:
      // WASD/Arrows Move · Space/Shift Dash · Q Special · R Commander · E Interact/Confirm · B Foundation · N Night · J Attack · Z/X/C/V Escort
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.dashQueued = true;
      } else if (e.code === 'KeyQ') {
        this.specialQueued = true;
      } else if (e.code === 'KeyR') {
        this.triggerCommanderSkill();
      } else if (e.code === 'KeyE') {
        if (this.placingFoundation) {
          this.tryCommitFoundationPlacement();
        } else {
          this.handleInteract();
        }
      } else if (e.code === 'KeyB') {
        this.togglePlacementMode();
      } else if (e.code === 'KeyN') {
        this.triggerStartNight();
      } else if (e.code === 'KeyJ') {
        this.attackQueued = true;
      } else if (e.code === 'KeyZ') {
        this.setSquadOrder('follow');
      } else if (e.code === 'KeyX') {
        this.setSquadOrder('charge');
      } else if (e.code === 'KeyC') {
        this.setSquadOrder('hold');
      } else if (e.code === 'KeyV') {
        this.setSquadOrder('retreat');
      }
      return;
    }

    // CLASSIC ARROWS SCHEME:
    // Arrows Move · A Attack · S/Space Special · D Dash · F Commander · Q/W Foundation · C Interact · K Night · E/X/H/J Escort
    if (e.code === 'KeyA') {
      this.attackQueued = true;
    } else if (e.code === 'KeyS' || e.code === 'Space') {
      this.specialQueued = true;
    } else if (e.code === 'KeyF') {
      this.triggerCommanderSkill();
    } else if (e.code === 'KeyD') {
      this.dashQueued = true;
    } else if (e.code === 'KeyQ') {
      this.togglePlacementMode();
    } else if (e.code === 'KeyW') {
      if (this.placingFoundation) {
        this.tryCommitFoundationPlacement();
      }
    } else if (e.code === 'KeyC') {
      this.handleInteract();
    } else if (e.code === 'KeyK') {
      this.triggerStartNight();
    } else if (e.code === 'KeyE') {
      this.setSquadOrder('follow');
    } else if (e.code === 'KeyX') {
      this.setSquadOrder('charge');
    } else if (e.code === 'KeyH') {
      this.setSquadOrder('hold');
    } else if (e.code === 'KeyJ') {
      this.setSquadOrder('retreat');
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') {
      this.audio.unlock();
    }
    if (this.screen !== 'playing' || this.sailing) return;
    this.updatePointerRay(e.clientX, e.clientY);

    // Touch screen: drag on canvas orbits camera smoothly; short tap selects foundations or commits placement!
    if (e.pointerType === 'touch') {
      if (this.placingFoundation) {
        this.updatePlacementPreview(this.aimWorldPos.x, this.aimWorldPos.z);
        return;
      }
      if (this.touchOrbitPointerId === null) {
        this.touchOrbitPointerId = e.pointerId;
        this.touchOrbitLastX = e.clientX;
        this.touchOrbitStartX = e.clientX;
        this.touchOrbitStartY = e.clientY;
      }
      return;
    }

    if (e.button === 0) {
      // If placing a foundation, left click commits placement!
      if (this.placingFoundation) {
        this.updatePlacementPreview(this.aimWorldPos.x, this.aimWorldPos.z);
        this.tryCommitFoundationPlacement();
        return;
      }

      // Check if player clicked on a 3D building foundation or castle on Main Island
      if (this.location.kind === 'main') {
        const hits = this.raycaster.intersectObjects(this.buildings.clickProxies, false);
        if (hits.length > 0) {
          const fid = hits[0].object.userData.foundationId as string | undefined;
          if (fid) {
            this.selectFoundation(this.selectedFoundationId === fid ? null : fid);
            return;
          }
        }
      }

      if (this.selectedFoundationId) {
        this.selectFoundation(null);
      }
      if (this.boatMenuOpen) {
        this.boatMenuOpen = false;
        this.emitHud();
      }
      this.attackQueued = true;
      this.attackHeld = true;
    } else if (e.button === 2) {
      this.rightDragging = true;
      this.rightDownX = e.clientX;
      this.rightDownY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.screen !== 'playing') return;

    if (e.pointerType === 'touch') {
      if (this.placingFoundation) {
        this.updatePointerRay(e.clientX, e.clientY);
        this.updatePlacementPreview(this.aimWorldPos.x, this.aimWorldPos.z);
        return;
      }
      if (this.touchOrbitPointerId === e.pointerId) {
        const dx = e.clientX - this.touchOrbitLastX;
        this.touchOrbitLastX = e.clientX;
        this.camYaw -= dx * 0.008;
      }
      return;
    }

    this.updatePointerRay(e.clientX, e.clientY);

    if (this.placingFoundation) {
      this.updatePlacementPreview(this.aimWorldPos.x, this.aimWorldPos.z);
    }

    if (this.rightDragging) {
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.camYaw -= dx * 0.0075;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      if (this.touchOrbitPointerId === e.pointerId) {
        const moved = Math.hypot(e.clientX - this.touchOrbitStartX, e.clientY - this.touchOrbitStartY);
        this.touchOrbitPointerId = null;
        if (moved < 12 && this.screen === 'playing' && !this.sailing) {
          this.updatePointerRay(e.clientX, e.clientY);
          if (this.location.kind === 'main') {
            const hits = this.raycaster.intersectObjects(this.buildings.clickProxies, false);
            if (hits.length > 0) {
              const fid = hits[0].object.userData.foundationId as string | undefined;
              if (fid) {
                this.selectFoundation(this.selectedFoundationId === fid ? null : fid);
                return;
              }
            }
          }
          if (this.selectedFoundationId) this.selectFoundation(null);
        }
      }
      return;
    }

    if (e.button === 0) {
      this.attackHeld = false;
    } else if (e.button === 2) {
      if (this.rightDragging) {
        const moved = Math.hypot(e.clientX - this.rightDownX, e.clientY - this.rightDownY);
        if (moved < 8 && this.screen === 'playing') {
          if (this.placingFoundation) {
            // Right click cancels foundation placement cleanly
            this.placingFoundation = false;
            this.placementGhost.group.visible = false;
            this.emitHud();
          } else {
            // Short right click fires Weapon Special Ability!
            this.specialQueued = true;
          }
        }
      }
      this.rightDragging = false;
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.screen !== 'playing') return;
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + e.deltaY * 0.015, 18, 64);
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (this.screen !== 'playing') return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      this.pinchStartDist = Math.hypot(dx, dy);
      this.pinchStartCamDist = this.camDistance;
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (this.screen !== 'playing' || e.touches.length !== 2 || this.pinchStartDist === null) return;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const currentDist = Math.hypot(dx, dy);
    if (currentDist > 10 && this.pinchStartDist > 10) {
      const ratio = this.pinchStartDist / currentDist;
      this.camDistance = THREE.MathUtils.clamp(this.pinchStartCamDist * ratio, 18, 52);
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    if (e.touches.length < 2) {
      this.pinchStartDist = null;
    }
  };

  private onResize = (): void => {
    const rect = this.container.getBoundingClientRect();
    const vv = window.visualViewport;
    this.viewportW = Math.max(300, Math.round(rect.width || vv?.width || window.innerWidth));
    this.viewportH = Math.max(240, Math.round(rect.height || vv?.height || window.innerHeight));
    this.camera.fov = this.getResponsiveFov(this.viewportW, this.viewportH);
    this.camera.aspect = this.viewportW / this.viewportH;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.viewportW, this.viewportH);
  };

  private onBlur = (): void => {
    this.keysHeld.clear();
    this.attackHeld = false;
    this.rightDragging = false;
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
      this.keysHeld.clear();
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
      this.virtualAttackHeld = false;
      this.attackHeld = false;
      this.rightDragging = false;
      this.touchOrbitPointerId = null;
      this.pinchStartDist = null;
    } else {
      this.audio.resumeIfUnlocked();
    }
  };

  private onBeforeUnload = (): void => {
    this.persistActiveRun();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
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

    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('touchstart', this.onTouchStart, { passive: true });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: true });
    dom.addEventListener('touchend', this.onTouchEnd, { passive: true });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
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

    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('touchstart', this.onTouchStart);
    dom.removeEventListener('touchmove', this.onTouchMove);
    dom.removeEventListener('touchend', this.onTouchEnd);

    this.world?.dispose();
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
