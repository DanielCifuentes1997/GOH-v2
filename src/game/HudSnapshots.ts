import * as THREE from 'three';
import type { BuildingSystem } from './BuildingSystem';
import { BIOMES, BUILDINGS, getBiomeMapLayout, getDangerRings, getMissions } from './config';
import { getWorldShape } from './maps';
import { chamberOutline } from './maps/caveSystem';
import { coastOutline } from './maps/worldShape';
import { FORTRESS_ARCHERS } from './FortressArchers';
import { missionSteps } from './Campaign';
import type { EnemyManager } from './EnemyManager';
import { countRemainingChestGuardians, getControlKeyLabels, getFoundationCost } from './rules';
import type {
  BiomeId,
  BoatTravelOption,
  ControlScheme,
  DifficultyId,
  GameScreenState,
  MinimapEntity,
  MinimapSnapshot,
  MissionProgressItem,
  SelectedFoundationInfo,
  Vec2,
  WorldZoneLocation,
} from './types';
import type { WorldGenerator } from './WorldGenerator';
import { findInteractTarget, getLocationKey } from './WorldLocation';

// Radio visible del minimapa en un mapa con forma propia (sigue al héroe).
export const SHAPED_MINIMAP_VIEW_RADIUS = 150;
// Radio visible dentro de una cueva de varias salas.
export const CAVE_MINIMAP_VIEW_RADIUS = 70;

const caveMapCache = new Map<string, NonNullable<MinimapSnapshot['caveMap']>>();

interface ShapedMinimapStatic {
  coast: Vec2[];
  fortress?: MinimapSnapshot['fortress'];
  waterways?: MinimapSnapshot['waterways'];
  bridges?: MinimapSnapshot['bridges'];
  lavaways?: MinimapSnapshot['lavaways'];
  lavaLake?: MinimapSnapshot['lavaLake'];
}
const shapedMinimapCache = new Map<BiomeId, ShapedMinimapStatic | null>();

function getShapedMinimapStatic(biomeId: BiomeId): ShapedMinimapStatic | null {
  if (!shapedMinimapCache.has(biomeId)) {
    const shape = getWorldShape(biomeId);
    if (!shape) {
      shapedMinimapCache.set(biomeId, null);
    } else {
      const f = getBiomeMapLayout(biomeId).fortress;
      shapedMinimapCache.set(biomeId, {
        coast: coastOutline(shape, 96),
        fortress: f ? { name: f.name, x: f.pos.x, z: f.pos.z, width: f.width, depth: f.depth, archerRange: FORTRESS_ARCHERS.range } : undefined,
        waterways: shape.channels,
        bridges: shape.bridges?.map((b) => ({ a: b.a, b: b.b, width: b.width })),
        lavaways: shape.lavaRivers,
        lavaLake: shape.volcano?.lavaLake,
      });
    }
  }
  return shapedMinimapCache.get(biomeId) ?? null;
}

type WorldView = Pick<
  WorldGenerator,
  | 'chests'
  | 'caves'
  | 'boatIslands'
  | 'portals'
  | 'resourceNodes'
  | 'mainDockPos'
  | 'getCaveById'
  | 'getBoatIslandById'
>;
type EnemiesView = Pick<EnemyManager, 'enemies' | 'getLivingCountInLocation'>;

const _projVec = new THREE.Vector3();

function projectToScreen(
  worldPos: THREE.Vector3,
  heightOffset: number,
  camera: THREE.Camera,
  viewportW: number,
  viewportH: number,
): { screenX: number; screenY: number } {
  _projVec.copy(worldPos).add(new THREE.Vector3(0, heightOffset, 0)).project(camera);
  return {
    screenX: Math.round(((_projVec.x + 1) * 0.5) * viewportW),
    screenY: Math.round(((-_projVec.y + 1) * 0.5) * viewportH),
  };
}

