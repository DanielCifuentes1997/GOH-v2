// ============================================================================
// BASTIÓN DEL ALBA — Pure Game Rules, Free Placement Validator, Terrain,
// Every-3-Days Chest Respawn Math, Army Progression & Wave Math
// Fully decoupled from Three.js/DOM so it is unit-tested via node:test
// ============================================================================

import {
  ALLY_UNITS,
  BIOMES,
  BUILDINGS,
  CASTLE_LEVELS,
  DANGER_RING_RADII,
  DEFAULT_SAVE_DATA,
  DIFFICULTIES,
  ENEMIES,
  FACTIONS,
  FAST_MARCH_SPEED_MULT,
  PERMANENT_UPGRADES,
  WEAPONS,
  getBiomeMapLayout,
  getDangerRings,
} from './config';
import { getWorldShape } from './maps';
import { clampToShape, shapeGroundHeight, shapeRegionAt, type AmbushLake } from './maps/worldShape';
import {
  COMMANDER_ORDER,
  DAWN_EVENTS,
  LORD_UPGRADES,
  LORD_UPGRADE_ORDER,
  MAX_RELIC_SLOTS,
  RELICS,
  RELIC_ORDER,
} from './phase4Data';
import { distanceDangerMultiplier } from './maps/guardedLoot';
import type {
  AllyUnitType,
  BiomeId,
  BuildingType,
  CommanderId,
  ControlKeyLabels,
  ControlScheme,
  DangerZoneInfo,
  DangerZoneTier,
  DawnEventConfig,
  DifficultyId,
  EnemyDamageSource,
  EnemyType,
  FactionAdaptationInfo,
  IncomingWaveSummaryItem,
  LordUpgradeId,
  ObstacleCircle,
  Phase4RuntimeModifiers,
  RelicId,
  SaveData,
  SavedActiveRun,
  SavedWallState,
  SavedRunSummary,
  SquadOrder,
  TerrainRegionInfo,
  UpgradeId,
  Vec2,
  WaveDefinition,
  WaveGroup,
  WeaponId,
  WeatherId,
} from './types';

// ----------------------------------------------------------------------------
// 1. TERRAIN HEIGHT & ISLAND / CAVE / BOAT ISLAND COLLISION MATH
// ----------------------------------------------------------------------------

/**
 * Identifies the 3D geographic micro-region at (x, z) so terrain height, vertex
 * colors, vegetation, landmarks, and subtle swamp wading feel cohesive.
 */
export function getTerrainRegionAt(
  x: number,
  z: number,
  locationKind: 'main' | 'cave' | 'island',
  biomeId: BiomeId = 'emerald',
): TerrainRegionInfo {
  if (locationKind === 'cave') {
    return {
      id: 'cave',
      name: 'Caverna Profunda',
      accentColor: '#c084fc',
      moveSpeedMult: 1,
      description: 'Cámara subterránea con cofres difíciles y guardianes.',
    };
  }
  if (locationKind === 'island') {
    return {
      id: 'remote_island',
      name: 'Isla Remota',
      accentColor: '#38bdf8',
      moveSpeedMult: 1,
      description: 'Territorio lejano con colinas escarpadas, cuevas y botín épico.',
    };
  }

  const r = Math.hypot(x, z);
  if (r <= 40) {
    return {
      id: 'village',
      name: 'Pradera del Bastión',
      accentColor: '#86efac',
      moveSpeedMult: 1,
      description: 'Meseta edificable central alrededor de tu Castillo.',
    };
  }

  const shape = getWorldShape(biomeId);
  if (shape) {
    const reg = shapeRegionAt(shape, x, z);
    if (reg) {
      const style = SHAPE_REGION_STYLE[reg.id];
      return { ...style, id: reg.id, name: reg.name, description: reg.description ?? style.description };
    }
    return {
      id: 'ruins',
      name: shape.openLand?.name ?? 'Campiña del Reino',
      accentColor: '#fbbf24',
      moveSpeedMult: 1,
      description: shape.openLand?.description ?? 'Praderas y colinas entre el castillo, los bosques y la meseta enemiga.',
    };
  }

  return roundIslandRegionAt(x, z, biomeId);
}

// Regiones de la isla redonda de antes de los mapas propios.
export function roundIslandRegionAt(x: number, z: number, biomeId: BiomeId): TerrainRegionInfo {
  // North & Northwest: Highland Mountain Ridges
  if (z < -18 && x < 42) {
    return {
      id: 'mountains',
      name: biomeId === 'crater' ? 'Cumbres Volcánicas' : biomeId === 'fjord' ? 'Picos Glaciares' : 'Montañas del Norte',
      accentColor: '#cbd5e1',
      moveSpeedMult: 0.96,
      description: 'Laderas rocosas elevadas con riscos y senderos de montaña.',
    };
  }

  // Southwest: Murky Sunken Swamp Basin
  if (x < -16 && z > 16) {
    return {
      id: 'swamp',
      name: biomeId === 'crater' ? 'Ciénaga de Ceniza' : biomeId === 'fjord' ? 'Tundra Helada' : 'Pantano Sombrío',
      accentColor: '#5eead4',
      moveSpeedMult: 0.88,
      description: 'Cuenca pantanosa con aguas turbias, musgo y hongos luminosos.',
    };
  }

  // East & Southeast: Dense Ancient Forest Hills
  if (x >= 18 && z > -42) {
    return {
      id: 'forest',
      name: biomeId === 'crater' ? 'Bosque Calcinado' : biomeId === 'fjord' ? 'Pinar Nevado' : 'Bosque Antiguo',
      accentColor: '#4ade80',
      moveSpeedMult: 1,
      description: 'Colinas boscosas densas con árboles altos, troncos y claros.',
    };
  }

  return {
    id: 'ruins',
    name: 'Tierras de Ruinas',
    accentColor: '#fbbf24',
    moveSpeedMult: 1,
    description: 'Mesetas antiguas con arcos de piedra y campamentos hostiles.',
  };
}

const SHAPE_REGION_STYLE: Record<string, Omit<TerrainRegionInfo, 'id' | 'name'>> = {
  mountains: {
    accentColor: '#cbd5e1',
    moveSpeedMult: 0.96,
    description: 'Meseta de roca caliza con acantilados al mar; arriba espera la fortaleza enemiga.',
  },
  battlefield: {
    accentColor: '#fca5a5',
    moveSpeedMult: 1,
    description: 'Pradera abierta entre el castillo y la meseta: aquí se libran las grandes batallas.',
  },
  swamp: {
    accentColor: '#5eead4',
    moveSpeedMult: 0.88,
    description: 'Tierra baja donde se junta el agua de la meseta: aguas turbias, musgo y raíces.',
  },
  forest: {
    accentColor: '#4ade80',
    moveSpeedMult: 1,
    description: 'Árboles enormes de raíces profundas sobre suelo fértil.',
  },
  glacier: {
    accentColor: '#7dd3fc',
    moveSpeedMult: 1,
    description: 'Hielo azul que baja de los montes.',
  },
  ash: {
    accentColor: '#a8a29e',
    moveSpeedMult: 0.96,
    description: 'Tierra gris cubierta por la ceniza del volcán.',
  },
};

/**
 * Smooth spatial weight helper (0..1) for blending micro-region elevation without harsh cliffs.
 */
