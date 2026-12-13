import * as THREE from 'three';
import type { BuildingSystem } from './BuildingSystem';
import { BIOMES, DANGER_RING_RADII, MISSIONS } from './config';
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
  WorldZoneLocation,
} from './types';
import type { WorldGenerator } from './WorldGenerator';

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
    };
  }

  const slot = buildings.getFoundationById(selectedFoundationId);
  if (!slot) return null;
  return {
    id: slot.id,
    isCastle: false,
    buildingType: slot.buildingType,
    level: slot.level,
    hp: Math.round(slot.hp),
    maxHp: slot.maxHp,
    ...projectToScreen(slot.pos, 2.2, camera, viewportW, viewportH),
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
  locationKey: string;
  night: number;
  world: WorldView;
  enemies: EnemiesView;
  buildings: Pick<BuildingSystem, 'foundations' | 'castleLevel' | 'getNearestFoundation'>;
}

// Texto de la acción disponible cerca del héroe (abrir cofre, entrar a cueva, zarpar, construir...).
export function getNearbyInteractHint(ctx: InteractHintContext): string | null {
  const { heroPos, location, locationKey, world, buildings } = ctx;
  if (ctx.screen !== 'playing' || !ctx.heroAlive || ctx.isSailing) return null;

  const kl = getControlKeyLabels(ctx.controlScheme);
  const ik = kl.interact;

  if (ctx.placingFoundation) {
    const cost = getFoundationCost(ctx.difficulty, buildings.foundations.length);
    return ctx.placementValid
      ? `[${kl.moveShort}] Mover · [${kl.confirmFoundation}] Colocar Cimiento (${cost} Oro) · [${kl.foundation}] Cancelar`
      : `No válido: ${ctx.placementReason ?? 'Terreno bloqueado'} · [${kl.moveShort}] Mover · [${kl.foundation}] Cancelar`;
  }

  for (const c of world.chests) {
    const openRadius = c.tier === 'boss' ? 5.2 : 4.5;
    if (!c.opened && c.locationKey === locationKey && Math.hypot(heroPos.x - c.pos.x, heroPos.z - c.pos.z) <= openRadius) {
      const remainingGuards = countRemainingChestGuardians(c.pos, c.tier, locationKey, ctx.enemies.enemies);
      if (remainingGuards > 0) {
        return `🔒 Cofre sellado — Derrota a ${remainingGuards === 1 ? '1 guardián' : `${remainingGuards} guardianes`} para abrirlo`;
      }
      const tag = c.tier === 'boss' ? 'COFRE DE JEFE' : 'Cofre';
      return `[${ik}] Abrir ${tag}: ${c.label}`;
    }
  }

  if (location.kind === 'cave') {
    const cave = world.getCaveById(location.caveId);
    if (cave && Math.hypot(heroPos.x - cave.exitPortalPos.x, heroPos.z - cave.exitPortalPos.z) <= 5.5) {
      return `[${ik}] Salir de la Caverna a la superficie`;
    }
    return null;
  }

  for (const cave of world.caves) {
    if (cave.parentLocation !== locationKey) continue;
    if (Math.hypot(heroPos.x - cave.entrancePos.x, heroPos.z - cave.entrancePos.z) <= 6.2) {
      if (ctx.night < cave.layout.unlockNight) {
        return `${cave.layout.name} (Se desbloquea en Noche ${cave.layout.unlockNight})`;
      }
      return `[${ik}] Entrar a ${cave.layout.name} (${cave.layout.difficultyLabel})`;
    }
  }

  if (location.kind === 'island') {
    const isl = world.getBoatIslandById(location.islandId);
    if (isl && Math.hypot(heroPos.x - isl.dockPos.x, heroPos.z - isl.dockPos.z) <= 6.8) {
      return `[${ik}] Subir al Barco (Volver o cambiar isla)`;
    }
    return null;
  }

  if (Math.hypot(heroPos.x - world.mainDockPos.x, heroPos.z - world.mainDockPos.z) <= 7.0) {
    return `[${ik}] Puerto del Alba — Zarpar en Barco`;
  }

  const near = buildings.getNearestFoundation(heroPos, 5.5);
  if (near === 'castle') {
    return buildings.castleLevel < 3 ? `[${ik}] Mejorar Castillo` : null;
  }
  if (near) {
    if (!near.buildingType) return `[${ik}] Abrir menú de Construcción`;
    if (near.level < 3) return `[${ik}] Mejorar edificio (Nv.${near.level})`;
  }
  return null;
}