// Datos del panel del castillo o del cimiento seleccionado, con su posición en pantalla.
export function buildSelectedFoundationInfo(
  selectedFoundationId: string | null,
  locationKind: WorldZoneLocation['kind'],
  buildings: Pick<BuildingSystem, 'castlePos' | 'castleLevel' | 'castleHp' | 'castleMaxHp' | 'getFoundationById'>,
  camera: THREE.Camera,
  viewportW: number,
  viewportH: number,
): SelectedFoundationInfo | null {
  if (!selectedFoundationId || locationKind !== 'main') return null;

  if (selectedFoundationId === 'castle') {
    return {
      id: 'castle',
      isCastle: true,
      buildingType: null,
      level: buildings.castleLevel,
      hp: Math.round(buildings.castleHp),
      maxHp: buildings.castleMaxHp,
      ...projectToScreen(buildings.castlePos, 4.5, camera, viewportW, viewportH),
      troops: null,
    };
  }

  const slot = buildings.getFoundationById(selectedFoundationId);
  if (!slot) return null;
  const levelStats = slot.buildingType && slot.level > 0 ? BUILDINGS[slot.buildingType].levels[slot.level - 1] : null;
  const roster = levelStats?.unitRoster
    ? levelStats.unitRoster.reduce((acc, r) => acc + r.count, 0)
    : (levelStats?.soldierCount ?? 0);
  return {
    id: slot.id,
    isCastle: false,
    buildingType: slot.buildingType,
    level: slot.level,
    hp: Math.round(slot.hp),
    maxHp: slot.maxHp,
    ...projectToScreen(slot.pos, 2.2, camera, viewportW, viewportH),
    troops: roster > 0 ? { alive: slot.soldiers.filter((s) => s.alive).length, roster } : null,
  };
}

export interface InteractHintContext {
  screen: GameScreenState;
  heroAlive: boolean;
  isSailing: boolean;
  controlScheme: ControlScheme;
  placingFoundation: boolean;
  placementValid: boolean;
  placementReason: string | null;
  difficulty: DifficultyId;
  heroPos: THREE.Vector3;
  location: WorldZoneLocation;
  night: number;
  world: WorldView;
  enemies: EnemiesView;
  buildings: Pick<BuildingSystem, 'foundations' | 'castleLevel' | 'getNearestFoundation' | 'wall'>;
  // Cráter: se planea a las islas y se vuelve por el Portal del Culto.
  glideTravel?: boolean;
  // Día en que se podrá abrir el cofre de una misión futura.
  chestSealedUntil?: (chestId: string) => number | null;
}