function smoothFactor(val: number, edge0: number, edge1: number): number {
  const t = Math.max(0, Math.min(1, (val - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

export const SWAMP_AMBUSH_LAKE = {
  x: -64,
  z: 54,
  outerRadius: 18,
  triggerRadius: 11.5,
  waterY: 0.96,
} as const;

// Lago de la emboscada del mapa; los biomas sin mapa propio usan el de siempre.
export function getAmbushLake(biomeId: BiomeId): AmbushLake {
  return getWorldShape(biomeId)?.ambushLake ?? SWAMP_AMBUSH_LAKE;
}

export interface SolidObstacleCircle {
  x: number;
  z: number;
  radius: number;
}

/**
 * Resolves solid circle collisions against world obstacles (trees, rocks, ruin pillars, chests)
 * with 2 relaxation passes so Hero, Enemies, and Soldiers slide naturally around props without clipping.
 */
export function resolveObstacleCollisions(
  x: number,
  z: number,
  actorRadius: number,
  obstacles: readonly SolidObstacleCircle[],
): Vec2 {
  let cx = x;
  let cz = z;
  const r = Math.max(0.25, actorRadius);

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      const minDist = obs.radius + r;
      const dx = cx - obs.x;
      const dz = cz - obs.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        if (dist < 0.0001) {
          cx = obs.x + minDist;
        } else {
          const push = (minDist - dist) / dist;
          cx += dx * push;
          cz += dz * push;
        }
      }
    }
  }

  return { x: cx, z: cz };
}

/**
 * Returns true when the Hero wades into the central depths of the Southwest Swamp Lake,
 * triggering the aquatic monster ambush.
 */
export function isInsideSwampLakeAmbush(
  x: number,
  z: number,
  locationKind: 'main' | 'cave' | 'island',
  biomeId: BiomeId,
): boolean {
  if (locationKind !== 'main') return false;
  const lake = getAmbushLake(biomeId);
  return Math.hypot(x - lake.x, z - lake.z) <= lake.triggerRadius;
}

/**
 * Deterministic procedural ground height function for the massive main island.
 * - Central village buildable meadow (r <= 36) stays flat at y = 1.6.
 * - North/NW rises smoothly up a real walkable Mountain Plateau (y = 6.2m–8.4m)
 *   where the northern cave, ravine camp, and dark citadel sit high above the valley.
 * - Southwest dips into a sunken Swamp Basin (~0.70m) with a wadeable Ambush Lake bed (~0.42m).
 * - East/SE rolls with Ancient Forest hills (~1.5m–3.2m), keeping main road corridors traversable.
 */
export function groundHeightAt(x: number, z: number, biomeId: BiomeId): number {
  const shape = getWorldShape(biomeId);
  return shape ? shapeGroundHeight(shape, x, z) : roundIslandGroundHeight(x, z, biomeId);
}

// Isla redonda de antes de los mapas propios (ningún bioma la usa hoy; queda probada por si se vuelve a usar).
export function roundIslandGroundHeight(x: number, z: number, biomeId: BiomeId): number {
  const biome = BIOMES[biomeId];
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x);

  const coastNoise =
    Math.sin(angle * 3 + 0.5) * 4.2 +
    Math.cos(angle * 5 - 1.1) * 2.6 +
    Math.sin(angle * 7 + 2.2) * 1.3;
  const effectiveRadius = biome.islandRadius + coastNoise;

  // Flat central buildable plain (radius 36m around Castle)
  if (r <= 36) {
    return 1.6;
  }

  // Sculpted outer geography (Frontier -> Wilds -> Darklands)
  const regionBlend = smoothFactor(r, 36, 52);
  const coastTaper = 1 - smoothFactor(r, effectiveRadius - 22, effectiveRadius - 9);
  const plateauCoastTaper = 1 - smoothFactor(r, effectiveRadius - 8, effectiveRadius - 1);

  // 1. Base rolling topography (gentle along east road z≈0 so roads stay clean)
  const hillAmp = biomeId === 'crater' ? 0.65 : biomeId === 'fjord' ? 0.52 : 0.46;
  const baseHills =
    Math.sin(x * 0.048 + z * 0.036) * hillAmp +
    Math.cos(x * 0.038 - z * 0.058) * (hillAmp * 0.72);

  // 2. North/NW Climbable Mountain Plateau (smooth ramp from z=-26..-62 up to y=6.2m..8.4m!)
  const mtnNorth = smoothFactor(-z, 26, 62);
  const mtnWest = smoothFactor(68 - x, 0, 34);
  const mtnWeight = mtnNorth * mtnWest * smoothFactor(r, 36, 50) * plateauCoastTaper;
  const mtnPlateauHeight =
    4.95 +
    Math.sin(x * 0.055) * 0.52 +
    Math.cos(z * 0.062 + 0.6) * 0.48 +
    smoothFactor(r, 72, 118) * 1.25;

  // 3. Southwest Sunken Swamp Basin (dips smoothly to ~0.72m)
  const swWest = smoothFactor(-x, 12, 44);
  const swSouth = smoothFactor(z, 12, 44);
  const swampWeight = swWest * swSouth * regionBlend * coastTaper;
  const swampDip = -0.82 + Math.sin(x * 0.09) * Math.cos(z * 0.09) * 0.14;

  // 4. East/SE Ancient Forest Rolling Hills (softened near z=0 eastern road)
  const forestEast = smoothFactor(x, 16, 48) * smoothFactor(z + 44, 0, 26);
  const eastRoadDip = 1 - smoothFactor(14 - Math.abs(z), 0, 12) * 0.65;
  const forestWeight = forestEast * regionBlend * coastTaper * eastRoadDip;
  const forestHills = 0.78 + Math.sin(x * 0.062 - z * 0.05) * 0.58 + Math.cos(z * 0.07) * 0.34;

  // 5. Outer Ruins / Darklands terraced rocky elevation
  const ruinsLift =
    smoothFactor(r, DANGER_RING_RADII.wildsEnd - 8, DANGER_RING_RADII.wildsEnd + 16) *
    0.58 *
    (1 - swampWeight) *
    (1 - mtnWeight * 0.6);

  let sculptedY =
    1.6 -
    regionBlend * 0.12 +
    regionBlend * baseHills +
    mtnWeight * mtnPlateauHeight +
    swampWeight * swampDip +
    forestWeight * forestHills +
    ruinsLift;

  // 6. Sunken wadeable Swamp Ambush Lake bowl at (-64, 54) dipping to y = 0.42m under waterY = 0.96m
  const distToLake = Math.hypot(x - SWAMP_AMBUSH_LAKE.x, z - SWAMP_AMBUSH_LAKE.z);
  const lakeBowl = 1 - smoothFactor(distToLake, 7, SWAMP_AMBUSH_LAKE.outerRadius + 4);
  if (lakeBowl > 0.001) {
    sculptedY = sculptedY * (1 - lakeBowl) + 0.42 * lakeBowl;
  }

  if (r <= effectiveRadius - 8) {
    return Math.max(0.38, sculptedY);
  }

  // Coastal cliff drop into ocean/ice/lava
  if (r <= effectiveRadius + 6) {
    const t = Math.min(1, Math.max(0, (r - (effectiveRadius - 8)) / 14));
    const smooth = t * t * (3 - 2 * t);
    const rimY = Math.max(0.9, sculptedY);
    return rimY * (1 - smooth) - 1.95 * smooth;
  }

  return -1.95;
}

/**
 * Sculpted terrain for large Main-Sized Remote Boat Islands (without Castle),
 * with an elevated northern highland ridge and a sunken southern marsh cove.
 */
export function remoteIslandGroundHeight(
  localX: number,
  localZ: number,
  radius: number,
): number {
  const r = Math.hypot(localX, localZ);
  const angle = Math.atan2(localZ, localX);
  const coastNoise =
    Math.sin(angle * 3 - 0.8) * 2.4 + Math.cos(angle * 5 + 0.6) * 1.5;
  const effR = radius + coastNoise;

  if (r <= effR - 8) {
    const taper = 1 - smoothFactor(r, effR - 22, effR - 8);
    const hill =
      Math.sin(localX * 0.065 + localZ * 0.055) * 0.62 +
      Math.cos(localX * 0.052 - localZ * 0.078) * 0.48;
    const northRidge = smoothFactor(-localZ, 8, 52) * taper * 2.1;
    const southCove = smoothFactor(localZ, 16, 56) * smoothFactor(-localX, -10, 34) * taper * -0.58;
    return Math.max(0.68, 1.45 + hill * taper + northRidge + southCove);
  }
  if (r <= effR + 4) {
    const t = Math.min(1, Math.max(0, (r - (effR - 8)) / 12));
    const s = t * t * (3 - 2 * t);
    return 1.35 * (1 - s) - 1.95 * s;
  }
  return -1.95;
}

export function clampToPlayableIsland(
  x: number,
  z: number,
  biomeId: BiomeId,
  actorRadius = 0.7,
): Vec2 {
  const shape = getWorldShape(biomeId);
  if (shape) return clampToShape(shape, x, z, actorRadius);
  const biome = BIOMES[biomeId];
  let cx = x;
  let cz = z;

  // Keep outside the central Castle keep masonry core
  const distFromCenter = Math.hypot(cx, cz);
  const minCastleDist = 5.0 + actorRadius;
  if (distFromCenter < minCastleDist) {
    if (distFromCenter < 0.001) {
      cz = minCastleDist;
    } else {
      const scale = minCastleDist / distFromCenter;
      cx *= scale;
      cz *= scale;
    }
  }

  const angle = Math.atan2(cz, cx);
  const coastNoise =
    Math.sin(angle * 3 + 0.5) * 2.4 + Math.cos(angle * 5 - 1.1) * 1.6;
  const maxR = biome.playableRadius + coastNoise - actorRadius;
  const currentR = Math.hypot(cx, cz);
  if (currentR > maxR) {
    const scale = maxR / currentR;
    cx *= scale;
    cz *= scale;
  }

  return { x: cx, z: cz };
}

export function clampToCircleArea(
  x: number,
  z: number,
  centerX: number,
  centerZ: number,
  maxRadius: number,
): Vec2 {
  const dx = x - centerX;
  const dz = z - centerZ;
  const d = Math.hypot(dx, dz);
  if (d <= maxRadius) return { x, z };
  const s = maxRadius / (d || 1);
  return { x: centerX + dx * s, z: centerZ + dz * s };
}

// ----------------------------------------------------------------------------
// 2. FREE FOUNDATION PLACEMENT VALIDATION (Blocks Trees, Rocks, Castle, Overlap)
// ----------------------------------------------------------------------------

export interface PlacementValidationResult {
  valid: boolean;
  reason: string | null;
}

export function validateFoundationPlacement(
  x: number,
  z: number,
  biomeId: BiomeId,
  existingFoundations: Vec2[],
  obstacles: ObstacleCircle[],
): PlacementValidationResult {
  const r = Math.hypot(x, z);

  // Too close to Castle
  if (r < 8.4) {
    return { valid: false, reason: 'Demasiado cerca del Castillo' };
  }

  // Must remain within the village / buildable inner territory (<= 60m)
  const biome = BIOMES[biomeId];
  const maxBuildR = Math.min(60, biome.playableRadius - 12);
  if (r > maxBuildR) {
    return { valid: false, reason: 'Fuera de la zona edificable del Bastión' };
  }

  // Check ground elevation (never in water/cliffs)
  const gy = groundHeightAt(x, z, biomeId);
  if (gy < 0.55) {
    return { valid: false, reason: 'Terreno inclinado o sobre agua' };
  }

  // Check overlap with existing foundations
  for (const f of existingFoundations) {
    if (Math.hypot(x - f.x, z - f.z) < 5.3) {
      return { valid: false, reason: 'Ya existe un cimiento muy cerca' };
    }
  }

  // Check collision with trees, rocks, cave entrances, dock, portals, chests
  const padRadius = 2.55;
  for (const obs of obstacles) {
    const minDist = padRadius + obs.radius;
    if (Math.hypot(x - obs.x, z - obs.z) < minDist) {
      if (obs.kind === 'tree') return { valid: false, reason: 'Bloqueado por un árbol' };
      if (obs.kind === 'rock') return { valid: false, reason: 'Bloqueado por una roca' };
      if (obs.kind === 'cave') return { valid: false, reason: 'Bloqueado por entrada de cueva' };
      if (obs.kind === 'portal') return { valid: false, reason: 'Demasiado cerca de un portal' };
      return { valid: false, reason: 'Terreno obstruido' };
    }
  }

  return { valid: true, reason: null };
}

// ----------------------------------------------------------------------------
// 2B. DISTANCE-BASED DANGER ZONES & SOLO WARNING RULES
// ----------------------------------------------------------------------------

