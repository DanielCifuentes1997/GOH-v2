// ============================================================================
// BASTIÓN DEL ALBA — WorldGenerator
// Expanded Low-Poly Main Island, Enterable 3D Caves (Separate Rooms),
// Harbor Dock + Animated 3D Boat + 2 Remote Boat Islands, Obstacles Registry
// ============================================================================

import * as THREE from 'three';
import { BIOMES, getBiomeMapLayout, getDangerRings } from './config';
import { getWorldShape } from './maps';
import { createCaveSystemModel } from './CaveModels';
import { FINAL_BATTLE } from './FinalBattle';
import { fortressGateOnWall, fortressGates } from './FortressArchers';
import {
  buildBurntTrees,
  buildLavaBodies,
  buildRimCrags,
  calderaRimCrags,
  createLavaMaterial,
  tintCraterGround,
  VolcanoPlume,
  type BurntTree,
  type LavaClock,
} from './VolcanoScenery';
import {
  BRIDGE_RAMP,
  bridgeDeckY,
  coastDistance,
  coastRadiusAt,
  ellipseNorm,
  lavaDistance,
  shapeBounds,
  shapeTerrainHeight,
  type ShapeBridge,
  type WorldShape,
} from './maps/worldShape';
import {
  createBoatModel,
  createCaveEntranceModel,
  createCaveRoomModel,
  createChestModel,
  createCultPortalModel,
  createDockModel,
  createEnemyPortalModel,
  createGlideLedgeModel,
  createGliderModel,
  createResourceNodeModel,
  getSurfaceBumpTexture,
} from './ProceduralModels';
import {
  getAmbushLake,
  getChestCycleScaling,
  getTerrainRegionAt,
  groundHeightAt,
  remoteIslandGroundHeight,
  SWAMP_AMBUSH_LAKE,
  type SolidObstacleCircle,
} from './rules';
import type {
  BiomeId,
  BiomeMapLayout,
  BoatIslandLayout,
  CaveEntranceLayout,
  ChestTier,
  FortressLayout,
  ObstacleCircle,
  Vec2,
} from './types';

export interface WorldChest {
  id: string;
  locationKey: string; // 'main' | caveId | islandId
  zoneName: string;
  label: string;
  tier: ChestTier;
  pos: THREE.Vector3;
  baseGold: number;
  baseCrowns: number;
  gold: number;
  crowns: number;
  opened: boolean;
  openProgress: number;
  group: THREE.Group;
  lid: THREE.Group;
  glow: THREE.Mesh;
}

export interface WorldResourceNode {
  id: string;
  locationKey: string;
  kind: 'gold' | 'crystal';
  pos: THREE.Vector3;
  hitsLeft: number;
  maxHits: number;
  goldPerHit: number;
  group: THREE.Group;
  hitBounce: number;
}

export interface WorldPortal {
  id: string;
  index: number;
  pos: THREE.Vector3;
  // Patio de la fortaleza, detrás de la puerta: de ahí sale el ejército. Sin fortaleza no hay.
  spawnPos?: Vec2;
  waypoints: Vec2[];
  musterIndex?: number;
  group: THREE.Group;
  // Remolino del portal; las puertas de una fortaleza no tienen.
  vortex: THREE.Mesh | null;
  pathGroup: THREE.Group;
  pathDots: THREE.InstancedMesh | null;
  pathSpots: Array<{ x: number; y: number; z: number; yaw: number }>;
}

export interface WorldCave {
  layout: CaveEntranceLayout;
  parentLocation: string; // 'main' | islandId
  entrancePos: THREE.Vector3;
  entranceGroup: THREE.Group;
  entranceCrystal: THREE.Mesh;
  roomGroup: THREE.Group;
  exitPortalPos: THREE.Vector3;
  exitVortex: THREE.Mesh;
  // Cuevas de varias salas: también se sale por donde se entró.
  extraExits?: Array<{ pos: THREE.Vector3; vortex: THREE.Mesh }>;
}

export interface WorldBoatIsland {
  layout: BoatIslandLayout;
  group: THREE.Group;
  dockPos: THREE.Vector3;
  boatAnchorPos: THREE.Vector3;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class WorldGenerator {
  public root = new THREE.Group();
  public surfaceGroup = new THREE.Group();
  public cavesRoot = new THREE.Group();

  public biomeId: BiomeId;
  public layout: BiomeMapLayout;
  // Forma propia de la isla principal; null en los biomas con la isla redonda de siempre.
  public shape: WorldShape | null;
  public chests: WorldChest[] = [];
  public resourceNodes: WorldResourceNode[] = [];
  public portals: WorldPortal[] = [];
  public caves: WorldCave[] = [];
  public boatIslands: WorldBoatIsland[] = [];
  public obstacles: ObstacleCircle[] = [];
  public solidObstaclesByLocation: Record<string, SolidObstacleCircle[]> = {};

  public mainDockPos = new THREE.Vector3();
  public mainBoatAnchorPos = new THREE.Vector3();
  public boatGroup!: THREE.Group;
  // Hacia dónde mira el barco (o el planeador) cuando está quieto en la isla principal.
  public boatRestYaw = 0;

  private waterMesh!: THREE.Mesh;
  private waterBaseY!: Float32Array;
  private campfireFlames: THREE.Mesh[] = [];
  private fortressFlames: THREE.Mesh[] = [];
  private fortressPortcullis: THREE.Group[] = [];
  private fortressGatesOpen = false;
  // Piezas de la fortaleza que caen en la batalla final, en coordenadas locales.
  private fortressBlocks: { mesh: THREE.InstancedMesh; spots: Array<{ x: number; y: number; z: number; yaw: number }> } | null = null;
  private fortressTowers: Array<{ parts: THREE.Mesh[]; x: number; z: number; obstacle: { x: number; z: number; radius: number } }> = [];
  private fortressBlockObstacles: Array<{ x: number; z: number; radius: number }> = [];
  private fortressBanners: THREE.Mesh[] = [];
  private fortressKeep: THREE.Group | null = null;
  private fortressSolids: Array<{ x: number; z: number; radius: number }> | null = null;
  private fortressBreaches: Array<{ gate: number; t: number }> = [];
  private keepFall = 0;
  private keepFalling = false;
  private lakeRippleRings: THREE.Mesh[] = [];
  private cultPortalVortices: THREE.Mesh[] = [];
  private lavaClock: LavaClock = { value: 0 };
  private volcanoPlume: VolcanoPlume | null = null;
  private foliageTrunkMesh: THREE.InstancedMesh | null = null;
  private foliageCrownMesh: THREE.InstancedMesh | null = null;
  private foliageCrownTopMesh: THREE.InstancedMesh | null = null;
  private treeBases: Array<{ x: number; y: number; z: number; scale: number; phase: number; rotY: number }> = [];

  private addSolidObstacle(locKey: string, x: number, z: number, radius: number): { x: number; z: number; radius: number } {
    if (!this.solidObstaclesByLocation[locKey]) {
      this.solidObstaclesByLocation[locKey] = [];
    }
    const obstacle = { x, z, radius };
    this.solidObstaclesByLocation[locKey].push(obstacle);
    return obstacle;
  }

  constructor(biomeId: BiomeId) {
    this.biomeId = biomeId;
    this.layout = getBiomeMapLayout(biomeId);
    this.shape = getWorldShape(biomeId);

    this.root.add(this.surfaceGroup);
    this.root.add(this.cavesRoot);

    this.buildTerrain();
    this.buildWaterOrLava();
    this.buildVolcanoScenery();
    if (this.layout.glide) this.buildGlideLedgeAndPortal(this.layout.glide);
    else this.buildHarborDockAndBoat();
    this.buildCaves();
    this.buildOuterZones();
    if (this.layout.fortress) this.buildFortress(this.layout.fortress);
    this.buildPortalsAndPaths();
    this.buildBridges();
    this.buildDangerZoneCairns();
    this.buildMountainPeaks();
    this.buildSwampPoolsAndProps();
    this.buildRuinsAndCampfires();
    this.buildVegetationAndRocks();
    this.buildRemoteBoatIslands();
  }

  private buildTerrain(): void {
    const biome = BIOMES[this.biomeId];
    const shape = this.shape;
    const bounds = shape ? shapeBounds(shape, 60) : { cx: 0, cz: 0, size: 360 };
    const size = bounds.size;
    const segs = shape ? Math.round(size / 3.5) : 104;
    const rings = getDangerRings(this.biomeId);
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    geo.translate(bounds.cx, 0, bounds.cz);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const cPrimary = new THREE.Color(biome.palette.groundPrimary);
    const cSecondary = new THREE.Color(biome.palette.groundSecondary);
    const cCliff = new THREE.Color(biome.palette.groundCliff);
    const cRoad = new THREE.Color(biome.palette.minimapRoad);
    const cMountainRock = new THREE.Color(this.biomeId === 'crater' ? 0x3b3136 : 0x6a737d);
    const cMountainSnow = new THREE.Color(this.biomeId === 'crater' ? 0x5c4246 : 0xdce7f5);
    const cSwampMud = new THREE.Color(this.biomeId === 'fjord' ? 0x4b6374 : this.biomeId === 'crater' ? 0x3a2a24 : 0x384d34);
    const cSwampDeep = new THREE.Color(this.biomeId === 'fjord' ? 0x2c4257 : this.biomeId === 'crater' ? 0x241816 : 0x233829);
    const cForestDeep = new THREE.Color(this.biomeId === 'fjord' ? 0x86a8ba : this.biomeId === 'crater' ? 0x45352d : 0x356e35);
    const cFrontierTint = new THREE.Color(this.biomeId === 'fjord' ? 0x9ab3cc : 0x5c6b3a);
    const cWildsTint = new THREE.Color(this.biomeId === 'fjord' ? 0x627796 : 0x4b422d);
    const cDarkTint = new THREE.Color(this.biomeId === 'crater' ? 0x3a181e : 0x2d2433);
    const cBattlefield = new THREE.Color(0x8f9a58);
    const cGlacier = new THREE.Color(0xe4f1fb);
    const cLakeIce = new THREE.Color(0xa9d6ee);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // La malla es el terreno; los puentes son modelos aparte.
      const y = shape ? shapeTerrainHeight(shape, x, z) : groundHeightAt(x, z, this.biomeId);
      pos.setY(i, y);

      const r = Math.hypot(x, z);
      const insideLand = shape ? coastDistance(shape, x, z) > 3 : r < biome.playableRadius - 3;
      const roadDist = insideLand && r > 6 ? this.distanceToNearestPortalPath(x, z) : 999;
      // En un mapa propio el camino se difumina en el borde para que la grilla no lo escalone.
      const nearRoad = !shape && roadDist < 3.6;
      const roadBlend = shape ? THREE.MathUtils.clamp((5.8 - roadDist) / 3.4, 0, 1) : 0;

      if (y < 0.15) {
        _color.copy(cCliff);
      } else if (nearRoad || (r > 5 && r < 9.5)) {
        _color.copy(cRoad);
      } else {
        const blend = (Math.sin(x * 0.1) * Math.cos(z * 0.1) + 1) * 0.5;
        _color.copy(cPrimary).lerp(cSecondary, blend);
        const region = getTerrainRegionAt(x, z, 'main', this.biomeId);

        if (shape?.volcano) {
          tintCraterGround(shape, x, z, rings.wildsEnd, _color);
        } else if (region.id === 'village') {
          _color.offsetHSL(0, 0.02, 0.03);
        } else if (region.id === 'mountains') {
          const rockFactor = Math.min(1, Math.max(0.24, (y - 2.2) / 3.2));
          _color.lerp(cMountainRock, rockFactor);
          if (y > 6.35) {
            _color.lerp(cMountainSnow, Math.min(0.78, (y - 6.35) / 1.65));
          }
        } else if (region.id === 'swamp') {
          const wetFactor = Math.min(1, Math.max(0.32, (1.45 - y) / 0.85));
          _color.lerp(cSwampMud, wetFactor);
          if (y < 0.92) {
            _color.lerp(cSwampDeep, Math.min(0.92, (0.92 - y) / 0.44));
          }
        } else if (region.id === 'forest') {
          _color.lerp(cForestDeep, 0.36 + Math.min(0.24, Math.max(0, (y - 1.6) * 0.14)));
        } else if (region.id === 'battlefield') {
          _color.lerp(cBattlefield, this.biomeId === 'fjord' ? 0.12 : 0.32);
        } else if (region.id === 'glacier') {
          // Hielo: plano y azul en el lago, blanco con grietas azules en los glaciares.
          const ice = shape?.iceFields?.find((f) => ellipseNorm(f, x, z) <= 1);
          if (ice?.flat) {
            _color.lerp(cLakeIce, 0.86 - Math.min(0.4, ellipseNorm(ice, x, z) * 0.3));
          } else {
            const crack = Math.abs(Math.sin(x * 0.21 + z * 0.07)) < 0.08 ? 0.35 : 0;
            _color.lerp(cGlacier, 0.82).lerp(cLakeIce, crack);
          }
        } else if (r <= rings.frontierEnd) {
          const fBlend = (r - rings.safeEnd) / (rings.frontierEnd - rings.safeEnd);
          _color.lerp(cFrontierTint, 0.2 * fBlend);
        } else if (r <= rings.wildsEnd) {
          const wBlend = (r - rings.frontierEnd) / (rings.wildsEnd - rings.frontierEnd);
          _color.lerp(cWildsTint, 0.2 + 0.24 * wBlend);
        } else {
          const dBlend = Math.min(1, (r - rings.wildsEnd) / 22);
          _color.lerp(cDarkTint, 0.34 + 0.28 * dBlend);
        }
        if (roadBlend > 0) _color.lerp(cRoad, roadBlend * 0.92);
      }

      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.04,
      flatShading: true,
      bumpMap: getSurfaceBumpTexture(),
      bumpScale: 0.06,
    });

    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.surfaceGroup.add(terrain);