// Texto de la acción disponible cerca del héroe (abrir cofre, entrar a cueva, zarpar, construir...).
export function getNearbyInteractHint(ctx: InteractHintContext): string | null {
  if (ctx.screen !== 'playing' || !ctx.heroAlive || ctx.isSailing) return null;

  const kl = getControlKeyLabels(ctx.controlScheme);
  const ik = kl.interact;

  if (ctx.placingFoundation) {
    const cost = getFoundationCost(ctx.difficulty, ctx.buildings.foundations.length);
    return ctx.placementValid
      ? `[${kl.moveShort}] Mover · [${kl.confirmFoundation}] Colocar Cimiento (${cost} Oro) · [${kl.foundation}] Cancelar`
      : `No válido: ${ctx.placementReason ?? 'Terreno bloqueado'} · [${kl.moveShort}] Mover · [${kl.foundation}] Cancelar`;
  }

  const target = findInteractTarget({
    heroPos: ctx.heroPos,
    location: ctx.location,
    world: ctx.world,
    buildings: ctx.buildings,
    foundationRadius: 5.5,
    wallSegments: ctx.buildings.wall.segments,
  });
  if (!target) return null;

  switch (target.kind) {
    case 'chest': {
      const c = target.chest;
      const sealedUntil = ctx.chestSealedUntil?.(c.id) ?? null;
      if (sealedUntil !== null) return `🔒 Cofre sellado — Es la misión del Día ${sealedUntil}`;
      const remainingGuards = countRemainingChestGuardians(c.pos, c.tier, getLocationKey(ctx.location), ctx.enemies.enemies);
      if (remainingGuards > 0) {
        return `🔒 Cofre sellado — Derrota a ${remainingGuards === 1 ? '1 guardián' : `${remainingGuards} guardianes`} para abrirlo`;
      }
      const tag = c.tier === 'boss' ? 'COFRE DE JEFE' : 'Cofre';
      return `[${ik}] Abrir ${tag}: ${c.label}`;
    }
    case 'caveExit':
      return `[${ik}] Salir de la Caverna a la superficie`;
    case 'caveEntrance': {
      const layout = target.cave.layout;
      if (ctx.night < layout.unlockNight) {
        return `${layout.name} (Se desbloquea el Día ${layout.unlockNight})`;
      }
      return `[${ik}] Entrar a ${layout.name} (${layout.difficultyLabel})`;
    }
    case 'islandDock':
      return ctx.glideTravel
        ? `[${ik}] Portal del Culto — Volver junto al castillo`
        : `[${ik}] Subir al Barco (Volver o cambiar isla)`;
    case 'mainDock':
      return ctx.glideTravel ? `[${ik}] Saliente del Planeador — Planear a las islas` : `[${ik}] Puerto del Alba — Zarpar en Barco`;
    case 'castle':
      return ctx.buildings.castleLevel < 3 ? `[${ik}] Mejorar Castillo` : null;
    case 'foundation':
      if (!target.slot.buildingType) return `[${ik}] Abrir menú de Construcción`;
      if (target.slot.level < 3) return `[${ik}] Mejorar edificio (Nv.${target.slot.level})`;
      return null;
    case 'wall':
      return `[${ik}] Opciones de la muralla`;
  }
}

// Estado de cada misión para el panel de misiones.
export function buildMissionSnapshot(
  biomeId: BiomeId,
  completedMissionIds: ReadonlySet<string>,
  night: number,
  reached: ReadonlySet<string>,
  glide: boolean,
  world: Pick<WorldView, 'chests'>,
  enemies: Pick<EnemiesView, 'getLivingCountInLocation' | 'enemies'>,
): MissionProgressItem[] {
  return getMissions(biomeId).map((m) => {
    const completed = completedMissionIds.has(m.id);
    const single = m.targetKind === 'chest' || m.targetKind === 'camp_clear';
    const chests = world.chests.filter((c) => (single ? c.id === m.targetId : c.locationKey === m.targetId));
    const guardiansLeft = !single
      ? enemies.getLivingCountInLocation(m.targetId)
      : chests[0]
        ? countRemainingChestGuardians(chests[0].pos, chests[0].tier, chests[0].locationKey, enemies.enemies)
        : 0;

    return {
      id: m.id,
      title: m.title,
      description: m.description,
      locationLabel: m.locationLabel,
      unlockNight: m.unlockNight,
      unlocked: night >= m.unlockNight,
      completed,
      steps: missionSteps(m, glide, {
        completed,
        reached: reached.has(m.id),
        guardiansLeft,
        chestsOpened: chests.filter((c) => c.opened).length,
        chestsTotal: chests.length,
      }),
      rewardGold: m.rewardGold,
      rewardCrowns: m.rewardCrowns,
    };
  });
}