export function getDangerZoneAt(
  x: number,
  z: number,
  locationKind: 'main' | 'cave' | 'island',
  unlockNight: number,
  biomeId: BiomeId,
): DangerZoneInfo {
  if (locationKind === 'cave') {
    if (unlockNight > 5) {
      return {
        tier: 3,
        name: 'Caverna Abisal',
        riskLabel: 'Peligro Letal',
        recommendedSquad: 8,
        accentColor: '#f87171',
      };
    }
    return {
      tier: 2,
      name: 'Caverna Profunda',
      riskLabel: 'Peligro Alto',
      recommendedSquad: 4,
      accentColor: '#fb923c',
    };
  }

  if (locationKind === 'island') {
    if (unlockNight > 5) {
      return {
        tier: 3,
        name: 'Isla Ancestral Hostil',
        riskLabel: 'Peligro Extremo',
        recommendedSquad: 8,
        accentColor: '#f87171',
      };
    }
    return {
      tier: 2,
      name: 'Isla Corsaria',
      riskLabel: 'Peligro Alto',
      recommendedSquad: 5,
      accentColor: '#fb923c',
    };
  }

  const rings = getDangerRings(biomeId);
  const r = Math.hypot(x, z);
  if (r < rings.safeEnd) {
    return {
      tier: 0,
      name: 'Tierras del Bastión',
      riskLabel: 'Zona Segura',
      recommendedSquad: 0,
      accentColor: '#4ade80',
    };
  }
  if (r < rings.frontierEnd) {
    return {
      tier: 1,
      name: 'Frontera Exterior',
      riskLabel: 'Riesgo Medio',
      recommendedSquad: 2,
      accentColor: '#facc15',
    };
  }
  if (r < rings.wildsEnd) {
    return {
      tier: 2,
      name: 'Tierras Salvajes',
      riskLabel: 'Peligro Alto',
      recommendedSquad: 5,
      accentColor: '#fb923c',
    };
  }
  return {
    tier: 3,
    name: 'Dominios Oscuros',
    riskLabel: 'Peligro Letal',
    recommendedSquad: 8,
    accentColor: '#f87171',
  };
}

// Velocidad de la marcha de ataque hacia el castillo: rápida dentro de la zona de salida del mapa.
export function getFastMarchMultiplier(x: number, z: number, biomeId: BiomeId): number {
  const zone = getWorldShape(biomeId)?.fastMarch;
  if (!zone) return 1;
  return Math.hypot(x - zone.x, z - zone.z) <= zone.radius ? FAST_MARCH_SPEED_MULT : 1;
}

export function getDistanceDangerMultiplier(
  x: number,
  z: number,
  locationKind: 'main' | 'cave' | 'island',
  biomeId: BiomeId,
): number {
  return distanceDangerMultiplier(x, z, locationKind, getDangerRings(biomeId));
}

export function shouldShowSoloDangerWarning(tier: DangerZoneTier, squadCount: number): boolean {
  return tier >= 2 && squadCount === 0;
}

/**
 * Wild Guardian Boss HP bars must ONLY show while the hero is actively near
 * the boss (<= 28m if damaged, <= 22m if untouched) — NEVER pinned across the map!
 */
export function shouldShowWildBossBar(distToHero: number, isDamaged: boolean): boolean {
  if (!Number.isFinite(distToHero) || distToHero < 0) return false;
  return distToHero <= (isDamaged ? 28 : 22);
}

// ----------------------------------------------------------------------------
// 2C. PHASE 3: 1★–3★ TROOP SCALING, SUPPLIES ECONOMY & TACTICAL TRIANGLE
// ----------------------------------------------------------------------------

export function getAllyUnitStatsForLevel(
  unitType: AllyUnitType,
  starLevel: number,
): {
  maxHp: number;
  damage: number;
  speed: number;
  attackRange: number;
  attackCooldown: number;
  healAmount: number;
  supplyCost: number;
} {
  const cfg = ALLY_UNITS[unitType];
  const lv = Math.max(1, Math.min(3, Math.floor(starLevel)));
  const hpMult = lv === 1 ? 1.0 : lv === 2 ? 1.38 : 1.82;
  const dmgMult = lv === 1 ? 1.0 : lv === 2 ? 1.35 : 1.75;
  const spdMult = lv === 1 ? 1.0 : lv === 2 ? 1.05 : 1.1;
  const healMult = lv === 1 ? 1.0 : lv === 2 ? 1.4 : 1.85;
  return {
    maxHp: Math.round(cfg.maxHp * hpMult),
    damage: Math.round(cfg.damage * dmgMult),
    speed: Number((cfg.speed * spdMult).toFixed(2)),
    attackRange: cfg.attackRange,
    attackCooldown: cfg.attackCooldown,
    healAmount: cfg.healAmount ? Math.round(cfg.healAmount * healMult) : 0,
    supplyCost: cfg.supplyCost,
  };
}

export function computeSuppliesCapacity(
  castleLevel: number,
  foundations: Array<{ buildingType: BuildingType | null; level: number; destroyed?: boolean }>,
): number {
  const cIdx = Math.max(0, Math.min(CASTLE_LEVELS.length - 1, Math.floor(castleLevel) - 1));
  let total = CASTLE_LEVELS[cIdx].supplyProvided;
  for (const f of foundations) {
    if (!f.buildingType || f.level <= 0 || f.destroyed) continue;
    const stats = BUILDINGS[f.buildingType].levels[Math.min(2, f.level - 1)];
    if (stats.supplyProvided) {
      total += stats.supplyProvided;
    }
  }
  return total;
}

// Mantenimiento al amanecer: 2 de oro por cada suministro usado por encima de la capacidad
// (por ejemplo, tras perder una granja). Las tropas no desaparecen; solo cuestan oro.
export const ARMY_UPKEEP_PER_EXTRA_SUPPLY = 2;

export function armyUpkeepCost(suppliesUsed: number, suppliesCapacity: number): number {
  return Math.max(0, suppliesUsed - suppliesCapacity) * ARMY_UPKEEP_PER_EXTRA_SUPPLY;
}

export function computeSuppliesUsed(
  units: Array<{ unitType: AllyUnitType; alive?: boolean }>,
): number {
  let used = 0;
  for (const u of units) {
    if (u.alive === false) continue;
    used += ALLY_UNITS[u.unitType]?.supplyCost ?? 1;
  }
  return used;
}

/**
 * Tactical Triangle + Flanking (+20%) combat modifier for the 12 iconic units:
 * - Pikemen: +35% vs heavy/armored/bosses (Brutes, Shieldbearers, Bosses)
 * - Crossbowmen & Mobile Ballistas: +30% vs armored/heavy/bosses (plus 'siege' bypasses ranged shield!)
 * - Cavalry & War Dogs: +35% vs ranged & support backliners (Skirmishers, Crossbowmen, Mages, Shamans, Pyromancers)
 * - Archers: +30% vs light/flying (Wraiths, Goblins, Berserkers)
 * - Flanking from side/rear: +20%
 */
export function computeTacticalDamageModifier(
  unitType: AllyUnitType,
  targetEnemyType: EnemyType,
  isFlanking: boolean,
): { multiplier: number; counterBonus: boolean; flankingBonus: boolean } {
  let counterBonus = false;
  let mult = 1.0;

  const isHeavyOrBoss =
    targetEnemyType === 'brute' ||
    targetEnemyType === 'shieldbearer' ||
    targetEnemyType === 'boss_golem' ||
    targetEnemyType === 'boss_titan' ||
    targetEnemyType === 'boss_obsidian';

  const isRangedOrSupport =
    targetEnemyType === 'skirmisher' ||
    targetEnemyType === 'crossbowman' ||
    targetEnemyType === 'mage' ||
    targetEnemyType === 'shaman' ||
    targetEnemyType === 'pyromancer';

  const isLightOrFlying =
    targetEnemyType === 'wraith' ||
    targetEnemyType === 'goblin' ||
    targetEnemyType === 'berserker';

  if (unitType === 'pikeman' && isHeavyOrBoss) {
    mult *= 1.35;
    counterBonus = true;
  } else if ((unitType === 'crossbowman' || unitType === 'mobile_ballista') && isHeavyOrBoss) {
    mult *= 1.3;
    counterBonus = true;
  } else if (
    (unitType === 'scout_rider' || unitType === 'heavy_knight' || unitType === 'war_dog') &&
    isRangedOrSupport
  ) {
    mult *= 1.35;
    counterBonus = true;
  } else if (unitType === 'archer' && isLightOrFlying) {
    mult *= 1.3;
    counterBonus = true;
  }

  if (isFlanking) {
    mult *= 1.2;
  }

  return {
    multiplier: Number(mult.toFixed(3)),
    counterBonus,
    flankingBonus: isFlanking,
  };
}

/**
 * Shield Infantry raises tower shields to block 40% of enemy ranged fire!
 */
export function computeAllyIncomingDamage(
  rawDamage: number,
  unitType: AllyUnitType,
  fromRanged: boolean,
): { amount: number; blocked: boolean } {
  const cfg = ALLY_UNITS[unitType];
  if (fromRanged && cfg.rangedResistance && cfg.rangedResistance > 0) {
    return {
      amount: Math.max(1, Math.round(rawDamage * (1 - cfg.rangedResistance))),
      blocked: true,
    };
  }
  return { amount: Math.max(1, Math.round(rawDamage)), blocked: false };
}

// ----------------------------------------------------------------------------
// 3. EVERY-3-DAYS SCALING CHEST RESPAWN RULES (Essential for Campaign & Infinite)
// ----------------------------------------------------------------------------

/**
 * Returns the chest refill cycle index for a given Day/Night number.
 * Cycle 0: Days 1-3, Cycle 1: Days 4-6, Cycle 2: Days 7-9, etc.
 */
export function getChestRespawnCycle(dayNumber: number): number {
  if (dayNumber <= 1) return 0;
  return Math.floor((dayNumber - 1) / 3);
}

/**
 * Returns how many days remain until the next chest refill cycle (1..3).
 */
export function getDaysUntilNextChestRespawn(dayNumber: number): number {
  const nextCycleDay = (getChestRespawnCycle(dayNumber) + 1) * 3 + 1;
  return Math.max(1, nextCycleDay - dayNumber);
}

/**
 * Scales chest gold/crown rewards and guardian difficulty per 3-day respawn cycle.
 */
export function getChestCycleScaling(cycle: number): {
  rewardMult: number;
  guardianScaleMult: number;
} {
  const c = Math.max(0, Math.floor(cycle));
  return {
    rewardMult: 1 + c * 0.35,
    guardianScaleMult: 1 + c * 0.32,
  };
}

// ----------------------------------------------------------------------------
// 4. HERO, WEAPON, DIFFICULTY & PERMANENT UPGRADE FORMULAS
// ----------------------------------------------------------------------------

export function getDifficultyConfig(difficulty: DifficultyId) {
  return DIFFICULTIES[difficulty] ?? DIFFICULTIES.normal;
}

export function getHeroMaxHp(save: SaveData): number {
  return 155 + (save.upgrades.vitality || 0) * 20;
}

export function getHeroRegenPerSec(save: SaveData): number {
  return 2.0 + (save.upgrades.vitality || 0) * 0.8;
}

export function getHeroMoveSpeed(save: SaveData): number {
  return 11.4 * (1 + (save.upgrades.boots || 0) * 0.05);
}