    // Village plateau cobblestone ring trim around castle core
    const plazaRing = new THREE.Mesh(
      new THREE.RingGeometry(5.5, 9.2, 24),
      new THREE.MeshStandardMaterial({
        color: biome.palette.minimapRoad,
        roughness: 0.88,
        metalness: 0.05,
        flatShading: true,
      }),
    );
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.y = 1.63;
    plazaRing.receiveShadow = true;
    this.surfaceGroup.add(plazaRing);
  }

  private distanceToNearestPortalPath(x: number, z: number): number {
    let minD = 999;
    for (const portal of this.layout.portals) {
      // En un mapa propio la ruta empieza en la puerta de la fortaleza.
      const pts = this.shape ? [portal.pos, ...portal.waypoints] : portal.waypoints;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i].x;
        const az = pts[i].z;
        const bx = pts[i + 1].x;
        const bz = pts[i + 1].z;
        const abx = bx - ax;
        const abz = bz - az;
        const lenSq = abx * abx + abz * abz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq));
        const px = ax + abx * t;
        const pz = az + abz * t;
        const d = Math.hypot(x - px, z - pz);
        if (d < minD) minD = d;
      }
    }
    return minD;
  }

  private buildWaterOrLava(): void {
    const biome = BIOMES[this.biomeId];
    const geo = new THREE.PlaneGeometry(1400, 1400, 56, 56);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    this.waterBaseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.waterBaseY[i] = pos.getY(i);
    }

    const isLava = biome.liquidType === 'lava';
    const isIce = biome.liquidType === 'ice';
    const mat = new THREE.MeshStandardMaterial({
      color: biome.palette.waterColor,
      emissive: biome.palette.waterEmissive,
      emissiveIntensity: isLava ? 1.15 : isIce ? 0.25 : 0.12,
      roughness: isIce ? 0.16 : isLava ? 0.45 : 0.22,
      metalness: isIce ? 0.25 : 0.1,
      flatShading: true,
      transparent: !isLava,
      opacity: isIce ? 0.92 : isLava ? 1.0 : 0.88,
    });

    this.waterMesh = new THREE.Mesh(geo, this.shape?.volcano ? createLavaMaterial(this.lavaClock, { scale: 0.075, speed: 0.22 }) : mat);
    // En un mapa propio el agua se centra en la isla y lleva un fondo marino parejo debajo,
    // para que no se note dónde termina la malla del terreno. El clásico queda donde estaba.
    if (this.shape) {
      this.waterMesh.position.set(this.shape.coast.x, -0.35, this.shape.coast.z);
      const floorGeo = new THREE.PlaneGeometry(1400, 1400, 1, 1);
      floorGeo.rotateX(-Math.PI / 2);
      const floor = new THREE.Mesh(
        floorGeo,
        new THREE.MeshStandardMaterial({ color: biome.palette.groundCliff, roughness: 0.95, flatShading: true }),
      );
      floor.position.set(this.shape.coast.x, -2.3, this.shape.coast.z);
      this.surfaceGroup.add(floor);
    } else {
      this.waterMesh.position.set(0, -0.35, 95);
    }
    this.waterMesh.receiveShadow = true;
    this.surfaceGroup.add(this.waterMesh);
  }

  // Ríos y lago de lava, riscos de la cresta, humo y brasas del volcán.
  private buildVolcanoScenery(): void {
    const shape = this.shape;
    if (!shape?.volcano) return;
    this.surfaceGroup.add(buildLavaBodies(shape, this.lavaClock));
    const crags = calderaRimCrags(shape, (x, z) => this.distanceToNearestPortalPath(x, z), this.layout.glide?.launch);
    this.surfaceGroup.add(buildRimCrags(shape, crags));
    for (const c of crags) {
      this.obstacles.push({ x: c.x, z: c.z, radius: c.radius, kind: 'rock' });
      this.addSolidObstacle('main', c.x, c.z, c.radius * 0.85);
    }
    this.volcanoPlume = new VolcanoPlume(shape);
    this.surfaceGroup.add(this.volcanoPlume.group);
  }

  // Sin barco: saliente del planeador en la ladera del volcán y portal de llegada junto al castillo.
  private buildGlideLedgeAndPortal(glide: { launch: Vec2; returnPoint: Vec2 }): void {
    const lp = glide.launch;
    const ledgeY = groundHeightAt(lp.x, lp.z, this.biomeId);
    this.mainDockPos.set(lp.x, ledgeY, lp.z);
    const v = this.shape?.volcano;
    const yaw = this.layout.dockYaw ?? (v ? Math.atan2(lp.x - v.x, lp.z - v.z) : 0);
    const ledge = createGlideLedgeModel();
    ledge.position.set(lp.x, ledgeY - 0.75, lp.z);
    ledge.rotation.y = yaw;
    this.surfaceGroup.add(ledge);
    this.obstacles.push({ x: lp.x, z: lp.z, radius: 5.5, kind: 'dock' });

    this.mainBoatAnchorPos.set(lp.x + Math.sin(yaw) * 3, ledgeY + 0.1, lp.z + Math.cos(yaw) * 3);
    this.boatGroup = createGliderModel();
    this.boatGroup.position.copy(this.mainBoatAnchorPos);
    this.boatGroup.rotation.y = yaw;
    this.boatRestYaw = yaw;
    this.surfaceGroup.add(this.boatGroup);

    // El portal de las islas deja aquí, mirando al castillo.
    const rp = glide.returnPoint;
    this.addCultPortal(this.surfaceGroup, 'main', rp.x, groundHeightAt(rp.x, rp.z, this.biomeId), rp.z, Math.atan2(-rp.x, -rp.z));
    this.obstacles.push({ x: rp.x, z: rp.z, radius: 4.5, kind: 'dock' });
  }

  private addCultPortal(parent: THREE.Group, locKey: string, x: number, y: number, z: number, yaw: number): void {
    const portal = createCultPortalModel();
    portal.group.position.set(x, y - 0.1, z);
    portal.group.rotation.y = yaw;
    parent.add(portal.group);
    this.cultPortalVortices.push(portal.vortex);
    for (const side of [-1, 1]) {
      this.addSolidObstacle(locKey, x + Math.cos(yaw) * side * 2.3, z - Math.sin(yaw) * side * 2.3, 0.85);
    }
  }

  private buildHarborDockAndBoat(): void {
    const dp = this.layout.dockPos;
    const dockY = Math.max(0.2, groundHeightAt(dp.x, dp.z, this.biomeId));
    this.mainDockPos.set(dp.x, dockY, dp.z);

    const dock = createDockModel();
    // El barco sale hacia el mar: lejos del centro de la isla.
    const outwardYaw =
      this.layout.dockYaw ??
      (this.shape ? Math.atan2(dp.x - this.shape.coast.x, dp.z - this.shape.coast.z) : Math.atan2(dp.x, dp.z));
    dock.position.set(dp.x, dockY - 0.55, dp.z);
    dock.rotation.y = outwardYaw;
    this.surfaceGroup.add(dock);

    // Reserve dock area against building foundation placement
    this.obstacles.push({ x: dp.x, z: dp.z, radius: 5.5, kind: 'dock' });

    // Boat anchored right beside the end of the dock
    const anchorDist = 8.4;
    this.mainBoatAnchorPos.set(
      dp.x + Math.sin(outwardYaw) * anchorDist,
      -0.25,
      dp.z + Math.cos(outwardYaw) * anchorDist,
    );

    this.boatGroup = createBoatModel();
    this.boatGroup.position.copy(this.mainBoatAnchorPos);
    this.boatGroup.rotation.y = outwardYaw + Math.PI * 0.42;
    this.boatRestYaw = this.boatGroup.rotation.y;
    this.surfaceGroup.add(this.boatGroup);
  }

  private createCaveInstance(
    caveLayout: CaveEntranceLayout,
    entranceWorldPos: THREE.Vector3,
    parentGroup: THREE.Group,
    faceTargetX: number,
    faceTargetZ: number,
    registerMainObstacle: boolean,
  ): void {
    const biome = BIOMES[this.biomeId];
    const entrance = createCaveEntranceModel(biome.palette.accentGlow);
    entrance.group.position.copy(entranceWorldPos);
    entrance.group.rotation.y = Math.atan2(
      faceTargetX - entranceWorldPos.x,
      faceTargetZ - entranceWorldPos.z,
    );
    parentGroup.add(entrance.group);

    if (registerMainObstacle) {
      this.obstacles.push({
        x: entranceWorldPos.x,
        z: entranceWorldPos.z,
        radius: 5.4,
        kind: 'cave',
      });
    }

    const room: ReturnType<typeof createCaveRoomModel> & {
      extraExits?: Array<{ pos: THREE.Vector3; vortex: THREE.Mesh }>;
    } = caveLayout.system
      ? createCaveSystemModel(caveLayout.system, biome.palette.accentGlow, this.lavaClock)
      : createCaveRoomModel(caveLayout.roomRadius, biome.palette.accentGlow);
    room.group.visible = false;
    this.cavesRoot.add(room.group);
    for (const p of caveLayout.system?.pillars ?? []) {
      this.addSolidObstacle(caveLayout.id, p.x, p.z, p.r + 0.2);
    }

    caveLayout.chests.forEach((cDef) => {
      const chestModel = createChestModel(cDef.tier);
      chestModel.group.position.set(cDef.localPos.x, 0, cDef.localPos.z);
      chestModel.group.rotation.y = Math.atan2(-cDef.localPos.x, -cDef.localPos.z);
      room.group.add(chestModel.group);

      this.chests.push({
        id: cDef.id,
        locationKey: caveLayout.id,
        zoneName: caveLayout.name,
        label: cDef.label || caveLayout.name,
        tier: cDef.tier,
        pos: new THREE.Vector3(cDef.localPos.x, 0, cDef.localPos.z),
        baseGold: cDef.gold,
        baseCrowns: cDef.crowns,
        gold: cDef.gold,
        crowns: cDef.crowns,
        opened: false,
        openProgress: 0,
        group: chestModel.group,
        lid: chestModel.lid,
        glow: chestModel.glow,
      });
    });

    caveLayout.resourceNodes.forEach((n, idx) => {
      const nodeModel = createResourceNodeModel(n.kind);
      nodeModel.position.set(n.localPos.x, 0, n.localPos.z);
      room.group.add(nodeModel);

      this.resourceNodes.push({
        id: `res_${caveLayout.id}_${idx}`,
        locationKey: caveLayout.id,
        kind: n.kind,
        pos: new THREE.Vector3(n.localPos.x, 0, n.localPos.z),
        hitsLeft: n.hits,
        maxHits: n.hits,
        goldPerHit: n.goldPerHit,
        group: nodeModel,
        hitBounce: 0,
      });
    });

    this.caves.push({
      layout: caveLayout,
      parentLocation: caveLayout.parentLocation,
      entrancePos: entranceWorldPos.clone(),
      entranceGroup: entrance.group,
      entranceCrystal: entrance.crystal,
      roomGroup: room.group,
      exitPortalPos: room.exitPortalPos,
      exitVortex: room.exitVortex,
      extraExits: room.extraExits,
    });
  }

  private buildCaves(): void {
    this.caves = [];
    for (const caveLayout of this.layout.caves) {
      const cy = groundHeightAt(caveLayout.entrancePos.x, caveLayout.entrancePos.z, this.biomeId);
      this.createCaveInstance(
        caveLayout,
        new THREE.Vector3(caveLayout.entrancePos.x, cy, caveLayout.entrancePos.z),
        this.surfaceGroup,
        0,
        0,
        true,
      );
    }
  }

  private buildOuterZones(): void {
    this.layout.outerZones.forEach((zone, zIdx) => {
      const chestY = groundHeightAt(zone.chestPos.x, zone.chestPos.z, this.biomeId);
      const chestModel = createChestModel(zone.chestTier);
      chestModel.group.position.set(zone.chestPos.x, chestY, zone.chestPos.z);
      chestModel.group.rotation.y = Math.atan2(-zone.chestPos.x, -zone.chestPos.z);
      this.surfaceGroup.add(chestModel.group);

      this.obstacles.push({ x: zone.chestPos.x, z: zone.chestPos.z, radius: 2.8, kind: 'chest' });
      this.addSolidObstacle('main', zone.chestPos.x, zone.chestPos.z, 1.0);

      this.chests.push({
        id: `chest_${zIdx}`,
        locationKey: 'main',
        zoneName: zone.name,
        label: zone.name,
        tier: zone.chestTier,
        pos: new THREE.Vector3(zone.chestPos.x, chestY, zone.chestPos.z),
        baseGold: zone.chestGold,
        baseCrowns: zone.chestCrowns,
        gold: zone.chestGold,
        crowns: zone.chestCrowns,
        opened: false,
        openProgress: 0,
        group: chestModel.group,
        lid: chestModel.lid,
        glow: chestModel.glow,
      });

      zone.resourceNodes.forEach((n, nIdx) => {
        const ny = groundHeightAt(n.pos.x, n.pos.z, this.biomeId);
        const nodeModel = createResourceNodeModel(n.kind);
        nodeModel.position.set(n.pos.x, ny, n.pos.z);
        this.surfaceGroup.add(nodeModel);

        this.obstacles.push({ x: n.pos.x, z: n.pos.z, radius: 2.3, kind: 'rock' });
        this.addSolidObstacle('main', n.pos.x, n.pos.z, 0.95);

        this.resourceNodes.push({
          id: `res_main_${zIdx}_${nIdx}`,
          locationKey: 'main',
          kind: n.kind,
          pos: new THREE.Vector3(n.pos.x, ny, n.pos.z),
          hitsLeft: n.hits,
          maxHits: n.hits,
          goldPerHit: n.goldPerHit,
          group: nodeModel,
          hitBounce: 0,
        });
      });
    });
  }

  private buildPortalsAndPaths(): void {
    const biome = BIOMES[this.biomeId];
    const hasFortress = !!this.layout.fortress;
    this.portals = [];

    const dotGeo = new THREE.BoxGeometry(0.75, 0.16, 1.85);
    const dotMat = new THREE.MeshStandardMaterial({
      color: 0xff2b38,
      emissive: 0xff1e2c,
      emissiveIntensity: 1.55,
      roughness: 0.25,
      transparent: true,
      opacity: 0.92,
      flatShading: true,
    });

    this.layout.portals.forEach((p) => {
      const py = groundHeightAt(p.pos.x, p.pos.z, this.biomeId);
      let group: THREE.Group;
      let vortex: THREE.Mesh | null = null;
      if (hasFortress) {
        // Puerta de la fortaleza: el obstáculo y el modelo ya los pone buildFortress.
        group = new THREE.Group();
        group.position.set(p.pos.x, py, p.pos.z);
      } else {
        const portalObj = createEnemyPortalModel(biome.palette.accentGlow);
        portalObj.group.position.set(p.pos.x, py, p.pos.z);
        portalObj.group.rotation.y = Math.atan2(-p.pos.x, -p.pos.z);
        group = portalObj.group;
        vortex = portalObj.vortex;
        this.obstacles.push({ x: p.pos.x, z: p.pos.z, radius: 4.8, kind: 'portal' });
      }
      this.surfaceGroup.add(group);

      // Marcas rojas del camino de ataque: una sola malla instanciada por ruta.
      const pathSpots: WorldPortal['pathSpots'] = [];
      for (let i = 0; i < p.waypoints.length - 1; i++) {
        const a = p.waypoints[i];
        const b = p.waypoints[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        const steps = Math.max(2, Math.floor(segLen / 3.4));
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        for (let k = 0; k < steps; k++) {
          const t = (k + 0.5) / steps;
          const dx = a.x + (b.x - a.x) * t;
          const dz = a.z + (b.z - a.z) * t;
          if (Math.hypot(dx, dz) < 7.0) continue;
          pathSpots.push({ x: dx, y: groundHeightAt(dx, dz, this.biomeId) + 0.14, z: dz, yaw });
        }
      }
      const pathGroup = new THREE.Group();
      let pathDots: THREE.InstancedMesh | null = null;
      if (pathSpots.length > 0) {
        pathDots = new THREE.InstancedMesh(dotGeo, dotMat, pathSpots.length);
        pathSpots.forEach((sp, idx) => {
          _dummy.position.set(sp.x, sp.y, sp.z);
          _dummy.rotation.set(0, sp.yaw, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          pathDots!.setMatrixAt(idx, _dummy.matrix);
        });
        pathDots.computeBoundingSphere();
        pathGroup.add(pathDots);
      }
      this.surfaceGroup.add(pathGroup);

      this.portals.push({
        id: p.id,
        index: p.index,
        pos: new THREE.Vector3(p.pos.x, py, p.pos.z),
        spawnPos: this.layout.fortress ? this.courtyardBehindGate(this.layout.fortress, p.pos) : undefined,
        waypoints: p.waypoints,
        musterIndex: p.musterIndex,
        group,
        vortex,
        pathGroup,
        pathDots,
        pathSpots,
      });
    });
  }

  private courtyardBehindGate(f: FortressLayout, gate: Vec2): Vec2 {
    const g = fortressGateOnWall(f, gate);
    const len = Math.hypot(g.x, g.z) || 1;
    return { x: f.pos.x + g.x - (g.x / len) * 4, z: f.pos.z + g.z - (g.z / len) * 4 };
  }

  // Las puertas se levantan de noche mientras sale el ejército.
  public setFortressGatesOpen(open: boolean): void {
    this.fortressGatesOpen = open;
  }

  // La puerta cae con la muralla de los lados: se puede entrar por la brecha.
  public breakFortressGate(gate: number): void {
    if (this.fortressBreaches.some((b) => b.gate === gate)) return;
    const f = this.layout.fortress;
    const g = f && fortressGates(this.layout)[gate];
    if (!f || !g) return;
    this.fortressSolids ??= [...(this.solidObstaclesByLocation.main ?? [])];
    this.fortressBreaches.push({ gate, t: 0 });
    const fallen = new Set<object>();
    this.fortressBlocks?.spots.forEach((s, i) => {
      if (Math.hypot(s.x - g.x, s.z - g.z) < FINAL_BATTLE.breachHalfWidth) fallen.add(this.fortressBlockObstacles[i]);
    });
    for (const t of this.fortressTowers) if (Math.hypot(t.x - g.x, t.z - g.z) < FINAL_BATTLE.breachHalfWidth) fallen.add(t.obstacle);
    this.solidObstaclesByLocation.main = this.solidObstaclesByLocation.main.filter((o) => !fallen.has(o));
  }

  public collapseFortressKeep(): void {
    this.keepFalling = true;
  }

  // Deja la fortaleza entera otra vez (al reintentar el día).
  public restoreFortress(): void {
    if (this.fortressSolids) this.solidObstaclesByLocation.main = this.fortressSolids;
    this.fortressSolids = null;
    this.fortressBreaches = [];
    this.keepFalling = false;
    this.keepFall = 0;
    if (this.fortressKeep) {
      this.fortressKeep.position.y = 0;
      this.fortressKeep.rotation.z = 0;
    }
    this.fortressPortcullis.forEach((d) => (d.rotation.x = 0));
    this.writeFortressDamage();
  }

  // Los tramos caídos quedan como escombros bajos; las torres y el estandarte se hunden.
  private writeFortressDamage(): void {
    const gates = fortressGates(this.layout);
    const fallAt = (x: number, z: number): number => {
      let fall = 0;
      for (const b of this.fortressBreaches) {
        const g = gates[b.gate];
        if (Math.hypot(x - g.x, z - g.z) < FINAL_BATTLE.breachHalfWidth) fall = Math.max(fall, b.t);
      }
      return fall;
    };
    const blocks = this.fortressBlocks;
    if (blocks) {
      blocks.spots.forEach((s, i) => {
        const fall = fallAt(s.x, s.z);
        _dummy.position.set(s.x, s.y, s.z);
        _dummy.rotation.set(0, s.yaw + fall * ((i % 5) - 2) * 0.25, fall * ((i % 3) - 1) * 0.12);
        _dummy.scale.set(1, 1 - fall * (0.82 + (i % 3) * 0.05), 1 + fall * 0.5);
        _dummy.updateMatrix();
        blocks.mesh.setMatrixAt(i, _dummy.matrix);
      });
      blocks.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const t of this.fortressTowers) {
      const fall = fallAt(t.x, t.z);
      for (const part of t.parts) {
        part.position.y = (part.userData.restY as number) - fall * 8.6;
        part.rotation.z = fall * 0.3;
      }
    }
    this.fortressBanners.forEach((b) => (b.visible = fallAt(b.position.x, b.position.z) < 0.4));
  }

  private updateFortressDamage(dt: number): void {
    if (this.fortressBreaches.some((b) => b.t < 1)) {
      for (const b of this.fortressBreaches) {
        b.t = Math.min(1, b.t + dt / 0.9);
        const door = this.fortressPortcullis[b.gate];
        if (door) door.rotation.x = b.t * b.t * (Math.PI / 2 - 0.06);
      }
      this.writeFortressDamage();
    }
    if (this.keepFalling && this.keepFall < 1 && this.fortressKeep) {
      this.keepFall = Math.min(1, this.keepFall + dt / FINAL_BATTLE.collapseSeconds);
      const k = this.keepFall * this.keepFall;
      this.fortressKeep.position.y = -k * 15;
      this.fortressKeep.rotation.z = Math.sin(this.keepFall * 40) * 0.012 * (1 - this.keepFall) + k * 0.12;
    }
  }

  // Fortaleza enemiga: recinto amurallado con torres, torreón central y una abertura por cada ruta.
  private buildFortress(f: FortressLayout): void {
    const group = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: 0.92, flatShading: true });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2f2a27, roughness: 0.95, flatShading: true });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x5b1a1a, roughness: 0.8, flatShading: true });
    const bannerMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0x3b0a0a,
      emissiveIntensity: 0.4,
      roughness: 0.7,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xffb703,
      emissive: 0xf97316,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      flatShading: true,
    });
    const groundAt = (lx: number, lz: number) => groundHeightAt(f.pos.x + lx, f.pos.z + lz, this.biomeId);
    const gates = fortressGates(this.layout);
    const hw = f.width / 2;
    const hd = f.depth / 2;

    // Murallas: bloques cada 2,4 m por el perímetro, sin tapar las puertas.
    const blocks: Array<{ x: number; z: number; yaw: number }> = [];
    const sides: Array<[Vec2, Vec2]> = [
      [{ x: -hw, z: -hd }, { x: hw, z: -hd }],
      [{ x: hw, z: -hd }, { x: hw, z: hd }],
      [{ x: hw, z: hd }, { x: -hw, z: hd }],
      [{ x: -hw, z: hd }, { x: -hw, z: -hd }],
    ];
    for (const [a, b] of sides) {
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.round(len / 2.4);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        if (gates.some((g) => Math.hypot(g.x - x, g.z - z) < 4.6)) continue;
        blocks.push({ x, z, yaw });
      }
    }
    const blockGeo = new THREE.BoxGeometry(2.55, 5.2, 1.7);
    blockGeo.translate(0, 2.2, 0);
    const wallMesh = new THREE.InstancedMesh(blockGeo, stoneMat, blocks.length);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    blocks.forEach((bk, idx) => {
      _dummy.position.set(bk.x, groundAt(bk.x, bk.z), bk.z);
      _dummy.rotation.set(0, bk.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      wallMesh.setMatrixAt(idx, _dummy.matrix);
      this.fortressBlockObstacles.push(this.addSolidObstacle('main', f.pos.x + bk.x, f.pos.z + bk.z, 1.35));
    });
    this.fortressBlocks = { mesh: wallMesh, spots: blocks.map((bk) => ({ ...bk, y: groundAt(bk.x, bk.z) })) };
    wallMesh.computeBoundingSphere();
    group.add(wallMesh);

    const addTower = (lx: number, lz: number, radius: number, height: number) => {
      const y = groundAt(lx, lz);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.88, radius, height, 8), stoneMat);
      body.position.set(lx, y + height / 2 - 0.4, lz);
      body.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.15, height * 0.38, 8), roofMat);
      roof.position.set(lx, y + height + height * 0.19 - 0.4, lz);
      roof.castShadow = true;
      group.add(body, roof);
      for (const part of [body, roof]) part.userData.restY = part.position.y;
      const obstacle = this.addSolidObstacle('main', f.pos.x + lx, f.pos.z + lz, radius + 0.2);
      this.fortressTowers.push({ parts: [body, roof], x: lx, z: lz, obstacle });
    };
    addTower(-hw, -hd, 3.0, 10);
    addTower(hw, -hd, 3.0, 10);
    addTower(hw, hd, 3.0, 10);
    addTower(-hw, hd, 3.0, 10);

    // Torres de cada puerta, con estandarte y braseros.
    for (const g of gates) {
      const onSideX = Math.abs(Math.abs(g.x) - hw) < 0.01;
      const ax = onSideX ? 0 : 5.4;
      const az = onSideX ? 5.4 : 0;
      addTower(g.x - ax, g.z - az, 2.1, 7.5);
      addTower(g.x + ax, g.z + az, 2.1, 7.5);
      const out = Math.atan2(g.x, g.z);
      // Rastrillo: barras con travesaños, a lo ancho de la abertura.
      const portcullis = new THREE.Group();
      for (let k = -3; k <= 3; k++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.6, 0.28), darkMat);
        bar.position.set(k * 1.0, 2.3, 0);
        portcullis.add(bar);
      }
      for (const h of [1.0, 2.4, 3.8]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.24, 0.34), darkMat);
        cross.position.y = h;
        portcullis.add(cross);
      }
      portcullis.position.set(g.x, groundAt(g.x, g.z), g.z);
      portcullis.rotation.order = 'YXZ';
      portcullis.rotation.y = onSideX ? Math.PI / 2 : 0;
      portcullis.userData.closedY = portcullis.position.y;
      group.add(portcullis);
      this.fortressPortcullis.push(portcullis);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.6), bannerMat);
      banner.position.set(g.x, groundAt(g.x, g.z) + 5.6, g.z);
      banner.rotation.y = out;
      group.add(banner);
      this.fortressBanners.push(banner);
      for (const sgn of [-1, 1]) {
        const bx = g.x + Math.sin(out) * 2.6 + sgn * (onSideX ? 0 : 3.2);
        const bz = g.z + Math.cos(out) * 2.6 + sgn * (onSideX ? 3.2 : 0);
        const by = groundAt(bx, bz);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.35, 1.3, 6), darkMat);
        bowl.position.set(bx, by + 0.65, bz);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 5), flameMat);
        flame.position.set(bx, by + 1.9, bz);
        group.add(bowl, flame);
        this.fortressFlames.push(flame);
      }
    }

    // Torreón central.
    const keepY = groundAt(0, -3);
    const keep = new THREE.Mesh(new THREE.BoxGeometry(15, 11, 12), darkMat);
    keep.position.set(0, keepY + 5.1, -3);
    keep.castShadow = true;
    keep.receiveShadow = true;
    const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(10.5, 6, 4), roofMat);
    keepRoof.position.set(0, keepY + 13.6, -3);
    keepRoof.rotation.y = Math.PI / 4;
    keepRoof.castShadow = true;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2, 9, 6), stoneMat);
    spire.position.set(4.5, keepY + 15, -6);
    this.fortressKeep = new THREE.Group();
    this.fortressKeep.add(keep, keepRoof, spire);
    group.add(this.fortressKeep);
    for (const lx of [-2.2, 2.2]) this.addSolidObstacle('main', f.pos.x + lx, f.pos.z - 3, 5.6);

    group.position.set(f.pos.x, 0, f.pos.z);
    this.surfaceGroup.add(group);
    this.obstacles.push({ x: f.pos.x, z: f.pos.z, radius: Math.hypot(hw, hd) + 6, kind: 'rock' });
  }

  /**
   * Places stone boundary waystones with runic crystal caps along the 3 danger-ring
   * transitions (Frontier 42m, Wilds 76m, Darklands 106m) so the player visually
   * feels leaving safety and stepping into hostile territory in 3D.
   */
  // Puentes de madera sobre los fiordos: tabla con rampa en cada orilla, barandas y pilotes en el agua.
  private buildBridges(): void {
    const shape = this.shape;
    if (!shape?.bridges?.length) return;
    // Sobre la lava, puentes de piedra; sobre el agua, de madera.
    const stone = !!shape.lavaRivers?.length;
    const deckMat = new THREE.MeshStandardMaterial({ color: stone ? 0x4a3f3c : 0x7a5534, roughness: 0.9, flatShading: true });
    const railMat = new THREE.MeshStandardMaterial({ color: stone ? 0x2f2826 : 0x5b3d24, roughness: 0.92, flatShading: true });
    for (const br of shape.bridges) {
      this.surfaceGroup.add(this.createBridgeModel(shape, br, deckMat, railMat));
    }
  }

  private createBridgeModel(
    shape: WorldShape,
    br: ShapeBridge,
    deckMat: THREE.Material,
    railMat: THREE.Material,
  ): THREE.Group {
    const group = new THREE.Group();
    const dx = br.b.x - br.a.x;
    const dz = br.b.z - br.a.z;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const nx = dz / len;
    const nz = -dx / len;
    const segs = Math.max(8, Math.ceil(len / 2));
    const half = br.width / 2;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const y0 = bridgeDeckY(shape, br, t0);
      const y1 = bridgeDeckY(shape, br, t1);
      const segLen = len / segs;
      const pitch = Math.atan2(y1 - y0, segLen);
      const mx = br.a.x + dx * ((t0 + t1) / 2);
      const mz = br.a.z + dz * ((t0 + t1) / 2);
      const my = (y0 + y1) / 2;
      // Tablones atravesados, con una rendija entre uno y otro.
      const plank = new THREE.Mesh(new THREE.BoxGeometry(br.width, 0.28, segLen / Math.cos(pitch) - 0.12), deckMat);
      plank.position.set(mx, my - 0.1, mz);
      plank.rotation.set(0, yaw, 0, 'YXZ');
      plank.rotateX(-pitch);
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);
      // Barandas a los dos lados.
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, segLen / Math.cos(pitch) + 0.05), railMat);
        rail.position.set(mx + nx * side * (half - 0.15), my + 1.0, mz + nz * side * (half - 0.15));
        rail.rotation.set(0, yaw, 0, 'YXZ');
        rail.rotateX(-pitch);
        group.add(rail);
      }
    }
    // Postes de las barandas y pilotes que bajan al fondo del fiordo.
    const postGeo = new THREE.BoxGeometry(0.3, 1, 0.3);
    const step = 4;
    for (let m = 0; m <= len + 0.01; m += step) {
      const t = m / len;
      const deck = bridgeDeckY(shape, br, t);
      const px = br.a.x + dx * t;
      const pz = br.a.z + dz * t;
      const ground = shapeTerrainHeight(shape, px, pz);
      for (const side of [-1, 1]) {
        const sx = px + nx * side * (half - 0.15);
        const sz = pz + nz * side * (half - 0.15);
        const post = new THREE.Mesh(postGeo, railMat);
        post.scale.set(1, 1.15, 1);
        post.position.set(sx, deck + 0.5, sz);
        group.add(post);
        const pileTop = deck - 0.2;
        const pileBottom = Math.min(ground, -2.4);
        if (m > BRIDGE_RAMP * 0.6 && m < len - BRIDGE_RAMP * 0.6 && pileTop - pileBottom > 0.4) {
          const pile = new THREE.Mesh(postGeo, railMat);
          pile.scale.set(1.5, pileTop - pileBottom, 1.5);
          pile.position.set(sx, (pileTop + pileBottom) / 2, sz);
          pile.castShadow = true;
          group.add(pile);
        }
      }
    }
    return group;
  }

  // Borde del lago de la emboscada: hielo roto en el Fiordo, rocas de basalto en el Cráter.
  private buildLakeRim(lake: { x: number; z: number; outerRadius: number; waterY: number }): void {
    const basalt = !!this.shape?.volcano;
    const shardGeo = new THREE.CylinderGeometry(1, 1, 1, 5);
    const shardMat = new THREE.MeshStandardMaterial({
      color: basalt ? 0x2b2422 : 0xdff1fb,
      roughness: basalt ? 0.9 : 0.25,
      metalness: 0.05,
      transparent: !basalt,
      opacity: basalt ? 1 : 0.92,
      flatShading: true,
    });
    const count = 34;
    const shards = new THREE.InstancedMesh(shardGeo, shardMat, count);
    for (let i = 0; i < count; i++) {
      const k = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      const a = (i / count) * Math.PI * 2 + k * 0.3;
      const r = lake.outerRadius - 1.5 + k * 4.5;
      const x = lake.x + Math.cos(a) * r;
      const z = lake.z + Math.sin(a) * r;
      const y = Math.max(lake.waterY + 0.05, groundHeightAt(x, z, this.biomeId));
      _dummy.position.set(x, y + 0.08, z);
      _dummy.rotation.set((k - 0.5) * 0.5, a, (k - 0.5) * 0.35);
      _dummy.scale.set(1.2 + k * 1.8, 0.22 + k * 0.18, 0.9 + k * 1.2);
      _dummy.updateMatrix();
      shards.setMatrixAt(i, _dummy.matrix);
    }
    shards.computeBoundingSphere();
    shards.receiveShadow = true;
    this.surfaceGroup.add(shards);
  }

  private buildDangerZoneCairns(): void {
    const radii = getDangerRings(this.biomeId);
    // En un mapa propio los anillos son grandes: un mojón cada ~28 m (solo los que caen en tierra).
    const countFor = (radius: number, legacy: number) =>
      this.shape ? Math.max(legacy, Math.round((Math.PI * 2 * radius) / 28)) : legacy;
    const rings: Array<{ radius: number; count: number; crystalHex: number }> = [
      { radius: radii.safeEnd, count: countFor(radii.safeEnd, 8), crystalHex: 0xfacc15 },
      { radius: radii.frontierEnd, count: countFor(radii.frontierEnd, 10), crystalHex: 0xf97316 },
      { radius: radii.wildsEnd, count: countFor(radii.wildsEnd, 12), crystalHex: 0xef4444 },
    ];

    const pillarGeo = new THREE.CylinderGeometry(0.32, 0.52, 2.3, 5);
    pillarGeo.translate(0, 1.15, 0);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x5c6470,
      roughness: 0.9,
      flatShading: true,
    });

    const crystalGeo = new THREE.OctahedronGeometry(0.42, 0);
    crystalGeo.translate(0, 2.75, 0);

    const placements: Array<{ x: number; y: number; z: number; yaw: number; hex: number }> = [];
    for (const ring of rings) {
      for (let i = 0; i < ring.count; i++) {
        const ang = (i / ring.count) * Math.PI * 2 + 0.22;
        const x = Math.cos(ang) * ring.radius;
        const z = Math.sin(ang) * ring.radius;
        if (this.distanceToNearestPortalPath(x, z) < 4.5) continue;
        if (this.shape && coastDistance(this.shape, x, z) < this.shape.playableInset + 2) continue;
        if (this.shape && lavaDistance(this.shape, x, z) < 4) continue;
        const fort = this.layout.fortress;
        if (fort && Math.abs(x - fort.pos.x) < fort.width / 2 + 8 && Math.abs(z - fort.pos.z) < fort.depth / 2 + 8) continue;
        if (this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + 3.2)) continue;
        const y = groundHeightAt(x, z, this.biomeId);
        if (y < 0.3) continue;
        placements.push({ x, y, z, yaw: Math.atan2(-x, -z), hex: ring.crystalHex });
        this.obstacles.push({ x, z, radius: 1.4, kind: 'rock' });
      }
    }

    if (placements.length === 0) return;

    const pillarMesh = new THREE.InstancedMesh(pillarGeo, pillarMat, placements.length);
    pillarMesh.castShadow = true;
    pillarMesh.receiveShadow = true;

    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x442211,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      flatShading: true,
    });
    const crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, placements.length);

    placements.forEach((p, idx) => {
      _dummy.position.set(p.x, p.y - 0.08, p.z);
      _dummy.rotation.set(0, p.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      pillarMesh.setMatrixAt(idx, _dummy.matrix);
      crystalMesh.setMatrixAt(idx, _dummy.matrix);
      _color.setHex(p.hex);
      crystalMesh.setColorAt(idx, _color);
    });

    pillarMesh.computeBoundingSphere();
    crystalMesh.computeBoundingSphere();
    this.surfaceGroup.add(pillarMesh, crystalMesh);
  }

  /**
   * Outer Horizon Cliff Crags placed strictly along the unreachable northern/NW
   * coastal cliff rim (r = 131..140m, well beyond playableRadius = 124m) so the
   * climbable Mountain Plateau has dramatic alpine backdrop with ZERO fake cones
   * inside the playable battleground.
   */
  // Riscos en la costa de la meseta (en un mapa propio) o en el borde norte (isla redonda).
  private cliffCrags(): Array<{ x: number; z: number; radius: number; height: number; rot: number }> {
    const shape = this.shape;
    if (!shape) {
      return [
        { x: -116, z: -64, radius: 9.5, height: 15.0, rot: 0.4 },
        { x: -94, z: -102, radius: 10.5, height: 17.5, rot: 1.3 },
        { x: -58, z: -124, radius: 11.5, height: 19.0, rot: 2.1 },
        { x: -18, z: -134, radius: 12.0, height: 20.5, rot: 0.9 },
        { x: 24, z: -133, radius: 11.0, height: 18.0, rot: 2.6 },
        { x: 64, z: -119, radius: 9.8, height: 15.5, rot: 1.7 },
      ];
    }
    const crags: Array<{ x: number; z: number; radius: number; height: number; rot: number }> = [];
    const plateau = shape.plateau;
    if (!plateau) return crags;
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      // Justo fuera de la zona caminable, sobre el acantilado.
      const r = coastRadiusAt(shape, a) - shape.playableInset + 5;
      const x = shape.coast.x + Math.cos(a) * r;
      const z = shape.coast.z + Math.sin(a) * r;
      if (ellipseNorm(plateau, x, z) > 1.25) continue;
      if (crags.some((c) => Math.hypot(c.x - x, c.z - z) < 20)) continue;
      const k = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const f = Math.abs(k);
      crags.push({ x, z, radius: 8.5 + f * 3.5, height: 14 + f * 7, rot: f * Math.PI * 2 });
    }
    return crags;
  }

  private buildMountainPeaks(): void {
    const rimCrags = this.cliffCrags();

    const rockColor = this.biomeId === 'crater' ? 0x3b2d30 : this.biomeId === 'fjord' ? 0x5c6f82 : 0x5d6772;
    const capColor = this.biomeId === 'crater' ? 0x8a3022 : 0xe8f1fc;
    const baseMat = new THREE.MeshStandardMaterial({
      color: rockColor,
      roughness: 0.92,
      flatShading: true,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: capColor,
      emissive: this.biomeId === 'crater' ? 0x451208 : 0x000000,
      emissiveIntensity: this.biomeId === 'crater' ? 0.55 : 0,
      roughness: 0.72,
      flatShading: true,
    });

    for (const pk of rimCrags) {
      const gy = Math.max(0.2, groundHeightAt(pk.x, pk.z, this.biomeId));
      const group = new THREE.Group();
      group.position.set(pk.x, gy - 2.2, pk.z);
      group.rotation.y = pk.rot;

      const bodyGeo = new THREE.ConeGeometry(pk.radius, pk.height, 6);
      bodyGeo.translate(0, pk.height * 0.5, 0);
      const body = new THREE.Mesh(bodyGeo, baseMat);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const capH = pk.height * 0.34;
      const capGeo = new THREE.ConeGeometry(pk.radius * 0.36, capH, 6);
      capGeo.translate(0, pk.height - capH * 0.48, 0);
      const cap = new THREE.Mesh(capGeo, capMat);
      group.add(cap);

      this.surfaceGroup.add(group);
    }
  }

  /**
   * Murky SW Swamp Basin & Wadeable Ambush Lake:
   * - Centerpiece Ambush Lake at (-64, 54) where monsters burst out of the water
   *   when the Hero wades to the center!
   * - Animated translucent water ripple rings, boardwalk planks, and glowing marsh mushrooms.
   */
  private buildSwampPoolsAndProps(): void {
    const lakeMat = new THREE.MeshStandardMaterial({
      color: this.biomeId === 'crater' ? 0x7c2d12 : this.biomeId === 'fjord' ? 0x2d6a8a : 0x1e6b5b,
      emissive: this.biomeId === 'crater' ? 0x431407 : 0x0b3b32,
      emissiveIntensity: 0.5,
      roughness: 0.16,
      metalness: 0.22,
      transparent: true,
      opacity: 0.82,
      flatShading: true,
    });

    // 1. Lago de la emboscada del mapa (los adornos se ubican relativos a él)
    const lake = getAmbushLake(this.biomeId);
    const lakeDx = lake.x - SWAMP_AMBUSH_LAKE.x;
    const lakeDz = lake.z - SWAMP_AMBUSH_LAKE.z;
    const lakeGeo = new THREE.CircleGeometry(lake.outerRadius + 0.6, 24);
    lakeGeo.rotateX(-Math.PI / 2);
    const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
    lakeMesh.position.set(lake.x, lake.waterY, lake.z);
    lakeMesh.receiveShadow = true;
    this.surfaceGroup.add(lakeMesh);

    // Animated pulsing ripple rings in the center of the lake (visual lure/clue!)
    this.lakeRippleRings = [];
    const rippleMat = new THREE.MeshBasicMaterial({
      color: this.biomeId === 'crater' ? 0xfb923c : 0x5eead4,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < 2; i++) {
      const rGeo = new THREE.RingGeometry(2.6 + i * 2.8, 3.15 + i * 2.8, 24);
      rGeo.rotateX(-Math.PI / 2);
      const rMesh = new THREE.Mesh(rGeo, rippleMat.clone());
      rMesh.position.set(lake.x, lake.waterY + 0.04 + i * 0.01, lake.z);
      this.surfaceGroup.add(rMesh);
      this.lakeRippleRings.push(rMesh);
    }

    // Mapa propio sin pantano: solo el lago con su borde (hielo roto o basalto).
    if (this.shape && !this.shape.swamp) {
      this.buildLakeRim(lake);
      return;
    }

    // Secondary shallow marsh pools around the Swamp Basin
    const poolMat = new THREE.MeshStandardMaterial({
      color: this.biomeId === 'crater' ? 0x6b2c1a : this.biomeId === 'fjord' ? 0x4b7794 : 0x2b5f4e,
      emissive: this.biomeId === 'crater' ? 0x3b1208 : 0x0f2d26,
      emissiveIntensity: 0.36,
      roughness: 0.22,
      metalness: 0.14,
      transparent: true,
      opacity: 0.78,
      flatShading: true,
    });
    const sw = this.shape?.swamp;
    const secondaryPools: Array<{ x: number; z: number; rx: number; rz: number }> = sw
      ? [
          { x: sw.x + 30, z: sw.z + 22, rx: 11, rz: 9 },
          { x: sw.x - 28, z: sw.z - 8, rx: 10, rz: 8 },
          { x: sw.x + 2, z: sw.z + 40, rx: 13, rz: 10 },
        ]
      : [
          { x: -36, z: 74, rx: 11, rz: 9 },
          { x: -86, z: 32, rx: 10, rz: 8 },
          { x: -64, z: 90, rx: 13, rz: 10 },
        ];
    for (const pl of secondaryPools) {
      const geo = new THREE.CircleGeometry(1, 12);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, poolMat);
      mesh.scale.set(pl.rx, 1, pl.rz);
      mesh.position.set(pl.x, 0.84, pl.z);
      mesh.receiveShadow = true;
      this.surfaceGroup.add(mesh);
    }

    // Wooden boardwalk planks leading from the village edge right up to the Swamp Ambush Lake shore
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x6b4b2e, roughness: 0.9, flatShading: true });
    const plankGeo = new THREE.BoxGeometry(2.6, 0.16, 0.72);
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const px = -36 - t * 14 + lakeDx;
      const pz = 34 + t * 10 + lakeDz;
      const py = Math.max(0.98, groundHeightAt(px, pz, this.biomeId) + 0.08);
      const plank = new THREE.Mesh(plankGeo, plankMat);
      plank.position.set(px, py, pz);
      plank.rotation.y = Math.PI * 0.25 + (i % 2 === 0 ? 0.04 : -0.04);
      plank.receiveShadow = true;
      this.surfaceGroup.add(plank);
    }

    // Glowing Marsh Mushrooms ringing the Ambush Lake shoreline & Swamp Basin
    const stemGeo = new THREE.CylinderGeometry(0.12, 0.18, 0.55, 5);
    stemGeo.translate(0, 0.27, 0);
    const capGeo = new THREE.ConeGeometry(0.55, 0.36, 6);
    capGeo.translate(0, 0.62, 0);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0xd6d3c4, roughness: 0.85, flatShading: true });
    const glowCapMat = new THREE.MeshStandardMaterial({
      color: this.biomeId === 'crater' ? 0xf97316 : 0x2dd4bf,
      emissive: this.biomeId === 'crater' ? 0xea580c : 0x14b8a6,
      emissiveIntensity: 0.85,
      roughness: 0.35,
      flatShading: true,
    });

    const shrooms: Array<{ x: number; z: number; s: number }> = [
      { x: -46, z: 46, s: 1.05 },
      { x: -54, z: 36, s: 1.15 },
      { x: -76, z: 38, s: 1.1 },
      { x: -84, z: 54, s: 1.2 },
      { x: -78, z: 70, s: 1.15 },
      { x: -60, z: 74, s: 1.25 },
      { x: -45, z: 62, s: 1.0 },
      { x: -34, z: 62, s: 0.95 },
      { x: -72, z: 28, s: 0.9 },
      { x: -88, z: 66, s: 1.15 },
    ];
    const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, shrooms.length);
    const capInst = new THREE.InstancedMesh(capGeo, glowCapMat, shrooms.length);
    shrooms.forEach((m, idx) => {
      const mx = m.x + lakeDx;
      const mz = m.z + lakeDz;
      const y = groundHeightAt(mx, mz, this.biomeId);
      _dummy.position.set(mx, Math.max(0.82, y), mz);
      _dummy.rotation.set(0, idx * 1.1, 0);
      _dummy.scale.set(m.s, m.s, m.s);
      _dummy.updateMatrix();
      stemInst.setMatrixAt(idx, _dummy.matrix);
      capInst.setMatrixAt(idx, _dummy.matrix);
    });
    stemInst.computeBoundingSphere();
    capInst.computeBoundingSphere();
    this.surfaceGroup.add(stemInst, capInst);
  }

  /**
   * Ancient Stone Ruin Arches, Broken Pillars, Fallen Forest Logs, and Flickering
   * Enemy Campfires next to outer zones so exploration feels rich and handcrafted.
   */
  private buildRuinsAndCampfires(): void {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: this.biomeId === 'crater' ? 0x4b3f44 : 0x7b818a,
      roughness: 0.9,
      flatShading: true,
    });
    const logMat = new THREE.MeshStandardMaterial({ color: this.shape?.volcano ? 0x2e2321 : 0x5c3c22, roughness: 0.92, flatShading: true });
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xffb703,
      emissive: 0xf97316,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      flatShading: true,
    });

    // 1. Flickering Campfires near outer chest zones
    this.campfireFlames = [];
    for (const zone of this.layout.outerZones) {
      const fx = zone.chestPos.x + (zone.chestPos.x >= 0 ? -4.2 : 4.2);
      const fz = zone.chestPos.z + (zone.chestPos.z >= 0 ? -3.4 : 3.4);
      const fy = groundHeightAt(fx, fz, this.biomeId);
      if (fy < 0.65) continue;

      const camp = new THREE.Group();
      camp.position.set(fx, fy, fz);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.18, 5, 8), stoneMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12;
      camp.add(ring);

      const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.3, 5), logMat);
      log1.rotation.z = Math.PI / 2;
      log1.rotation.y = 0.5;
      log1.position.y = 0.18;
      camp.add(log1);

      const log2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.3, 5), logMat);
      log2.rotation.z = Math.PI / 2;
      log2.rotation.y = -0.8;
      log2.position.y = 0.2;
      camp.add(log2);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 5), flameMat);
      flame.position.y = 0.72;
      camp.add(flame);
      this.campfireFlames.push(flame);

      this.surfaceGroup.add(camp);
    }

    // 2. Ancient Stone Ruin Arches & Pillars scattered through Frontier / Wilds / Ruins
    const ruinSpots: Array<{ x: number; z: number; yaw: number; arch: boolean }> = this.shape?.ruinSpots ?? [
      { x: 46, z: 36, yaw: 0.6, arch: true },
      { x: 78, z: -26, yaw: 1.4, arch: true },
      { x: -64, z: -12, yaw: 0.2, arch: true },
      { x: 24, z: 76, yaw: 2.1, arch: true },
      { x: -20, z: 86, yaw: 0.9, arch: false },
      { x: 88, z: 54, yaw: 1.8, arch: false },
      { x: -94, z: 12, yaw: 0.4, arch: true },
    ];

    for (const sp of ruinSpots) {
      if (this.distanceToNearestPortalPath(sp.x, sp.z) < 4.5) continue;
      if (this.obstacles.some((o) => Math.hypot(o.x - sp.x, o.z - sp.z) < o.radius + 3.5)) continue;
      const y = groundHeightAt(sp.x, sp.z, this.biomeId);
      if (y < 0.7) continue;

      const g = new THREE.Group();
      g.position.set(sp.x, y - 0.1, sp.z);
      g.rotation.y = sp.yaw;

      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.6, 0.85), stoneMat);
      pL.position.set(-1.6, 1.8, 0);
      pL.castShadow = true;
      pL.receiveShadow = true;
      g.add(pL);

      const pR = new THREE.Mesh(new THREE.BoxGeometry(0.85, sp.arch ? 3.6 : 2.1, 0.85), stoneMat);
      pR.position.set(1.6, sp.arch ? 1.8 : 1.05, 0);
      pR.castShadow = true;
      pR.receiveShadow = true;
      g.add(pR);

      if (sp.arch) {
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.72, 0.95), stoneMat);
        lintel.position.set(0, 3.8, 0);
        lintel.rotation.z = 0.04;
        lintel.castShadow = true;
        g.add(lintel);
      }

      this.surfaceGroup.add(g);
      this.obstacles.push({ x: sp.x, z: sp.z, radius: 2.3, kind: 'rock' });
      // Solid pillar colliders on BOTH left and right stone pillars (arch opening stays walkable!)
      const cosR = Math.cos(sp.yaw);
      const sinR = Math.sin(sp.yaw);
      this.addSolidObstacle('main', sp.x - 1.6 * cosR, sp.z + 1.6 * sinR, 0.68);
      this.addSolidObstacle('main', sp.x + 1.6 * cosR, sp.z - 1.6 * sinR, 0.68);
    }

    // 3. Fallen mossy logs in the Ancient Forest (East/SE)
    const logSpots: Array<{ x: number; z: number; yaw: number }> = this.shape?.logSpots ?? [
      { x: 48, z: 12, yaw: 0.4 },
      { x: 66, z: 28, yaw: 1.5 },
      { x: 58, z: -18, yaw: 2.2 },
      { x: 84, z: 16, yaw: 0.9 },
      { x: 72, z: 46, yaw: 2.6 },
    ];
    const fallenGeo = new THREE.CylinderGeometry(0.32, 0.38, 3.6, 6);
    fallenGeo.rotateZ(Math.PI / 2);
    for (const lg of logSpots) {
      if (this.distanceToNearestPortalPath(lg.x, lg.z) < 4.2) continue;
      const y = groundHeightAt(lg.x, lg.z, this.biomeId);
      const mesh = new THREE.Mesh(fallenGeo, logMat);
      mesh.position.set(lg.x, y + 0.25, lg.z);
      mesh.rotation.y = lg.yaw;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.surfaceGroup.add(mesh);
    }
  }

  private buildVegetationAndRocks(): void {
    const biome = BIOMES[this.biomeId];

    let seed = this.biomeId === 'emerald' ? 1337 : this.biomeId === 'fjord' ? 4201 : 9001;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const shape = this.shape;
    const lake = getAmbushLake(this.biomeId);
    const fortress = this.layout.fortress;
    const isSpotClear = (x: number, z: number): boolean => {
      if (shape) {
        if (Math.hypot(x, z) < 32) return false;
        if (coastDistance(shape, x, z) < shape.playableInset + 4.5) return false;
        if (Math.hypot(x - lake.x, z - lake.z) < lake.outerRadius + 2.5) return false;
        if (
          fortress &&
          Math.abs(x - fortress.pos.x) < fortress.width / 2 + 10 &&
          Math.abs(z - fortress.pos.z) < fortress.depth / 2 + 10
        ) {
          return false;
        }
        if (this.distanceToNearestPortalPath(x, z) < 5.4) return false;
        if (lavaDistance(shape, x, z) < 5) return false;
        const v = shape.volcano;
        if (v && Math.hypot(x - v.x, z - v.z) < v.rimRadius + 4) return false;
        for (const obs of this.obstacles) {
          if (Math.hypot(x - obs.x, z - obs.z) < obs.radius + 3.4) return false;
        }
        return true;
      }
      const r = Math.hypot(x, z);
      // Keep the inner village meadow open (r < 32) for spacious building & maneuvering
      if (r < 32 || r > biome.playableRadius - 4.5) return false;
      // Keep the wadeable Swamp Ambush Lake completely open!
      if (
        Math.hypot(x - SWAMP_AMBUSH_LAKE.x, z - SWAMP_AMBUSH_LAKE.z) <
        SWAMP_AMBUSH_LAKE.outerRadius + 2.5
      ) {
        return false;
      }
      if (this.distanceToNearestPortalPath(x, z) < 5.4) return false;
      for (const obs of this.obstacles) {
        if (Math.hypot(x - obs.x, z - obs.z) < obs.radius + 3.4) return false;
      }
      return true;
    };

    // Punto al azar: en un mapa propio, sobre el rectángulo de la isla; si no, en el disco clásico.
    const bounds = shape ? shapeBounds(shape, 0) : null;
    const samplePoint = (minDist: number, span: number): { x: number; z: number } => {
      if (bounds) {
        return {
          x: bounds.cx + (rand() - 0.5) * bounds.size,
          z: bounds.cz + (rand() - 0.5) * bounds.size,
        };
      }
      const angle = rand() * Math.PI * 2;
      const dist = minDist + rand() * span;
      return { x: Math.cos(angle) * dist, z: Math.sin(angle) * dist };
    };
    const treeTarget = shape ? 820 : 255;
    const treeAttempts = shape ? 7000 : 1500;

    // Árboles low-poly (más densos en el Bosque Antiguo, escasos en el Campo de Batalla)
    this.treeBases = [];
    const burntTrees: BurntTree[] = [];
    for (let attempt = 0; attempt < treeAttempts && this.treeBases.length + burntTrees.length < treeTarget; attempt++) {
      const { x, z } = samplePoint(33, biome.playableRadius - 38);
      if (!isSpotClear(x, z)) continue;

      const region = getTerrainRegionAt(x, z, 'main', this.biomeId);
      // El campo de batalla queda limpio: ahí será la batalla final.
      if (region.id === 'battlefield') continue;
      if (region.id === 'glacier') continue;
      if (shape?.volcano && region.id === 'mountains' && rand() < 0.8) continue;
      const minSpacing = region.id === 'forest' ? 3.5 : region.id === 'mountains' ? 6.2 : 4.7;
      if (this.treeBases.some((t) => Math.hypot(t.x - x, t.z - z) < minSpacing)) continue;
      if (burntTrees.some((t) => Math.hypot(t.x - x, t.z - z) < minSpacing)) continue;

      const y = groundHeightAt(x, z, this.biomeId);
      // Keep deep swamp water open while letting mossy trees frame swamp banks
      if (y < 0.88) continue;
      // Sparse alpine pines on the snowy upper mountain plateau
      if (region.id === 'mountains' && y > 6.6 && rand() < 0.65) continue;

      const scale =
        region.id === 'forest'
          ? 1.05 + rand() * 0.55
          : region.id === 'swamp'
            ? 0.82 + rand() * 0.42
            : 0.85 + rand() * 0.48;
      const phase = rand() * Math.PI * 2;
      const rotY = rand() * Math.PI * 2;
      // En el Bosque Calcinado, la ceniza y el volcán solo quedan troncos quemados.
      if (shape?.volcano && (region.id === 'forest' || region.id === 'ash' || region.id === 'mountains')) {
        burntTrees.push({ x, y, z, scale, rotY });
      } else {
        this.treeBases.push({ x, y, z, scale, phase, rotY });
      }
      this.obstacles.push({ x, z, radius: 1.55 * scale, kind: 'tree' });
      this.addSolidObstacle('main', x, z, 0.56 * scale);
    }

    if (burntTrees.length > 0) this.surfaceGroup.add(buildBurntTrees(burntTrees));

    const treeCount = this.treeBases.length;
    if (treeCount > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 1.5, 5);
      trunkGeo.translate(0, 0.75, 0);
      const trunkMat = new THREE.MeshStandardMaterial({
        color: this.biomeId === 'crater' ? 0x2b2223 : 0x6b4528,
        roughness: 0.92,
        flatShading: true,
      });

      const crown1Geo = new THREE.ConeGeometry(1.55, 2.6, 6);
      crown1Geo.translate(0, 2.55, 0);
      const crown2Geo = new THREE.ConeGeometry(1.12, 2.2, 6);
      crown2Geo.translate(0, 4.05, 0);

      const foliageMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.04,
        flatShading: true,
      });

      this.foliageTrunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
      this.foliageCrownMesh = new THREE.InstancedMesh(crown1Geo, foliageMat, treeCount);
      this.foliageCrownTopMesh = new THREE.InstancedMesh(crown2Geo, foliageMat, treeCount);

      this.foliageTrunkMesh.castShadow = true;
      this.foliageCrownMesh.castShadow = true;
      this.foliageCrownTopMesh.castShadow = true;
      this.foliageCrownMesh.receiveShadow = true;

      const c1 = new THREE.Color(biome.palette.foliagePrimary);
      const c2 = new THREE.Color(biome.palette.foliageSecondary);
      const snowTint = new THREE.Color(0xdbeafe);
      const swampLeaf = new THREE.Color(this.biomeId === 'crater' ? 0x4a332b : 0x2e4d3a);
      const forestLeaf = new THREE.Color(this.biomeId === 'fjord' ? 0x4d7a6e : 0x1e6b34);

      this.treeBases.forEach((t, i) => {
        _dummy.position.set(t.x, t.y - 0.05, t.z);
        _dummy.rotation.set(0, t.rotY, 0);
        _dummy.scale.set(t.scale, t.scale, t.scale);
        _dummy.updateMatrix();
        this.foliageTrunkMesh!.setMatrixAt(i, _dummy.matrix);
        this.foliageCrownMesh!.setMatrixAt(i, _dummy.matrix);
        this.foliageCrownTopMesh!.setMatrixAt(i, _dummy.matrix);

        const region = getTerrainRegionAt(t.x, t.z, 'main', this.biomeId);
        _color.copy(c1).lerp(c2, rand());
        if (region.id === 'swamp') {
          _color.lerp(swampLeaf, 0.58);
        } else if (region.id === 'forest') {
          _color.lerp(forestLeaf, 0.42);
        }
        this.foliageCrownMesh!.setColorAt(i, _color);
        if (this.biomeId === 'fjord' || (region.id === 'mountains' && t.y > 5.0)) {
          _color.lerp(snowTint, 0.48);
        } else {
          _color.offsetHSL(0, 0.04, 0.06);
        }
        this.foliageCrownTopMesh!.setColorAt(i, _color);
      });

      this.foliageTrunkMesh.computeBoundingSphere();
      this.foliageCrownMesh.computeBoundingSphere();
      this.foliageCrownTopMesh.computeBoundingSphere();

      this.surfaceGroup.add(this.foliageTrunkMesh, this.foliageCrownMesh, this.foliageCrownTopMesh);
    }

    // Rocas low-poly
    const rockTarget = shape ? 320 : 120;
    const rockAttempts = shape ? 2600 : 620;
    const rocks: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
    for (let attempt = 0; attempt < rockAttempts && rocks.length < rockTarget; attempt++) {
      const { x, z } = samplePoint(31, biome.playableRadius - 36);
      if (!isSpotClear(x, z)) continue;
      if (this.treeBases.some((t) => Math.hypot(t.x - x, t.z - z) < 3.4)) continue;
      if (burntTrees.some((t) => Math.hypot(t.x - x, t.z - z) < 3.4)) continue;
      const y = groundHeightAt(x, z, this.biomeId);
      if (y < 0.1) continue;
      // Pocas rocas sobre el hielo (morrenas sueltas), ninguna en el lago congelado.
      const rockRegion = getTerrainRegionAt(x, z, 'main', this.biomeId);
      if (rockRegion.id === 'battlefield') continue;
      if (rockRegion.id === 'glacier' && (shape?.iceFields?.some((f) => f.flat && ellipseNorm(f, x, z) <= 1) || rand() < 0.7)) continue;
      const sx = 0.8 + rand() * 1.25;
      const sz = 0.8 + rand() * 1.25;
      rocks.push({
        x,
        y,
        z,
        sx,
        sy: 0.6 + rand() * 1.45,
        sz,
        rot: rand() * Math.PI * 2,
      });
      this.obstacles.push({ x, z, radius: Math.max(sx, sz) * 1.25, kind: 'rock' });
      this.addSolidObstacle('main', x, z, Math.max(sx, sz) * 0.84);
    }

    if (rocks.length > 0) {
      const rockGeo =
        this.biomeId === 'crater'
          ? new THREE.OctahedronGeometry(1.1, 0)
          : new THREE.DodecahedronGeometry(1.0, 0);
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: this.biomeId === 'crater' ? 0.55 : 0.88,
        metalness: this.biomeId === 'crater' ? 0.1 : 0.06,
        flatShading: true,
      });
      const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
      rockMesh.castShadow = true;
      rockMesh.receiveShadow = true;

      const baseRockColor = new THREE.Color(biome.palette.rockColor);
      rocks.forEach((rk, i) => {
        _dummy.position.set(rk.x, rk.y + rk.sy * 0.32, rk.z);
        _dummy.rotation.set(rand() * 0.4, rk.rot, rand() * 0.4);
        _dummy.scale.set(rk.sx, rk.sy, rk.sz);
        _dummy.updateMatrix();
        rockMesh.setMatrixAt(i, _dummy.matrix);

        _color.copy(baseRockColor).offsetHSL(0, 0, (rand() - 0.5) * 0.12);
        rockMesh.setColorAt(i, _color);
      });
      rockMesh.computeBoundingSphere();
      this.surfaceGroup.add(rockMesh);
    }
  }

  private buildRemoteBoatIslands(): void {
    const biome = BIOMES[this.biomeId];
    this.boatIslands = [];

    const cPrimary = new THREE.Color(biome.palette.groundPrimary);
    const cSecondary = new THREE.Color(biome.palette.groundSecondary);
    const cCliff = new THREE.Color(biome.palette.groundCliff);

    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 1.5, 5);
    trunkGeo.translate(0, 0.75, 0);
    const crown1Geo = new THREE.ConeGeometry(1.55, 2.6, 6);
    crown1Geo.translate(0, 2.55, 0);
    const crown2Geo = new THREE.ConeGeometry(1.12, 2.15, 6);
    crown2Geo.translate(0, 4.0, 0);
    const rockGeo =
      this.biomeId === 'crater'
        ? new THREE.OctahedronGeometry(1.1, 0)
        : new THREE.DodecahedronGeometry(1.0, 0);

    const trunkMat = new THREE.MeshStandardMaterial({
      color: this.biomeId === 'crater' ? 0x2b2223 : 0x6b4528,
      roughness: 0.92,
      flatShading: true,
    });
    const crownMat = new THREE.MeshStandardMaterial({
      color: biome.palette.foliagePrimary,
      roughness: 0.82,
      flatShading: true,
    });
    const crownTopMat = new THREE.MeshStandardMaterial({
      color: biome.palette.foliageSecondary,
      roughness: 0.82,
      flatShading: true,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: biome.palette.rockColor,
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true,
    });

    let seed = this.biomeId === 'emerald' ? 7717 : this.biomeId === 'fjord' ? 8821 : 9931;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (const isl of this.layout.boatIslands) {
      const group = new THREE.Group();
      this.surfaceGroup.add(group);

      // Massive Main-Island-Sized sculpted terrain mesh (without Castle)
      const meshSize = isl.radius * 2.35;
      const geo = new THREE.PlaneGeometry(meshSize, meshSize, 48, 48);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(pos.count * 3);

      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const lz = pos.getZ(i);
        const y = remoteIslandGroundHeight(lx, lz, isl.radius);
        pos.setY(i, y);

        if (y < 0.25) {
          _color.copy(cCliff);
        } else {
          const blend = (Math.sin(lx * 0.14) * Math.cos(lz * 0.14) + 1) * 0.5;
          _color.copy(cPrimary).lerp(cSecondary, blend);
          _color.offsetHSL(0, 0.04, -0.02);
        }
        colors[i * 3] = _color.r;
        colors[i * 3 + 1] = _color.g;
        colors[i * 3 + 2] = _color.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const terrain = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.9,
          metalness: 0.05,
          flatShading: true,
        }),
      );
      terrain.position.set(isl.center.x, 0, isl.center.z);
      terrain.receiveShadow = true;
      group.add(terrain);

      const dockWorldX = isl.center.x + isl.dockPos.x;
      const dockWorldZ = isl.center.z + isl.dockPos.z;
      const dockY = Math.max(0.3, remoteIslandGroundHeight(isl.dockPos.x, isl.dockPos.z, isl.radius));
      const dockPos = new THREE.Vector3(dockWorldX, dockY, dockWorldZ);

      const towardMainYaw = Math.atan2(this.mainDockPos.x - dockWorldX, this.mainDockPos.z - dockWorldZ);
      let boatAnchorPos: THREE.Vector3;
      if (this.layout.glide) {
        // Portal del Culto en el lugar del muelle; el planeador aterriza a un lado.
        this.addCultPortal(group, isl.id, dockWorldX, dockY, dockWorldZ, towardMainYaw);
        const sideX = dockWorldX + Math.cos(towardMainYaw) * 8;
        const sideZ = dockWorldZ - Math.sin(towardMainYaw) * 8;
        boatAnchorPos = new THREE.Vector3(
          sideX,
          remoteIslandGroundHeight(sideX - isl.center.x, sideZ - isl.center.z, isl.radius) + 0.1,
          sideZ,
        );
      } else {
        const dock = createDockModel();
        dock.position.set(dockWorldX, dockY - 0.55, dockWorldZ);
        dock.rotation.y = towardMainYaw;
        group.add(dock);
        boatAnchorPos = new THREE.Vector3(
          dockWorldX + Math.sin(towardMainYaw) * 8.2,
          -0.25,
          dockWorldZ + Math.cos(towardMainYaw) * 8.2,
        );
      }

      // Build this Remote Island's 2 Large Subterranean Caverns!
      for (const caveLayout of isl.caves) {
        const cwx = isl.center.x + caveLayout.entrancePos.x;
        const cwz = isl.center.z + caveLayout.entrancePos.z;
        const cwy = remoteIslandGroundHeight(caveLayout.entrancePos.x, caveLayout.entrancePos.z, isl.radius);
        this.createCaveInstance(
          caveLayout,
          new THREE.Vector3(cwx, cwy, cwz),
          group,
          isl.center.x,
          isl.center.z,
          false,
        );
      }

      // Build tiered & Boss-guarded chests on the Remote Island
      isl.chests.forEach((cDef) => {
        const cx = isl.center.x + cDef.localPos.x;
        const cz = isl.center.z + cDef.localPos.z;
        const cy = remoteIslandGroundHeight(cDef.localPos.x, cDef.localPos.z, isl.radius);
        const chestModel = createChestModel(cDef.tier);
        chestModel.group.position.set(cx, cy, cz);
        chestModel.group.rotation.y = Math.atan2(dockWorldX - cx, dockWorldZ - cz);
        group.add(chestModel.group);

        this.chests.push({
          id: cDef.id,
          locationKey: isl.id,
          zoneName: isl.name,
          label: cDef.label || isl.name,
          tier: cDef.tier,
          pos: new THREE.Vector3(cx, cy, cz),
          baseGold: cDef.gold,
          baseCrowns: cDef.crowns,
          gold: cDef.gold,
          crowns: cDef.crowns,
          opened: false,
          openProgress: 0,
          group: chestModel.group,
          lid: chestModel.lid,
          glow: chestModel.glow,
        });
        this.addSolidObstacle(isl.id, cx, cz, 1.0);
      });

      // Resource veins on Remote Island
      isl.resourceNodes.forEach((n, idx) => {
        const nx = isl.center.x + n.localPos.x;
        const nz = isl.center.z + n.localPos.z;
        const ny = remoteIslandGroundHeight(n.localPos.x, n.localPos.z, isl.radius);
        const nodeModel = createResourceNodeModel(n.kind);
        nodeModel.position.set(nx, ny, nz);
        group.add(nodeModel);

        this.resourceNodes.push({
          id: `res_${isl.id}_${idx}`,
          locationKey: isl.id,
          kind: n.kind,
          pos: new THREE.Vector3(nx, ny, nz),
          hitsLeft: n.hits,
          maxHits: n.hits,
          goldPerHit: n.goldPerHit,
          group: nodeModel,
          hitBounce: 0,
        });
        this.addSolidObstacle(isl.id, nx, nz, 0.95);
      });

      // Helper to keep trees & rocks clear of landmarks, camps & caves
      const isIslandSpotClear = (lx: number, lz: number): boolean => {
        if (Math.hypot(lx, lz) > isl.radius - 10) return false;
        if (Math.hypot(lx - isl.dockPos.x, lz - isl.dockPos.z) < 12) return false;
        for (const ch of isl.chests) {
          if (Math.hypot(lx - ch.localPos.x, lz - ch.localPos.z) < 11) return false;
        }
        for (const cv of isl.caves) {
          if (Math.hypot(lx - cv.entrancePos.x, lz - cv.entrancePos.z) < 11) return false;
        }
        for (const rn of isl.resourceNodes) {
          if (Math.hypot(lx - rn.localPos.x, lz - rn.localPos.z) < 6) return false;
        }
        return true;
      };

      // Instanced dense Low-Poly forest (~74 trees) & boulders (~38 rocks)
      const islTrees: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [];
      for (let attempt = 0; attempt < 380 && islTrees.length < 74; attempt++) {
        const a = rand() * Math.PI * 2;
        const d = 10 + rand() * (isl.radius - 20);
        const lx = Math.cos(a) * d;
        const lz = Math.sin(a) * d;
        if (!isIslandSpotClear(lx, lz)) continue;
        const wx = isl.center.x + lx;
        const wz = isl.center.z + lz;
        if (islTrees.some((t) => Math.hypot(t.x - wx, t.z - wz) < 5.5)) continue;
        const wy = remoteIslandGroundHeight(lx, lz, isl.radius);
        if (wy < 0.35) continue;
        const scale = 0.9 + rand() * 0.45;
        islTrees.push({ x: wx, y: wy, z: wz, scale, rotY: rand() * Math.PI * 2 });
        this.addSolidObstacle(isl.id, wx, wz, 0.56 * scale);
      }

      if (islTrees.length > 0) {
        const tMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, islTrees.length);
        const c1Mesh = new THREE.InstancedMesh(crown1Geo, crownMat, islTrees.length);
        const c2Mesh = new THREE.InstancedMesh(crown2Geo, crownTopMat, islTrees.length);
        islTrees.forEach((t, idx) => {
          _dummy.position.set(t.x, t.y - 0.05, t.z);
          _dummy.rotation.set(0, t.rotY, 0);
          _dummy.scale.setScalar(t.scale);
          _dummy.updateMatrix();
          tMesh.setMatrixAt(idx, _dummy.matrix);
          c1Mesh.setMatrixAt(idx, _dummy.matrix);
          c2Mesh.setMatrixAt(idx, _dummy.matrix);
        });
        tMesh.computeBoundingSphere();
        c1Mesh.computeBoundingSphere();
        c2Mesh.computeBoundingSphere();
        group.add(tMesh, c1Mesh, c2Mesh);
      }

      const islRocks: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
      for (let attempt = 0; attempt < 220 && islRocks.length < 38; attempt++) {
        const a = rand() * Math.PI * 2;
        const d = 8 + rand() * (isl.radius - 18);
        const lx = Math.cos(a) * d;
        const lz = Math.sin(a) * d;
        if (!isIslandSpotClear(lx, lz)) continue;
        const wy = remoteIslandGroundHeight(lx, lz, isl.radius);
        if (wy < 0.3) continue;
        const sx = 0.8 + rand() * 1.2;
        const sz = 0.8 + rand() * 1.2;
        const wx = isl.center.x + lx;
        const wz = isl.center.z + lz;
        islRocks.push({
          x: wx,
          y: wy,
          z: wz,
          sx,
          sy: 0.6 + rand() * 1.4,
          sz,
          rot: rand() * Math.PI * 2,
        });
        this.addSolidObstacle(isl.id, wx, wz, Math.max(sx, sz) * 0.84);
      }

      if (islRocks.length > 0) {
        const rMesh = new THREE.InstancedMesh(rockGeo, rockMat, islRocks.length);
        islRocks.forEach((rk, idx) => {
          _dummy.position.set(rk.x, rk.y + rk.sy * 0.3, rk.z);
          _dummy.rotation.set(0.15, rk.rot, 0.15);
          _dummy.scale.set(rk.sx, rk.sy, rk.sz);
          _dummy.updateMatrix();
          rMesh.setMatrixAt(idx, _dummy.matrix);
        });
        rMesh.computeBoundingSphere();
        group.add(rMesh);
      }

      this.boatIslands.push({
        layout: isl,
        group,
        dockPos,
        boatAnchorPos,
      });
    }
  }

  /**
   * Every 3 Days: Refills all chests across Main Island, all 6 Caves & both
   * Remote Islands with escalating gold/crowns, and regenerates resource veins!
   */
  public refillChestsAndResourcesForCycle(cycle: number): void {
    const { rewardMult } = getChestCycleScaling(cycle);
    for (const c of this.chests) {
      c.opened = false;
      c.openProgress = 0;
      c.lid.rotation.x = 0;
      c.glow.visible = true;
      c.gold = Math.round(c.baseGold * rewardMult);
      c.crowns = Math.max(1, Math.round(c.baseCrowns * rewardMult));
    }
    for (const n of this.resourceNodes) {
      n.hitsLeft = n.maxHits;
      n.group.visible = true;
      n.group.scale.set(1, 1, 1);
      n.hitBounce = 0;
    }
  }

  /**
   * Restores chest opened/closed state & scaling cleanly for Day Checkpoint Retry.
   */
  public syncChestsToCheckpoint(openedIds: Set<string>, cycle: number): void {
    const { rewardMult } = getChestCycleScaling(cycle);
    for (const c of this.chests) {
      c.gold = Math.round(c.baseGold * rewardMult);
      c.crowns = Math.max(1, Math.round(c.baseCrowns * rewardMult));
      const isOpened = openedIds.has(c.id);
      c.opened = isOpened;
      c.openProgress = isOpened ? 1 : 0;
      c.lid.rotation.x = isOpened ? -1.45 : 0;
      c.glow.visible = !isOpened;
    }
  }

  // Sin lista (partidas guardadas antiguas) todas las minas quedan llenas.
  public restoreResourceNodes(hits: number[] | undefined): void {
    this.resourceNodes.forEach((n, i) => {
      n.hitsLeft = Math.min(n.maxHits, hits?.[i] ?? n.maxHits);
      n.group.visible = n.hitsLeft > 0;
      n.group.scale.set(1, 1, 1);
      n.hitBounce = 0;
    });
  }

  public getCaveById(id: string): WorldCave | undefined {
    return this.caves.find((c) => c.layout.id === id);
  }

  public getBoatIslandById(id: string): WorldBoatIsland | undefined {
    return this.boatIslands.find((b) => b.layout.id === id);
  }

  public setActiveCaveRoom(caveId: string | null): void {
    this.surfaceGroup.visible = caveId === null;
    for (const c of this.caves) {
      c.roomGroup.visible = c.layout.id === caveId;
    }
  }

  public setActiveWarningPortals(activeIndices: Set<number>, visible: boolean): void {
    for (const p of this.portals) {
      p.pathGroup.visible = visible && activeIndices.has(p.index);
    }
  }

  public update(dt: number, elapsed: number, nightBlend: number, isSailing = false): void {
    const biome = BIOMES[this.biomeId];
    this.lavaClock.value = elapsed;
    if (this.surfaceGroup.visible) this.volcanoPlume?.update(elapsed);
    if (this.surfaceGroup.visible && biome.liquidType !== 'ice') {
      const pos = this.waterMesh.geometry.attributes.position as THREE.BufferAttribute;
      const amp = biome.liquidType === 'lava' ? 0.14 : 0.24;
      const speed = biome.liquidType === 'lava' ? 1.1 : 1.8;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const wave = Math.sin(x * 0.06 + elapsed * speed) * Math.cos(z * 0.06 + elapsed * speed * 0.8) * amp;
        pos.setY(i, this.waterBaseY[i] + wave);
      }
      pos.needsUpdate = true;
    }

    // Subtle wind sway on tree crowns
    if (this.surfaceGroup.visible && this.foliageCrownMesh && this.foliageCrownTopMesh) {
      for (let i = 0; i < this.treeBases.length; i++) {
        const t = this.treeBases[i];
        const sway = Math.sin(elapsed * 1.45 + t.phase) * 0.04;
        _dummy.position.set(t.x, t.y - 0.05, t.z);
        _dummy.rotation.set(sway, t.rotY, sway * 0.7);
        _dummy.scale.set(t.scale, t.scale, t.scale);
        _dummy.updateMatrix();
        this.foliageCrownMesh.setMatrixAt(i, _dummy.matrix);
        this.foliageCrownTopMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.foliageCrownMesh.instanceMatrix.needsUpdate = true;
      this.foliageCrownTopMesh.instanceMatrix.needsUpdate = true;
    }

    // Gentle boat bobbing when moored
    for (let i = 0; i < this.cultPortalVortices.length; i++) {
      this.cultPortalVortices[i].rotation.z = elapsed * 1.8 + i;
    }
    if (this.boatGroup && !isSailing && !this.layout.glide) {
      this.boatGroup.position.y = -0.22 + Math.sin(elapsed * 2.1) * 0.14;
      this.boatGroup.rotation.z = Math.sin(elapsed * 1.6) * 0.05;
    }

    // Cave crystals & exit vortices spin
    for (const c of this.caves) {
      c.entranceCrystal.rotation.y = elapsed * 1.9;
      c.entranceCrystal.position.y = 3.85 + Math.sin(elapsed * 2.6) * 0.16;
      c.exitVortex.rotation.z = elapsed * 2.4;
      c.exitVortex.rotation.y = elapsed * 1.3;
      for (const e of c.extraExits ?? []) {
        e.vortex.rotation.z = elapsed * 2.4;
        e.vortex.rotation.y = elapsed * 1.3;
      }
    }

    // Chests bobbing glow & lid opening animation
    for (const c of this.chests) {
      if (!c.opened) {
        c.glow.rotation.y = elapsed * 2.2;
        c.glow.position.y = 1.65 + Math.sin(elapsed * 3.1) * 0.16;
      } else {
        c.openProgress = Math.min(1, c.openProgress + dt * 3.5);
        c.lid.rotation.x = -c.openProgress * 1.45;
        c.glow.visible = false;
      }
    }

    // Resource node hit bounce decay
    for (const n of this.resourceNodes) {
      if (n.hitBounce > 0) {
        n.hitBounce = Math.max(0, n.hitBounce - dt * 5);
        const s = 1 + Math.sin(n.hitBounce * Math.PI) * 0.18;
        n.group.scale.set(s, 1 / s, s);
      }
    }

    // Portal vortex spin + animated warning path
    if (this.surfaceGroup.visible) {
      for (const p of this.portals) {
        if (p.vortex) {
          p.vortex.rotation.z = elapsed * (1.4 + nightBlend * 2.4);
          const vScale = 0.85 + nightBlend * 0.45 + Math.sin(elapsed * 4) * 0.08;
          p.vortex.scale.set(vScale, vScale * 1.35, 0.35);
        }

        if (p.pathGroup.visible && p.pathDots) {
          for (let i = 0; i < p.pathSpots.length; i++) {
            const sp = p.pathSpots[i];
            const pulse = 0.75 + Math.sin(elapsed * 5.0 - i * 0.65) * 0.35;
            _dummy.position.set(sp.x, sp.y, sp.z);
            _dummy.rotation.set(0, sp.yaw, 0);
            _dummy.scale.set(pulse, 1, pulse);
            _dummy.updateMatrix();
            p.pathDots.setMatrixAt(i, _dummy.matrix);
          }
          p.pathDots.instanceMatrix.needsUpdate = true;
        }
      }

      for (const door of this.fortressPortcullis) {
        const broken = this.fortressBreaches.some((b) => this.fortressPortcullis[b.gate] === door);
        const goal = (door.userData.closedY as number) + (this.fortressGatesOpen && !broken ? 4.4 : 0);
        door.position.y += (goal - door.position.y) * Math.min(1, dt * 2.5);
      }

      this.updateFortressDamage(dt);

      for (let i = 0; i < this.fortressFlames.length; i++) {
        const fl = this.fortressFlames[i];
        const flicker = 0.86 + Math.sin(elapsed * 10 + i * 1.7) * 0.16;
        fl.scale.set(1, flicker * 1.1, 1);
        fl.rotation.y = elapsed * 2.2 + i;
      }

      // Flickering 3D campfires at outer camps
      for (let i = 0; i < this.campfireFlames.length; i++) {
        const fl = this.campfireFlames[i];
        const flicker = 0.86 + Math.sin(elapsed * 11 + i * 2.1) * 0.16;
        fl.scale.set(0.95 + (1 - flicker) * 0.25, flicker * 1.15, 0.95);
        fl.rotation.y = elapsed * 2.5 + i;
      }

      // Shimmering water ripples at the center of the Swamp Ambush Lake
      for (let i = 0; i < this.lakeRippleRings.length; i++) {
        const ring = this.lakeRippleRings[i];
        const phase = (elapsed * 0.55 + i * 0.5) % 1;
        const scale = 0.65 + phase * 1.35;
        ring.scale.set(scale, 1, scale);
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.sin(phase * Math.PI) * 0.55;
      }
    }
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