// Destinos del menú del barco: la isla principal y las islas remotas con sus cofres restantes.
// Con planeador, desde una isla solo se ofrece volver por el portal.
export function buildBoatOptions(
  biomeId: BiomeId,
  night: number,
  world: Pick<WorldView, 'boatIslands' | 'chests'>,
  onIsland = false,
): BoatTravelOption[] {
  const glide = !!getBiomeMapLayout(biomeId).glide;
  const opts: BoatTravelOption[] = [
    {
      id: 'main',
      name: `${BIOMES[biomeId].name} (Castillo)`,
      difficultyLabel: 'Base',
      description: glide
        ? 'El Portal del Culto te deja junto al castillo, con tu escuadrón.'
        : 'Regresa al bastión principal para fortificar antes de la batalla.',
      unlockNight: 1,
      unlocked: true,
      isHome: true,
    },
  ];
  if (glide && onIsland) return opts;

  for (const isl of world.boatIslands) {
    const chestsLeft = world.chests.filter((c) => c.locationKey === isl.layout.id && !c.opened).length;
    opts.push({
      id: isl.layout.id,
      name: isl.layout.name,
      difficultyLabel: isl.layout.difficultyLabel,
      description: `${isl.layout.description} (Cofres restantes: ${chestsLeft})`,
      unlockNight: isl.layout.unlockNight,
      unlocked: night >= isl.layout.unlockNight,
      isHome: false,
    });
  }
  return opts;
}

export interface MinimapContext {
  biomeId: BiomeId;
  location: WorldZoneLocation;
  locationKey: string;
  locationLabel: string;
  heroPos: THREE.Vector3;
  heroYaw: number;
  world: WorldView;
  enemies: Pick<EnemiesView, 'enemies'>;
  buildings: Pick<BuildingSystem, 'foundations' | 'getAllAliveSoldiers' | 'getHoldFlagPosition'>;
  missionTarget?: Vec2 | null;
  // Mapa completo: muestra todo el lugar en vez de la zona alrededor del héroe.
  full?: boolean;
}

function boundsOf(points: Vec2[]): { x: number; z: number; radius: number } {
  const xs = points.map((p) => p.x);
  const zs = points.map((p) => p.z);
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, radius: Math.max(maxX - minX, maxZ - minZ) / 2 };
}