export function getHeroDashCooldown(save: SaveData): number {
  return Math.max(1.25, 2.5 - (save.upgrades.boots || 0) * 0.18);
}

export function getStartingGold(
  save: SaveData,
  biomeId: BiomeId,
  difficulty: DifficultyId = save.settings.difficulty || 'normal',
): number {
  const diff = getDifficultyConfig(difficulty);
  const biomeBase = biomeId === 'emerald' ? 36 : biomeId === 'fjord' ? 40 : 44;
  return Math.round(biomeBase * diff.startingGoldMult) + (save.upgrades.treasury || 0) * 6;
}

export function getFoundationCost(
  difficulty: DifficultyId,
  currentFoundationCount: number,
): number {
  const base = getDifficultyConfig(difficulty).foundationCost;
  return base + Math.floor(currentFoundationCount / 3) * 2;
}

export function getSiegeDamageMultiplier(save: SaveData): number {
  return 1 + (save.upgrades.siege || 0) * 0.07;
}

export function getSiegeRangeMultiplier(save: SaveData): number {
  return 1 + (save.upgrades.siege || 0) * 0.04;
}

export function getWeaponDamage(weaponId: WeaponId, level: number): number {
  const cfg = WEAPONS[weaponId];
  const lv = Math.max(1, Math.min(cfg.maxLevel, level));
  return cfg.baseDamage + (lv - 1) * cfg.damagePerLevel;
}

export function getWeaponUpgradeCost(weaponId: WeaponId, currentLevel: number): number {
  const cfg = WEAPONS[weaponId];
  return Math.round(cfg.upgradeBaseCost * Math.pow(1.48, Math.max(0, currentLevel - 1)));
}

export function getNextUpgradeCost(upgradeId: UpgradeId, currentLevel: number): number | null {
  const cfg = PERMANENT_UPGRADES[upgradeId];
  if (currentLevel >= cfg.maxLevel) return null;
  return cfg.costs[currentLevel] ?? null;
}

export function isBuildingUnlocked(type: BuildingType, save: SaveData): boolean {
  const cfg = BUILDINGS[type];
  if (!cfg.requiresUnlock) return true;
  return (save.upgrades[cfg.requiresUnlock] || 0) > 0;
}

// ----------------------------------------------------------------------------
// 5. BUILDING & CASTLE ECONOMY / COMBAT HELPERS (Scaled by Difficulty)
// ----------------------------------------------------------------------------

export function getBuildingActionCost(
  type: BuildingType,
  currentLevel: number,
  difficulty: DifficultyId = 'normal',
  costMult = 1,
): number | null {
  if (currentLevel >= 3) return null;
  const raw = BUILDINGS[type].levels[currentLevel].cost;
  return Math.max(4, Math.round(raw * getDifficultyConfig(difficulty).buildingCostMult * costMult));
}

export function getCastleUpgradeCost(
  currentLevel: number,
  difficulty: DifficultyId = 'normal',
  costMult = 1,
): number | null {
  if (currentLevel >= 3) return null;
  const raw = CASTLE_LEVELS[currentLevel].cost;
  return Math.max(10, Math.round(raw * getDifficultyConfig(difficulty).buildingCostMult * costMult));
}

export function computeDamageWithCrit(
  baseDamage: number,
  critChance: number,
  roll: number,
): { amount: number; isCrit: boolean } {
  const isCrit = roll < critChance;
  const amount = Math.round(isCrit ? baseDamage * 1.6 : baseDamage);
  return { amount, isCrit };
}

export function computeDawnCrownReward(
  night: number,
  biomeId: BiomeId,
  isBossNight: boolean,
  difficulty: DifficultyId = 'normal',
): number {
  const biomeBonus = biomeId === 'emerald' ? 0 : biomeId === 'fjord' ? 2 : 4;
  const base = 4 + night * 2 + biomeBonus;
  const raw = isBossNight ? base + 14 : base;
  return Math.round(raw * getDifficultyConfig(difficulty).crownRewardMult);
}

/**
 * Calculates dawn partial repair for surviving damaged buildings.
 * Destroyed buildings (hp <= 0 or destroyed === true) are NEVER regenerated!
 */
export function computeSurvivingBuildingDawnHp(
  hp: number,
  maxHp: number,
  destroyed: boolean,
  difficulty: DifficultyId,
  extraRepairBonus = 0,
): number {
  if (destroyed || hp <= 0) return 0;
  const ratio = Math.min(0.95, getDifficultyConfig(difficulty).dawnRepairRatio + Math.max(0, extraRepairBonus));
  return Math.min(maxHp, Math.round(hp + (maxHp - hp) * ratio));
}

// ----------------------------------------------------------------------------
// 6. BOSS PHASES, DAMAGE MITIGATION, ~30% FACTION ADAPTATION & WAVE GENERATION
// ----------------------------------------------------------------------------

/**
 * 3-Phase Boss state helper:
 * Phase 1: > 66% HP | Phase 2: 33%..66% HP | Phase 3 (Furia Final): <= 33% HP
 */
export function computeBossPhase(hp: number, maxHp: number): 1 | 2 | 3 {
  if (maxHp <= 0) return 1;
  const ratio = hp / maxHp;
  if (ratio <= 0.33) return 3;
  if (ratio <= 0.66) return 2;
  return 1;
}

// Salto anunciado de los jefes de cofre: castiga mantener distancia sin moverse, se esquiva saliendo del círculo.
export const BOSS_LEAP = {
  minRange: 9,
  maxRange: 24,
  windup: 1.0,
  airTime: 0.5,
  radius: 4.5,
  arcHeight: 5,
  damageMult: 1.4,
  // Apunta a donde va a estar el héroe si sigue en línea recta (parte del recorrido, con tope).
  leadFactor: 0.85,
  maxLead: 16,
  firstCooldown: 3.5,
  cooldownByPhase: [6.5, 5.5, 4.5],
} as const;

export function shouldBossLeap(distToHero: number, cooldown: number, heroIsTarget: boolean): boolean {
  return heroIsTarget && cooldown <= 0 && distToHero >= BOSS_LEAP.minRange && distToHero <= BOSS_LEAP.maxRange;
}

export function predictLeapTarget(heroPos: Vec2, heroVel: Vec2): Vec2 {
  const t = BOSS_LEAP.windup + BOSS_LEAP.airTime;
  let lx = heroVel.x * t * BOSS_LEAP.leadFactor;
  let lz = heroVel.z * t * BOSS_LEAP.leadFactor;
  const len = Math.hypot(lx, lz);
  if (len > BOSS_LEAP.maxLead) {
    lx = (lx / len) * BOSS_LEAP.maxLead;
    lz = (lz / len) * BOSS_LEAP.maxLead;
  }
  return { x: heroPos.x + lx, z: heroPos.z + lz };
}

// El jefe nunca aterriza fuera de su zona.
export function clampLeapLanding(home: Vec2, target: Vec2, maxRadius: number): Vec2 {
  const dx = target.x - home.x;
  const dz = target.z - home.z;
  const d = Math.hypot(dx, dz);
  if (d <= maxRadius || d === 0) return { x: target.x, z: target.z };
  return { x: home.x + (dx / d) * maxRadius, z: home.z + (dz / d) * maxRadius };
}

/**
 * Applies role-specific damage mitigation (e.g., Shieldbearer cuts ranged arrow/bolt
 * damage by 45%, while taking full melee, magic, and siege cannon damage).
 */
export function applyEnemyDamageMitigation(
  rawDamage: number,
  enemyType: EnemyType,
  source: EnemyDamageSource = 'melee',
): { amount: number; mitigated: boolean } {
  const cfg = ENEMIES[enemyType];
  if (source === 'ranged' && cfg.rangedResistance && cfg.rangedResistance > 0) {
    const reduced = Math.max(1, Math.round(rawDamage * (1 - cfg.rangedResistance)));
    return { amount: reduced, mitigated: true };
  }
  return { amount: Math.max(1, Math.round(rawDamage)), mitigated: false };
}

/**
 * Visible ~30% Faction Adaptation (activates from Night 2+):
 * Inspects the player's built defenses on the Main Island and selects an explicit
 * counter-formation announced at Dawn so the player can react tactically.
 */
export function computeFactionAdaptation(
  biomeId: BiomeId,
  buildingCounts: Partial<Record<BuildingType, number>> | undefined,
  night: number,
): FactionAdaptationInfo | null {
  if (!buildingCounts || night < 2) return null;

  const archerWeight =
    (buildingCounts.archer ?? 0) + (buildingCounts.archery_camp ?? 0);
  const cannonWeight =
    (buildingCounts.cannon ?? 0) +
    (buildingCounts.ice ?? 0) +
    (buildingCounts.ballista_tower ?? 0) +
    (buildingCounts.brazier_tower ?? 0) +
    (buildingCounts.siege_workshop ?? 0);
  const wallWeight = (buildingCounts.wall ?? 0) + (buildingCounts.spike_trap ?? 0);
  const meleeArmyWeight =
    (buildingCounts.barracks ?? 0) +
    (buildingCounts.stables ?? 0) +
    (buildingCounts.kennel ?? 0) +
    (buildingCounts.sanctuary ?? 0);

  const totalDefense = archerWeight + cannonWeight + wallWeight + meleeArmyWeight;
  if (totalDefense < 2) return null;

  const factionName = FACTIONS[BIOMES[biomeId].factionId].name;

  if (archerWeight >= 2 && archerWeight / totalDefense >= 0.45) {
    return {
      id: 'anti_archer',
      counterReason: 'exceso de Arqueros',
      counterLabel: `${factionName} detectó tus Arqueros: desplegará Escuderos blindados contra flechas`,
      bonusUnits: ['shieldbearer', 'berserker'],
    };
  }
  if (cannonWeight >= 2 && cannonWeight / totalDefense >= 0.4) {
    return {
      id: 'anti_cannon',
      counterReason: 'artillería pesada',
      counterLabel: `${factionName} detectó tus Cañones: flanqueará con Espectros y Berserkers veloces`,
      bonusUnits: ['wraith', 'berserker'],
    };
  }
  if (wallWeight >= 2 && wallWeight / totalDefense >= 0.4) {
    return {
      id: 'anti_wall',
      counterReason: 'murallas fortificadas',
      counterLabel: `${factionName} detectó tus Murallas: traerá Brutos Ariete y Pirómanos explosivos`,
      bonusUnits: ['brute', 'pyromancer'],
    };
  }
  if (meleeArmyWeight >= 2 && meleeArmyWeight / totalDefense >= 0.45) {
    return {
      id: 'anti_army',
      counterReason: 'ejército cuerpo a cuerpo',
      counterLabel: `${factionName} detectó tu ejército frontal: responderá con Hostigadores, Ballesteros y Chamanes`,
      bonusUnits: ['skirmisher', 'crossbowman', 'shaman'],
    };
  }
  return null;
}