// Estado de cada misión para el panel de misiones.
export function buildMissionSnapshot(
  completedMissionIds: ReadonlySet<string>,
  night: number,
  world: Pick<WorldView, 'chests'>,
  enemies: Pick<EnemiesView, 'getLivingCountInLocation'>,
): MissionProgressItem[] {
  return MISSIONS.map((m) => {
    const completed = completedMissionIds.has(m.id);
    const unlocked = night >= m.unlockNight;

    let progressText = '';
    if (completed) {
      progressText = 'Completada y recompensada';
    } else if (!unlocked) {
      progressText = `Se desbloquea en Noche ${m.unlockNight}`;
    } else if (m.targetKind === 'chest' || m.targetKind === 'camp_clear') {
      progressText = 'Pendiente: Abre el cofre custodiado';
    } else {
      const chests = world.chests.filter((c) => c.locationKey === m.targetId);
      const opened = chests.filter((c) => c.opened).length;
      const enemiesLeft = enemies.getLivingCountInLocation(m.targetId);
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

// Destinos del menú del barco: la isla principal y las islas remotas con sus cofres restantes.
export function buildBoatOptions(
  biomeId: BiomeId,
  night: number,
  world: Pick<WorldView, 'boatIslands' | 'chests'>,
): BoatTravelOption[] {
  const opts: BoatTravelOption[] = [
    {
      id: 'main',
      name: `${BIOMES[biomeId].name} (Castillo)`,
      difficultyLabel: 'Base',
      description: 'Regresa al bastión principal para fortificar antes de la noche.',
      unlockNight: 1,
      unlocked: true,
      isHome: true,
    },
  ];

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
}

// Puntos del minimapa según la ubicación actual: isla principal, cueva o isla remota.
export function buildMinimapSnapshot(ctx: MinimapContext): MinimapSnapshot {
  const { location, locationKey, world, buildings } = ctx;
  const biome = BIOMES[ctx.biomeId];
  const entities: MinimapEntity[] = [];

  let centerX = 0;
  let centerZ = 0;
  let radius = biome.islandRadius;

  if (location.kind === 'cave') {
    const cave = world.getCaveById(location.caveId);
    radius = cave ? cave.layout.roomRadius + 2 : 36;
    if (cave) {
      entities.push({ x: cave.exitPortalPos.x, z: cave.exitPortalPos.z, kind: 'cave' });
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
          entities.push({ x: c.entrancePos.x, z: c.entrancePos.z, kind: 'cave' });
        }
      }
    }
  } else {
    entities.push({ x: 0, z: 0, kind: 'castle' });
    entities.push({ x: world.mainDockPos.x, z: world.mainDockPos.z, kind: 'dock' });
    for (const c of world.caves) {
      if (c.parentLocation === 'main') {
        entities.push({ x: c.entrancePos.x, z: c.entrancePos.z, kind: 'cave' });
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
    for (const p of world.portals) {
      entities.push({ x: p.pos.x, z: p.pos.z, kind: 'portal' });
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
    if (!e.alive || e.locationKey !== locationKey) continue;
    entities.push({ x: e.pos.x, z: e.pos.z, kind: e.isBoss ? 'boss' : 'enemy' });
  }

  const activePaths =
    location.kind === 'main' ? world.portals.filter((p) => p.pathGroup.visible).map((p) => p.waypoints) : [];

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
        ? [DANGER_RING_RADII.safeEnd, DANGER_RING_RADII.frontierEnd, DANGER_RING_RADII.wildsEnd]
        : undefined,
    holdFlag: buildings.getHoldFlagPosition(locationKey),
  };
}