// Puntos del minimapa según la ubicación actual: isla principal, cueva o isla remota.
export function buildMinimapSnapshot(ctx: MinimapContext): MinimapSnapshot {
  const { location, locationKey, world, buildings } = ctx;
  const biome = BIOMES[ctx.biomeId];
  const entities: MinimapEntity[] = [];

  let centerX = 0;
  let centerZ = 0;
  let radius = biome.islandRadius;
  let caveMap: MinimapSnapshot['caveMap'];
  const shaped = location.kind === 'main' ? getShapedMinimapStatic(ctx.biomeId) : null;
  if (shaped) {
    centerX = ctx.heroPos.x;
    centerZ = ctx.heroPos.z;
    radius = SHAPED_MINIMAP_VIEW_RADIUS;
    if (ctx.full) {
      ({ x: centerX, z: centerZ, radius } = boundsOf(shaped.coast));
    }
  }

  if (location.kind === 'cave') {
    const cave = world.getCaveById(location.caveId);
    radius = cave ? cave.layout.roomRadius + 2 : 36;
    if (cave) {
      entities.push({ x: cave.exitPortalPos.x, z: cave.exitPortalPos.z, kind: 'cave' });
      for (const e of cave.extraExits ?? []) entities.push({ x: e.pos.x, z: e.pos.z, kind: 'cave' });
    }
    const sys = cave?.layout.system;
    if (cave && sys) {
      centerX = ctx.heroPos.x;
      centerZ = ctx.heroPos.z;
      radius = CAVE_MINIMAP_VIEW_RADIUS;
      if (!caveMapCache.has(cave.layout.id)) {
        caveMapCache.set(cave.layout.id, {
          chambers: sys.chambers.map((ch) => chamberOutline(ch, 40)),
          tunnels: sys.tunnels,
        });
      }
      caveMap = caveMapCache.get(cave.layout.id);
      if (ctx.full && caveMap) {
        ({ x: centerX, z: centerZ, radius } = boundsOf([
          ...caveMap.chambers.flat(),
          ...caveMap.tunnels.flatMap((t) => t.pts),
        ]));
      }
    }
  } else if (location.kind === 'island') {
    const isl = world.getBoatIslandById(location.islandId);
    if (isl) {
      centerX = isl.layout.center.x;
      centerZ = isl.layout.center.z;
      radius = isl.layout.radius + 4;
      entities.push({ x: isl.dockPos.x, z: isl.dockPos.z, kind: 'dock' });
      for (const c of world.caves) {
        if (c.parentLocation === isl.layout.id) {
          entities.push({ x: c.entrancePos.x, z: c.entrancePos.z, kind: 'cave', label: c.layout.name });
        }
      }
    }
  } else {
    entities.push({ x: 0, z: 0, kind: 'castle', label: 'Tu castillo' });
    entities.push({
      x: world.mainDockPos.x,
      z: world.mainDockPos.z,
      kind: 'dock',
      label: ctx.biomeId === 'crater' ? 'Saliente' : 'Muelle',
    });
    for (const c of world.caves) {
      if (c.parentLocation === 'main') {
        entities.push({ x: c.entrancePos.x, z: c.entrancePos.z, kind: 'cave', label: c.layout.name });
      }
    }
    for (const f of buildings.foundations) {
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
    // Con fortaleza no hay portales: sus puertas se ven como parte de la fortaleza.
    if (!shaped?.fortress) {
      for (const p of world.portals) {
        entities.push({ x: p.pos.x, z: p.pos.z, kind: 'portal' });
      }
    }
  }

  entities.push({ x: ctx.heroPos.x, z: ctx.heroPos.z, kind: 'hero' });

  for (const s of buildings.getAllAliveSoldiers()) {
    if (s.locationKey === locationKey) {
      entities.push({ x: s.pos.x, z: s.pos.z, kind: 'soldier' });
    }
  }

  for (const c of world.chests) {
    if (!c.opened && c.locationKey === locationKey) {
      entities.push({ x: c.pos.x, z: c.pos.z, kind: c.tier === 'boss' ? 'boss_chest' : 'chest' });
    }
  }

  for (const r of world.resourceNodes) {
    if (r.hitsLeft > 0 && r.locationKey === locationKey) entities.push({ x: r.pos.x, z: r.pos.z, kind: 'resource' });
  }

  for (const e of ctx.enemies.enemies) {
    if (!e.alive || e.structure || e.locationKey !== locationKey) continue;
    entities.push({ x: e.pos.x, z: e.pos.z, kind: e.isBoss ? 'boss' : 'enemy' });
  }

  const activePaths =
    location.kind === 'main'
      ? world.portals
          .filter((p) => p.pathGroup.visible)
          .map((p) => (shaped ? [{ x: p.pos.x, z: p.pos.z }, ...p.waypoints] : p.waypoints))
      : [];
  const rings = getDangerRings(ctx.biomeId);

  return {
    islandRadius: radius,
    centerX,
    centerZ,
    locationKind: location.kind,
    locationLabel: ctx.locationLabel,
    biomeId: ctx.biomeId,
    heroYaw: ctx.heroYaw,
    entities,
    activePaths,
    dangerRings:
      location.kind === 'main'
        ? [rings.safeEnd, rings.frontierEnd, rings.wildsEnd]
        : undefined,
    holdFlag: buildings.getHoldFlagPosition(locationKey),
    missionTarget: location.kind === 'main' ? (ctx.missionTarget ?? null) : null,
    coast: shaped?.coast,
    fortress: shaped?.fortress,
    waterways: location.kind === 'main' ? shaped?.waterways : undefined,
    bridges: location.kind === 'main' ? shaped?.bridges : undefined,
    lavaways: location.kind === 'main' ? shaped?.lavaways : undefined,
    lavaLake: location.kind === 'main' ? shaped?.lavaLake : undefined,
    caveMap,
  };
}