export function generateWaveDefinition(
  biomeId: BiomeId,
  night: number,
  isInfinite: boolean,
  difficulty: DifficultyId = 'normal',
  buildingCounts?: Partial<Record<BuildingType, number>>,
): WaveDefinition {
  const biome = BIOMES[biomeId];
  const factionId = biome.factionId;
  const layout = getBiomeMapLayout(biomeId);
  const portalCount = layout.portals.length;

  // En la campaña el señor enemigo solo pelea en la batalla final (FinalBattle.ts).
  const isBossNight = isInfinite && night % 5 === 0;
  const biomeDiff = biomeId === 'emerald' ? 0 : biomeId === 'fjord' ? 1 : 2;
  const hardExtra = difficulty === 'hard' ? 1 : 0;
  // Pasado el día de la fortaleza, el ejército deja de sumar gente y crece en vida (getCampaignEnemyScale).
  const sizeNight = isInfinite ? night : getCampaignSizeNight(biomeId, night);
  const effectiveNight = sizeNight + biomeDiff;

  const groups: WaveGroup[] = [];
  const activePortals = Math.min(portalCount, night === 1 ? 1 : night === 2 ? 2 : portalCount);
  const portalFor = (slot: number) => (slot + night - 1) % activePortals;

  // Faction-authentic mixed-arms wave composition (NEVER all melee tanks!)
  if (factionId === 'fang_clans') {
    // Clanes del Colmillo: Goblins/Orcs + Mid-Range Skirmishers from Night 1 + Berserkers + Shamans + Brutes
    groups.push({
      type: 'goblin',
      count: 4 + Math.floor(effectiveNight * 1.6) + hardExtra * 2,
      portalIndex: portalFor(0),
      delayBetween: Math.max(0.38, 0.85 - night * 0.05),
    });
    groups.push({
      type: 'skirmisher',
      count: 3 + Math.floor(effectiveNight * 1.35) + hardExtra,
      portalIndex: portalFor(1),
      delayBetween: Math.max(0.55, 1.0 - night * 0.04),
    });
    groups.push({
      type: 'orc',
      count: 2 + Math.floor(effectiveNight * 1.15) + hardExtra,
      portalIndex: portalFor(0),
      delayBetween: Math.max(0.55, 1.05 - night * 0.04),
    });
    if (effectiveNight >= 2) {
      groups.push({
        type: 'berserker',
        count: 2 + Math.floor(effectiveNight * 0.95) + hardExtra,
        portalIndex: portalFor(2),
        delayBetween: 0.85,
      });
      groups.push({
        type: 'shaman',
        count: Math.max(1, Math.floor(effectiveNight * 0.65) + hardExtra),
        portalIndex: portalFor(1),
        delayBetween: 1.35,
      });
    }
    if (effectiveNight >= 3 || (difficulty === 'hard' && sizeNight >= 2)) {
      groups.push({
        type: 'brute',
        count: Math.max(1, Math.floor((effectiveNight - 1) * 0.85) + hardExtra),
        portalIndex: portalFor(0),
        delayBetween: 1.55,
      });
    }
    if (effectiveNight >= 4) {
      groups.push({
        type: 'wraith',
        count: Math.max(2, Math.floor((effectiveNight - 2) * 0.95) + hardExtra),
        portalIndex: portalFor(2),
        delayBetween: 1.0,
      });
    }
  } else if (factionId === 'iron_legion') {
    // Legión de Hierro: Shieldbearers vanguard + Crossbowmen ranged + Orcs + Siege Brutes + Shamans
    groups.push({
      type: 'shieldbearer',
      count: 3 + Math.floor(effectiveNight * 1.1) + hardExtra,
      portalIndex: portalFor(0),
      delayBetween: Math.max(0.55, 1.05 - night * 0.04),
    });
    groups.push({
      type: 'crossbowman',
      count: 3 + Math.floor(effectiveNight * 1.35) + hardExtra,
      portalIndex: portalFor(1),
      delayBetween: Math.max(0.5, 0.96 - night * 0.04),
    });
    groups.push({
      type: 'orc',
      count: 2 + Math.floor(effectiveNight * 1.1) + hardExtra,
      portalIndex: portalFor(2),
      delayBetween: 0.9,
    });
    if (sizeNight >= 2) {
      groups.push({
        type: 'shaman',
        count: Math.max(1, Math.floor(effectiveNight * 0.65) + hardExtra),
        portalIndex: portalFor(1),
        delayBetween: 1.4,
      });
      groups.push({
        type: 'brute',
        count: Math.max(1, Math.floor((effectiveNight - 1) * 0.85) + hardExtra),
        portalIndex: portalFor(0),
        delayBetween: 1.5,
      });
    }
    if (sizeNight >= 3) {
      groups.push({
        type: 'wraith',
        count: Math.max(2, Math.floor((effectiveNight - 1) * 0.95) + hardExtra),
        portalIndex: portalFor(3 % portalCount),
        delayBetween: 1.05,
      });
    }
  } else {
    // Culto de la Ceniza: Pyromancers + Dark Mages + Wraiths + Berserkers + Shamans + Brutes
    groups.push({
      type: 'berserker',
      count: 3 + Math.floor(effectiveNight * 0.95) + hardExtra,
      portalIndex: portalFor(0),
      delayBetween: 0.78,
    });
    groups.push({
      type: 'pyromancer',
      count: 2 + Math.floor(effectiveNight * 0.9) + hardExtra,
      portalIndex: portalFor(1),
      delayBetween: 1.05,
    });
    groups.push({
      type: 'mage',
      count: 2 + Math.floor(effectiveNight * 0.85) + hardExtra,
      portalIndex: portalFor(2),
      delayBetween: 1.05,
    });
    if (sizeNight >= 2) {
      groups.push({
        type: 'shaman',
        count: Math.max(1, Math.floor(effectiveNight * 0.6) + hardExtra),
        portalIndex: portalFor(1),
        delayBetween: 1.4,
      });
      groups.push({
        type: 'wraith',
        count: Math.max(2, Math.floor((effectiveNight - 1) * 0.95) + hardExtra),
        portalIndex: portalFor(3 % portalCount),
        delayBetween: 0.95,
      });
    }
    if (sizeNight >= 3) {
      groups.push({
        type: 'brute',
        count: Math.max(1, Math.floor((effectiveNight - 2) * 0.8) + hardExtra),
        portalIndex: portalFor(0),
        delayBetween: 1.55,
      });
    }
  }

  // Visible ~30% Faction Adaptation counter-squad injected when base leans heavily into one tactic
  const adaptation = computeFactionAdaptation(biomeId, buildingCounts, night);
  if (adaptation) {
    const baseTotal = groups.reduce((acc, g) => acc + g.count, 0);
    const adaptiveBudget = Math.max(2, Math.round(baseTotal * 0.3));
    const perUnit = Math.max(1, Math.round(adaptiveBudget / adaptation.bonusUnits.length));
    adaptation.bonusUnits.forEach((unitType, idx) => {
      groups.push({
        type: unitType,
        count: perUnit,
        portalIndex: portalFor(idx + 1),
        delayBetween: 0.95,
      });
    });
  }

  if (isBossNight) {
    const bossTypes: EnemyType[] = ['boss_golem', 'boss_titan', 'boss_obsidian'];
    const bossType = bossTypes[(Math.floor(night / 5) - 1) % bossTypes.length];

    groups.push({
      type: bossType,
      count: 1,
      portalIndex: 0,
      delayBetween: 2.0,
    });
  }

  return {
    night,
    factionId,
    groups,
    crownReward: computeDawnCrownReward(night, biomeId, isBossNight, difficulty),
    isBossNight,
    adaptation,
  };
}

export function summarizeWave(wave: WaveDefinition): IncomingWaveSummaryItem[] {
  const counts = new Map<EnemyType, number>();
  for (const g of wave.groups) {
    counts.set(g.type, (counts.get(g.type) || 0) + g.count);
  }
  const result: IncomingWaveSummaryItem[] = [];
  for (const [type, count] of counts.entries()) {
    result.push({
      type,
      name: ENEMIES[type].name,
      count,
    });
  }
  return result;
}

export const CAMPAIGN_EXTRA_SIZE_DAYS = 2;

// Tamaño del ejército el día que se abre la fortaleza y cuánto mejoran sus soldados entre el primer día y ese.
const CAMPAIGN_ARMIES: Record<BiomeId, { finalSize: number; quality: [number, number] }> = {
  emerald: { finalSize: 5, quality: [1, 1.25] },
  fjord: { finalSize: 6, quality: [1, 1.3] },
  crater: { finalSize: 7, quality: [1.5, 1.75] },
};

// Una campaña más larga no trae más gente: el tamaño crece más despacio y lo que sube es la calidad.
export function getCampaignSizeNight(biomeId: BiomeId, night: number): number {
  const { nights } = BIOMES[biomeId];
  const { finalSize } = CAMPAIGN_ARMIES[biomeId];
  if (night >= nights) return finalSize + Math.min(night - nights, CAMPAIGN_EXTRA_SIZE_DAYS);
  return 1 + ((night - 1) * (finalSize - 1)) / (nights - 1);
}

// Si el jugador espera para atacar la fortaleza, cada batalla es un 6% más dura, hasta un 30%.
export function getCampaignEnemyScale(biomeId: BiomeId, night: number): number {
  const { nights } = BIOMES[biomeId];
  const [from, to] = CAMPAIGN_ARMIES[biomeId].quality;
  const quality = from + ((to - from) * (Math.min(night, nights) - 1)) / (nights - 1);
  const extra = night - nights - CAMPAIGN_EXTRA_SIZE_DAYS;
  return quality * (1 + Math.min(5, Math.max(0, extra)) * 0.06);
}

export function getInfiniteEnemyScale(night: number, isInfinite: boolean): number {
  if (!isInfinite || night <= 5) return 1;
  return 1 + (night - 5) * 0.18;
}

// ----------------------------------------------------------------------------
// 7. SAVE DATA SANITIZATION
// ----------------------------------------------------------------------------

export function sanitizeSaveData(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_SAVE_DATA);
  }
  const obj = raw as Partial<SaveData>;
  const safe: SaveData = structuredClone(DEFAULT_SAVE_DATA);

  if (typeof obj.crowns === 'number' && Number.isFinite(obj.crowns) && obj.crowns >= 0) {
    safe.crowns = Math.floor(obj.crowns);
  }
  if (obj.weaponsUnlocked) {
    safe.weaponsUnlocked.sword = true;
    safe.weaponsUnlocked.bow = Boolean(obj.weaponsUnlocked.bow);
    safe.weaponsUnlocked.staff = Boolean(obj.weaponsUnlocked.staff);
  }
  if (obj.weaponLevels) {
    (['sword', 'bow', 'staff'] as WeaponId[]).forEach((w) => {
      const lv = obj.weaponLevels?.[w];
      if (typeof lv === 'number' && Number.isFinite(lv)) {
        safe.weaponLevels[w] = Math.max(1, Math.min(WEAPONS[w].maxLevel, Math.floor(lv)));
      }
    });
  }
  if (obj.upgrades) {
    (['vitality', 'boots', 'treasury', 'siege', 'iceTower'] as UpgradeId[]).forEach((u) => {
      const lv = obj.upgrades?.[u];
      if (typeof lv === 'number' && Number.isFinite(lv)) {
        safe.upgrades[u] = Math.max(0, Math.min(PERMANENT_UPGRADES[u].maxLevel, Math.floor(lv)));
      }
    });
  }
  if (obj.biomesCompleted) {
    (['emerald', 'fjord', 'crater'] as BiomeId[]).forEach((b) => {
      safe.biomesCompleted[b] = Boolean(obj.biomesCompleted?.[b]);
    });
  }
  if (typeof obj.bestInfiniteNight === 'number' && Number.isFinite(obj.bestInfiniteNight)) {
    safe.bestInfiniteNight = Math.max(0, Math.floor(obj.bestInfiniteNight));
  }
  if (typeof obj.totalEnemiesDefeated === 'number' && Number.isFinite(obj.totalEnemiesDefeated)) {
    safe.totalEnemiesDefeated = Math.max(0, Math.floor(obj.totalEnemiesDefeated));
  }
  if (obj.settings) {
    safe.settings.muted = Boolean(obj.settings.muted);
    safe.settings.autoAttack =
      typeof obj.settings.autoAttack === 'boolean' ? obj.settings.autoAttack : true;
    safe.settings.difficulty = obj.settings.difficulty === 'hard' ? 'hard' : 'normal';
    const cId = obj.settings.commanderId;
    safe.settings.commanderId =
      cId && COMMANDER_ORDER.includes(cId) ? cId : 'aldric';
    safe.settings.controlScheme =
      obj.settings.controlScheme === 'classic' ? 'classic' : 'wasd';
    safe.settings.closeView = obj.settings.closeView === true;
  }
  return safe;
}

// ----------------------------------------------------------------------------
// 8. PHASE 4: COMMANDERS, RELICS (6 SLOTS), LORD LEVELING, WEATHER & DAWN EVENTS
// ----------------------------------------------------------------------------

export function getXpRequiredForLordLevel(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return 75 + (lv - 1) * 55 + Math.floor((lv - 1) * (lv - 1) * 14);
}

export function rollLordUpgradeChoices(
  ownedUpgrades: Partial<Record<LordUpgradeId, number>>,
  rng: () => number = Math.random,
): LordUpgradeId[] {
  const pool = LORD_UPGRADE_ORDER.filter(
    (id) => (ownedUpgrades[id] ?? 0) < LORD_UPGRADES[id].maxStacks,
  );
  const candidates = pool.length >= 3 ? [...pool] : [...LORD_UPGRADE_ORDER];
  const picked: LordUpgradeId[] = [];
  while (picked.length < 3 && candidates.length > 0) {
    const idx = Math.floor(rng() * candidates.length);
    picked.push(candidates.splice(idx, 1)[0]);
  }
  return picked;
}

export function rollRelicDrop(
  equippedRelics: RelicId[],
  sourceKind: 'boss' | 'high_chest' | 'event',
  rng: () => number = Math.random,
): RelicId | null {
  if (equippedRelics.length >= MAX_RELIC_SLOTS) return null;
  const owned = new Set(equippedRelics);
  const available = RELIC_ORDER.filter((id) => !owned.has(id));
  if (available.length === 0) return null;

  // Boss drops prioritize Legendary/Rare; Events & High Chests weight Rare/Common cleanly
  const preferred =
    sourceKind === 'boss'
      ? available.filter((id) => RELICS[id].rarity !== 'common')
      : sourceKind === 'event'
        ? available.filter((id) => RELICS[id].rarity !== 'legendary' || rng() < 0.35)
        : available;

  const pool = preferred.length > 0 ? preferred : available;
  return pool[Math.floor(rng() * pool.length)];
}

export function rollDawnWeather(
  night: number,
  isBossNight: boolean,
  biomeId: BiomeId,
  rng: () => number = Math.random,
): WeatherId {
  if (night <= 1) return 'clear';
  if (isBossNight) return 'blood_moon';
  const r = rng();
  if (biomeId === 'fjord') {
    if (r < 0.34) return 'fog';
    if (r < 0.62) return 'rain';
    if (r < 0.82) return 'golden_dawn';
    return 'clear';
  }
  if (biomeId === 'crater') {
    if (r < 0.34) return 'blood_moon';
    if (r < 0.62) return 'fog';
    if (r < 0.82) return 'golden_dawn';
    return 'clear';
  }
  if (r < 0.28) return 'rain';
  if (r < 0.52) return 'golden_dawn';
  if (r < 0.74) return 'fog';
  return 'clear';
}

export function pickDawnEvent(
  night: number,
  seenEventIds: string[],
  rng: () => number = Math.random,
): DawnEventConfig | null {
  if (night < 2) return null;
  const unseen = DAWN_EVENTS.filter((e) => !seenEventIds.includes(e.id));
  const pool = unseen.length > 0 ? unseen : DAWN_EVENTS;
  return pool[Math.floor(rng() * pool.length)] ?? null;
}

export interface Phase4EventAccumulatedBonuses {
  supplies: number;
  heroMaxHp: number;
  allyDamage: number;
  allyHp: number;
  towerDamage: number;
}

export function computePhase4Modifiers(
  commanderId: CommanderId,
  relics: RelicId[],
  lordUpgrades: Partial<Record<LordUpgradeId, number>>,
  weatherId: WeatherId,
  activeCommanderBuff: { id: CommanderId; active: boolean },
  eventBonuses: Phase4EventAccumulatedBonuses,
): Phase4RuntimeModifiers {
  const mods: Phase4RuntimeModifiers = {
    heroDamageMult: 1,
    heroMaxHpBonus: eventBonuses.heroMaxHp,
    heroRegenBonus: 0,
    heroCritBonus: 0,
    heroLifesteal: 0,
    cooldownMult: 1,
    allyDamageMult: 1 + eventBonuses.allyDamage,
    allyHpMult: 1 + eventBonuses.allyHp,
    allySpeedMult: 1,
    allyRangedBlockBonus: 0,
    towerDamageMult: 1 + eventBonuses.towerDamage,
    towerRangeMult: 1,
    buildingCostMult: 1,
    goldRewardMult: 1,
    extraSupplies: eventBonuses.supplies,
    castleHpBonus: 0,
    enemySpeedMult: 1,
    enemyDamageMult: 1,
    flankBonusExtra: 0,
    magicDamageMult: 1,
    rangedDamageMult: 1,
    beastCavalryDamageMult: 1,
    splashBurnDamage: 0,
  };

  // 1. Commander Passive
  if (commanderId === 'aldric') {
    mods.allyHpMult += 0.18;
    mods.castleHpBonus += 150;
  } else if (commanderId === 'lyra') {
    mods.rangedDamageMult += 0.2;
    mods.towerDamageMult += 0.15;
    mods.heroCritBonus += 0.1;
  } else if (commanderId === 'torvald') {
    mods.buildingCostMult -= 0.15;
    mods.towerDamageMult += 0.24;
  } else if (commanderId === 'valerius') {
    mods.cooldownMult -= 0.22;
    mods.magicDamageMult += 0.3;
  } else if (commanderId === 'kaelen') {
    mods.beastCavalryDamageMult += 0.25;
    mods.allySpeedMult += 0.12;
    mods.extraSupplies += 2;
  }

  // 2. Active Timed Commander Buffs
  if (activeCommanderBuff.active) {
    if (activeCommanderBuff.id === 'torvald') {
      mods.towerDamageMult += 0.4;
    } else if (activeCommanderBuff.id === 'kaelen') {
      mods.heroDamageMult += 0.35;
      mods.allyDamageMult += 0.35;
      mods.allySpeedMult += 0.25;
    }
  }

  // 3. Relics (Up to 6 active slots)
  for (const rId of relics.slice(0, MAX_RELIC_SLOTS)) {
    switch (rId) {
      case 'royal_supply_ring':
        mods.extraSupplies += 3;
        break;
      case 'vaelor_whetstone':
        mods.heroDamageMult += 0.14;
        mods.allyDamageMult += 0.14;
        break;
      case 'tempered_brooch':
        mods.allyHpMult += 0.18;
        break;
      case 'merchant_satchel':
        mods.goldRewardMult += 0.25;
        break;
      case 'arcane_hourglass':
        mods.cooldownMult -= 0.18;
        break;
      case 'flank_pennant':
        mods.flankBonusExtra += 0.2;
        mods.heroCritBonus += 0.12;
        break;
      case 'vitality_amulet':
        mods.heroMaxHpBonus += 45;
        mods.heroRegenBonus += 3;
        break;
      case 'gunpowder_grimoire':
        mods.towerDamageMult += 0.22;
        break;
      case 'beast_king_fang':
        mods.heroLifesteal += 12;
        mods.allySpeedMult += 0.12;
        break;
      case 'tribune_shield':
        mods.allyRangedBlockBonus += 0.2;
        mods.castleHpBonus += 250;
        break;
      case 'ash_ember':
        mods.splashBurnDamage += 18;
        break;
      case 'dawn_crown':
        mods.heroDamageMult += 0.15;
        mods.allyDamageMult += 0.15;
        mods.allyHpMult += 0.15;
        mods.towerDamageMult += 0.15;
        mods.goldRewardMult += 0.15;
        mods.extraSupplies += 2;
        break;
    }
  }

  // 4. Lord Level-Up Choices
  const st = (id: LordUpgradeId) => lordUpgrades[id] ?? 0;
  mods.allyDamageMult += st('banner_of_valor') * 0.18;
  mods.extraSupplies += st('granary_charter') * 3;
  mods.allyHpMult += st('steel_garrison') * 0.22;
  mods.allySpeedMult += st('swift_march') * 0.16;
  mods.flankBonusExtra += st('swift_march') * 0.15;
  mods.buildingCostMult -= st('master_mason') * 0.14;
  mods.castleHpBonus += st('master_mason') * 160;
  mods.towerDamageMult += st('siege_engineers') * 0.22;
  mods.goldRewardMult += st('royal_treasury') * 0.2;
  mods.towerRangeMult += st('watchtower_optics') * 0.15;
  mods.heroMaxHpBonus += st('champion_vigor') * 55;
  mods.heroRegenBonus += st('champion_vigor') * 2.5;
  mods.heroDamageMult += st('keen_edge') * 0.2;
  mods.heroCritBonus += st('keen_edge') * 0.12;
  mods.cooldownMult -= st('arcane_reflexes') * 0.18;
  mods.heroDamageMult += st('warlord_wrath') * 0.15;
  mods.allyDamageMult += st('warlord_wrath') * 0.15;
  mods.heroLifesteal += st('warlord_wrath') * 8;

  // 5. Dynamic Weather Modifiers
  if (weatherId === 'rain') {
    mods.enemySpeedMult *= 0.9;
  } else if (weatherId === 'fog') {
    mods.flankBonusExtra += 0.18;
    mods.towerRangeMult *= 0.9;
  } else if (weatherId === 'blood_moon') {
    mods.heroDamageMult += 0.15;
    mods.allyDamageMult += 0.15;
    mods.enemyDamageMult *= 1.15;
    mods.goldRewardMult += 0.35;
  } else if (weatherId === 'golden_dawn') {
    mods.goldRewardMult += 0.25;
    mods.heroRegenBonus += 3;
  }

  // Clamp sensible bounds
  mods.cooldownMult = Math.max(0.45, Number(mods.cooldownMult.toFixed(3)));
  mods.buildingCostMult = Math.max(0.55, Number(mods.buildingCostMult.toFixed(3)));
  mods.allyRangedBlockBonus = Math.min(0.45, Number(mods.allyRangedBlockBonus.toFixed(3)));

  return mods;
}

// ----------------------------------------------------------------------------
// 11. ANTI-CHEESE COMBAT RANGE, GUARDIAN PURSUIT & SEALED CHEST RULES
// ----------------------------------------------------------------------------

/**
 * Clamps any manual click/aim point strictly to the equipped weapon's max range
 * so ranged attacks (Bow, Staff, Arrow Rain) can never snipe enemies beyond weapon range.
 */
export function clampPointToRange(
  originX: number,
  originZ: number,
  targetX: number,
  targetZ: number,
  maxRange: number,
): Vec2 {
  const dx = targetX - originX;
  const dz = targetZ - originZ;
  const dist = Math.hypot(dx, dz);
  if (dist <= maxRange || dist < 0.0001) {
    return { x: targetX, z: targetZ };
  }
  const scale = maxRange / dist;
  return {
    x: originX + dx * scale,
    z: originZ + dz * scale,
  };
}

/**
 * Returns active detection (aggroRange) and maximum chase distance (leashRadius)
 * for a wild/cave/island guardian. When provoked (hit by Hero or alerted by packmates),
 * aggro expands well past Bow max range (19.5m) so guardians always charge back,
 * while leash still lets the Hero flee to safety if overwhelmed.
 */
export function getGuardianPursuitRanges(
  baseLeashRadius: number,
  attackRange: number,
  locationKey: string,
  isProvoked: boolean,
): { aggroRange: number; leashRadius: number } {
  const baseAggro = locationKey === 'main' ? Math.max(15.5, attackRange + 4.0) : 19.0;
  if (!isProvoked) {
    return { aggroRange: baseAggro, leashRadius: baseLeashRadius };
  }
  return {
    aggroRange: Math.max(baseAggro, 28.0),
    leashRadius: baseLeashRadius + 7.0,
  };
}

export interface ChestGuardianCheckItem {
  alive: boolean;
  isWildGuardian: boolean;
  locationKey: string;
  homePos: Vec2;
  pos: Vec2;
}

/**
 * Counts how many living guardians are still protecting a treasure chest.
 * Checks homePos (so luring guardians away does NOT unlock the chest) as well as
 * current pos (so newly summoned Boss Phase 2 minions also protect the chest).
 */
export function countRemainingChestGuardians(
  chestPos: Vec2,
  chestTier: 'normal' | 'hard' | 'epic' | 'boss',
  locationKey: string,
  enemies: ReadonlyArray<ChestGuardianCheckItem>,
): number {
  const homeGuardRadius = chestTier === 'boss' ? 16.0 : 14.0;
  const activeProximityRadius = 10.5;
  let count = 0;

  for (const e of enemies) {
    if (!e.alive || !e.isWildGuardian || e.locationKey !== locationKey) continue;
    const distHome = Math.hypot(e.homePos.x - chestPos.x, e.homePos.z - chestPos.z);
    const distNow = Math.hypot(e.pos.x - chestPos.x, e.pos.z - chestPos.z);
    if (distHome <= homeGuardRadius || distNow <= activeProximityRadius) {
      count++;
    }
  }
  return count;
}

// ----------------------------------------------------------------------------
// 10. PROVISIONAL CROWNS, ACTIVE CAMPAIGN AUTO-SAVE & MOBILE JOYSTICK MATH
// ----------------------------------------------------------------------------

/**
 * Provisional Crowns Anti-Exploit Banking:
 * Crowns collected from chests, missions, or lake ambushes during the day stay
 * provisional until the player survives a Night (at Dawn) or achieves Victory.
 */
export function computeCrownBankingOnDawn(
  pendingCrowns: number,
  dawnBonusCrowns: number,
): { totalBanked: number; nextPending: number } {
  const safePending = Math.max(0, Math.floor(pendingCrowns || 0));
  const safeBonus = Math.max(0, Math.floor(dawnBonusCrowns || 0));
  return {
    totalBanked: safePending + safeBonus,
    nextPending: 0,
  };
}

/**
 * Validates and sanitizes a persisted active campaign run from localStorage.
 * Returns null if the payload is missing, malformed, or corrupted.
 */
function isFiniteVec2(v: unknown): v is Vec2 {
  const p = v as Vec2 | null;
  return !!p && typeof p === 'object' && Number.isFinite(p.x) && Number.isFinite(p.z);
}

// Vida máxima por tramo antes del ajuste de balance (14-dic-2026); sirve para convertir partidas viejas.
const LEGACY_WALL_SEGMENT_HP = [300, 520, 850];

// Vida de los tramos como fracción. Las partidas viejas guardaban la vida en números absolutos (segmentHp).
function readSavedWallHealth(src: Partial<SavedWallState> & { segmentHp?: unknown }, level: number): number[] {
  const clamp01 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1);
  if (Array.isArray(src.segmentHealth)) return src.segmentHealth.map(clamp01);
  if (Array.isArray(src.segmentHp)) {
    const base = LEGACY_WALL_SEGMENT_HP[level - 1];
    return src.segmentHp.map((hp, i) => clamp01(typeof hp === 'number' ? hp / (i === 0 ? base * 2 : base) : 1));
  }
  return [];
}

// Muralla guardada: descarta la que tenga datos inválidos en lugar de romper la partida.
export function sanitizeSavedWall(raw: unknown): SavedWallState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const src = raw as Partial<SavedWallState>;
  if (!isFiniteVec2(src.gate) || !Array.isArray(src.path) || !src.path.every(isFiniteVec2) || src.path.length < 2) {
    return undefined;
  }
  const level = Number.isFinite(src.level) ? Math.max(1, Math.min(3, Math.floor(src.level as number))) : 1;
  return {
    gate: { x: src.gate.x, z: src.gate.z },
    path: src.path.map((p) => ({ x: p.x, z: p.z })),
    level,
    ownedSegments: Number.isFinite(src.ownedSegments) ? Math.max(0, Math.floor(src.ownedSegments as number)) : 0,
    gateOwned: src.gateOwned === true,
    segmentHealth: readSavedWallHealth(src, level),
    turrets: Array.isArray(src.turrets)
      ? src.turrets
          .filter((t) => t && typeof t === 'object')
          .map((t) => ({
            segmentIndex: Number.isInteger(t.segmentIndex) && (t.segmentIndex as number) >= 0 ? (t.segmentIndex as number) : null,
            weapon: t.weapon && t.weapon in BUILDINGS ? t.weapon : null,
            level: Number.isFinite(t.level) ? Math.max(0, Math.min(3, Math.floor(t.level))) : 0,
          }))
      : [],
  };
}

function sanitizeCounts(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map((n) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0));
}

export function sanitizeSavedActiveRun(raw: unknown): SavedActiveRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<SavedActiveRun>;

  if (src.biomeId !== 'emerald' && src.biomeId !== 'fjord' && src.biomeId !== 'crater') {
    return null;
  }
  const difficulty: DifficultyId = src.difficulty === 'hard' ? 'hard' : 'normal';
  const night = typeof src.night === 'number' && Number.isFinite(src.night) ? Math.max(1, Math.floor(src.night)) : 0;
  if (night < 1) return null;

  const gold = typeof src.gold === 'number' && Number.isFinite(src.gold) ? Math.max(0, Math.round(src.gold)) : 0;
  const castleLevel =
    typeof src.castleLevel === 'number' && Number.isFinite(src.castleLevel)
      ? Math.max(1, Math.min(3, Math.floor(src.castleLevel)))
      : 1;
  const castleHp =
    typeof src.castleHp === 'number' && Number.isFinite(src.castleHp)
      ? Math.max(1, Math.round(src.castleHp))
      : 690;

  const validFoundations = Array.isArray(src.foundations)
    ? src.foundations
        .filter(
          (f) =>
            f &&
            typeof f === 'object' &&
            typeof f.x === 'number' &&
            Number.isFinite(f.x) &&
            typeof f.z === 'number' &&
            Number.isFinite(f.z),
        )
        .map((f) => ({
          x: f.x,
          z: f.z,
          buildingType: f.buildingType && f.buildingType in BUILDINGS ? f.buildingType : null,
          level: typeof f.level === 'number' && Number.isFinite(f.level) ? Math.max(0, Math.min(3, Math.floor(f.level))) : 0,
          hp: typeof f.hp === 'number' && Number.isFinite(f.hp) ? Math.max(0, Math.round(f.hp)) : 0,
        }))
    : [];

  const squadByType = {} as Record<AllyUnitType, number>;
  for (const unitKey of Object.keys(ALLY_UNITS) as AllyUnitType[]) {
    const val = src.squadByType?.[unitKey];
    squadByType[unitKey] = typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
  }

  const validOrder: SquadOrder =
    src.squadOrder === 'charge' || src.squadOrder === 'hold' || src.squadOrder === 'retreat' || src.squadOrder === 'wall'
      ? src.squadOrder
      : 'follow';

  const validCommander: CommanderId =
    src.commanderId && COMMANDER_ORDER.includes(src.commanderId) ? src.commanderId : 'aldric';

  const validWeapon: WeaponId =
    src.equippedWeapon === 'bow' || src.equippedWeapon === 'staff' ? src.equippedWeapon : 'sword';

  const validRelics = Array.isArray(src.relics)
    ? src.relics.filter((r): r is RelicId => typeof r === 'string' && RELIC_ORDER.includes(r as RelicId)).slice(0, MAX_RELIC_SLOTS)
    : [];

  const validUpgrades: Partial<Record<LordUpgradeId, number>> = {};
  if (src.lordUpgrades && typeof src.lordUpgrades === 'object') {
    for (const uId of LORD_UPGRADE_ORDER) {
      const n = src.lordUpgrades[uId];
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) {
        validUpgrades[uId] = Math.min(LORD_UPGRADES[uId].maxStacks, Math.floor(n));
      }
    }
  }

  const validPendingChoices = Array.isArray(src.pendingLordChoices)
    ? src.pendingLordChoices.filter((id): id is LordUpgradeId => typeof id === 'string' && LORD_UPGRADE_ORDER.includes(id as LordUpgradeId)).slice(0, 3)
    : [];

  const validWeather: WeatherId =
    src.weatherId === 'rain' ||
    src.weatherId === 'fog' ||
    src.weatherId === 'golden_dawn' ||
    src.weatherId === 'blood_moon'
      ? src.weatherId
      : 'clear';

  // El amanecer solo sirve si es del mismo día; no lleva otro amanecer adentro.
  const dawn = src.dawn ? sanitizeSavedActiveRun({ ...src.dawn, dawn: undefined }) : null;

  return {
    biomeId: src.biomeId,
    difficulty,
    isInfinite: Boolean(src.isInfinite),
    ...(dawn && dawn.night === night && dawn.biomeId === src.biomeId ? { dawn } : {}),
    savedAt: typeof src.savedAt === 'number' && Number.isFinite(src.savedAt) ? src.savedAt : Date.now(),
    night,
    gold,
    castleLevel,
    castleHp,
    foundations: validFoundations,
    squadByType,
    squadOrder: validOrder,
    openedChestIds: Array.isArray(src.openedChestIds)
      ? src.openedChestIds.filter((id): id is string => typeof id === 'string')
      : [],
    completedMissionIds: Array.isArray(src.completedMissionIds)
      ? src.completedMissionIds.filter((id): id is string => typeof id === 'string')
      : [],
    chestRespawnCycle:
      typeof src.chestRespawnCycle === 'number' && Number.isFinite(src.chestRespawnCycle)
        ? Math.max(0, Math.floor(src.chestRespawnCycle))
        : 0,
    commanderId: validCommander,
    relics: validRelics,
    lordLevel:
      typeof src.lordLevel === 'number' && Number.isFinite(src.lordLevel)
        ? Math.max(1, Math.floor(src.lordLevel))
        : 1,
    lordXp:
      typeof src.lordXp === 'number' && Number.isFinite(src.lordXp)
        ? Math.max(0, Math.floor(src.lordXp))
        : 0,
    lordUpgrades: validUpgrades,
    pendingLordChoices: validPendingChoices,
    queuedLordLevelUps:
      typeof src.queuedLordLevelUps === 'number' && Number.isFinite(src.queuedLordLevelUps)
        ? Math.max(0, Math.floor(src.queuedLordLevelUps))
        : 0,
    weatherId: validWeather,
    battleAtNight: typeof src.battleAtNight === 'boolean' ? src.battleAtNight : true,
    squadFormation: src.squadFormation === 'line' || src.squadFormation === 'wedge' ? src.squadFormation : 'block',
    eventSuppliesBonus: Number(src.eventSuppliesBonus) || 0,
    eventHeroMaxHpBonus: Number(src.eventHeroMaxHpBonus) || 0,
    eventAllyDamageBonus: Number(src.eventAllyDamageBonus) || 0,
    eventAllyHpBonus: Number(src.eventAllyHpBonus) || 0,
    eventTowerDamageBonus: Number(src.eventTowerDamageBonus) || 0,
    nextWaveHpReduction: Number(src.nextWaveHpReduction) || 0,
    pendingCrowns:
      typeof src.pendingCrowns === 'number' && Number.isFinite(src.pendingCrowns)
        ? Math.max(0, Math.floor(src.pendingCrowns))
        : 0,
    lakeAmbushTriggeredCycle:
      typeof src.lakeAmbushTriggeredCycle === 'number' && Number.isFinite(src.lakeAmbushTriggeredCycle)
        ? Math.floor(src.lakeAmbushTriggeredCycle)
        : -1,
    equippedWeapon: validWeapon,
    wall: sanitizeSavedWall(src.wall),
    deadGuardians: sanitizeCounts(src.deadGuardians),
    nodeHits: sanitizeCounts(src.nodeHits),
    pendingDawnEventId: DAWN_EVENTS.find((e) => e.id === src.pendingDawnEventId)?.id,
    seenDawnEventIds: Array.isArray(src.seenDawnEventIds)
      ? src.seenDawnEventIds.filter((id): id is string => typeof id === 'string')
      : [],
    runElapsed: typeof src.runElapsed === 'number' && Number.isFinite(src.runElapsed) ? Math.max(0, src.runElapsed) : 0,
    runEnemiesDefeated:
      typeof src.runEnemiesDefeated === 'number' && Number.isFinite(src.runEnemiesDefeated)
        ? Math.max(0, Math.floor(src.runEnemiesDefeated))
        : 0,
    runChestsOpened:
      typeof src.runChestsOpened === 'number' && Number.isFinite(src.runChestsOpened)
        ? Math.max(0, Math.floor(src.runChestsOpened))
        : 0,
    runGoldEarned:
      typeof src.runGoldEarned === 'number' && Number.isFinite(src.runGoldEarned)
        ? Math.max(0, Math.floor(src.runGoldEarned))
        : 0,
    runCrownsEarned:
      typeof src.runCrownsEarned === 'number' && Number.isFinite(src.runCrownsEarned)
        ? Math.max(0, Math.floor(src.runCrownsEarned))
        : 0,
  };
}

export function summarizeSavedActiveRun(run: SavedActiveRun | null): SavedRunSummary | null {
  if (!run) return null;
  return {
    biomeId: run.biomeId,
    biomeName: BIOMES[run.biomeId].name,
    difficulty: run.difficulty,
    isInfinite: run.isInfinite,
    night: run.night,
    gold: run.gold,
    pendingCrowns: run.pendingCrowns ?? 0,
  };
}

/**
 * Converts a raw touch offset (dx, dy) inside a circular virtual joystick into a smooth
 * camera-relative movement vector { x, z } with radial deadzone and unit-circle clamping.
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.14,
): Vec2 {
  const r = Math.max(1, maxRadius);
  const dist = Math.hypot(dx, dy);
  const normDist = dist / r;
  if (normDist <= deadzone || dist < 0.0001) {
    return { x: 0, z: 0 };
  }
  const clampedNorm = Math.min(1, (normDist - deadzone) / (1 - deadzone));
  return {
    x: (dx / dist) * clampedNorm,
    z: (dy / dist) * clampedNorm,
  };
}

/**
 * Single source of truth for PC keyboard labels across the engine, HUD, Title Screen,
 * and Controls reference modal for both WASD Modern (default) and Classic Arrows modes.
 */
export function getControlKeyLabels(scheme: ControlScheme): ControlKeyLabels {
  if (scheme === 'classic') {
    return {
      scheme: 'classic',
      schemeName: 'Flechas Clásico',
      move: 'Flechas (↑ ↓ ← →)',
      moveShort: 'Flechas',
      attack: 'A',
      special: 'S/Esp',
      dash: 'D',
      commander: 'F',
      interact: 'C',
      foundation: 'Q',
      confirmFoundation: 'W',
      army: 'Z',
      missions: 'O',
      armory: 'T',
      codex: 'G',
      night: 'K',
      mute: 'V',
      camera: 'R / Arrastrar Clic Der.',
      view: 'Y',
      dismiss: 'B',
      wallButton: 'I',
      speed: 'N',
      assault: 'Enter',
      orders: {
        follow: 'E',
        charge: 'X',
        hold: 'H',
        retreat: 'J',
        wall: 'U',
      },
      summaryLine:
        'Flechas Mover · A Atacar · S/Esp Especial · D Dash · F Comandante · E/X/H/J Escolta · B Base · U Defender muralla · Q/W Cimientos · I Muralla · C Interactuar · Z Ejército · O Misiones · G Guía · Y Vista · K Batalla',
    };
  }

  return {
    scheme: 'wasd',
    schemeName: 'WASD Moderno',
    move: 'W A S D / Flechas',
    moveShort: 'WASD',
    attack: 'Clic/J',
    special: 'Q',
    dash: 'Esp',
    commander: 'R',
    interact: 'E',
    foundation: 'B',
    confirmFoundation: 'E/Clic',
    army: 'Tab',
    missions: 'O',
    armory: 'T',
    codex: 'G',
    night: 'N',
    mute: 'M',
    camera: 'Arrastrar Clic Der. / [ ]',
    view: 'Y',
    dismiss: 'H',
    wallButton: 'I',
    speed: 'F',
    assault: 'Enter',
    orders: {
      follow: 'Z',
      charge: 'X',
      hold: 'C',
      retreat: 'V',
      wall: 'U',
    },
    summaryLine:
      'WASD Mover · Clic/J Atacar · Esp Dash · Q Especial · R Comandante · E Interactuar · B Cimiento · I Muralla · Z/X/C/V Escolta · H Base · U Defender muralla · Tab Ejército · O Misiones · G Guía · Y Vista · N Batalla',
  };
}



