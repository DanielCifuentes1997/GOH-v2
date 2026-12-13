// ============================================================================
// BASTIÓN DEL ALBA — WorldGenerator
// Expanded Low-Poly Main Island, Enterable 3D Caves (Separate Rooms),
// Harbor Dock + Animated 3D Boat + 2 Remote Boat Islands, Obstacles Registry
// ============================================================================

import * as THREE from 'three';
import { BIOMES, DANGER_RING_RADII, getBiomeMapLayout } from './config';
import {
  createBoatModel,
  createCaveEntranceModel,
  createCaveRoomModel,
  createChestModel,
  createDockModel,
  createEnemyPortalModel,
  createResourceNodeModel,
  getSurfaceBumpTexture,
} from './ProceduralModels';
import {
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
  waypoints: Vec2[];
  group: THREE.Group;
  vortex: THREE.Mesh;
  pathGroup: THREE.Group;
  pathDots: THREE.Mesh[];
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

  private waterMesh!: THREE.Mesh;
  private waterBaseY!: Float32Array;
  private campfireFlames: THREE.Mesh[] = [];
  private lakeRippleRings: THREE.Mesh[] = [];
  private foliageTrunkMesh: THREE.InstancedMesh | null = null;
  private foliageCrownMesh: THREE.InstancedMesh | null = null;
  private foliageCrownTopMesh: THREE.InstancedMesh | null = null;
  private treeBases: Array<{ x: number; y: number; z: number; scale: number; phase: number; rotY: number }> = [];

  private addSolidObstacle(locKey: string, x: number, z: number, radius: number): void {
    if (!this.solidObstaclesByLocation[locKey]) {
      this.solidObstaclesByLocation[locKey] = [];
    }
    this.solidObstaclesByLocation[locKey].push({ x, z, radius });
  }

  constructor(biomeId: BiomeId) {
    this.biomeId = biomeId;
    this.layout = getBiomeMapLayout(biomeId);

    this.root.add(this.surfaceGroup);
    this.root.add(this.cavesRoot);

    this.buildTerrain();
    this.buildWaterOrLava();
    this.buildHarborDockAndBoat();
    this.buildCaves();
    this.buildOuterZones();
    this.buildPortalsAndPaths();
    this.buildDangerZoneCairns();
    this.buildMountainPeaks();
    this.buildSwampPoolsAndProps();
    this.buildRuinsAndCampfires();
    this.buildVegetationAndRocks();
    this.buildRemoteBoatIslands();
  }

  private buildTerrain(): void {
    const biome = BIOMES[this.biomeId];
    const size = 360;
    const segs = 104;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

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

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = groundHeightAt(x, z, this.biomeId);
      pos.setY(i, y);

      const r = Math.hypot(x, z);
      const nearRoad = this.distanceToNearestPortalPath(x, z) < 3.6 && r > 6 && r < biome.playableRadius - 3;

      if (y < 0.15) {
        _color.copy(cCliff);
      } else if (nearRoad || (r > 5 && r < 9.5)) {
        _color.copy(cRoad);
      } else {
        const blend = (Math.sin(x * 0.1) * Math.cos(z * 0.1) + 1) * 0.5;
        _color.copy(cPrimary).lerp(cSecondary, blend);
        const region = getTerrainRegionAt(x, z, 'main', this.biomeId);

        if (region.id === 'village') {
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
        } else if (r <= DANGER_RING_RADII.frontierEnd) {
          const fBlend = (r - DANGER_RING_RADII.safeEnd) / (DANGER_RING_RADII.frontierEnd - DANGER_RING_RADII.safeEnd);
          _color.lerp(cFrontierTint, 0.2 * fBlend);
        } else if (r <= DANGER_RING_RADII.wildsEnd) {
          const wBlend = (r - DANGER_RING_RADII.frontierEnd) / (DANGER_RING_RADII.wildsEnd - DANGER_RING_RADII.frontierEnd);
          _color.lerp(cWildsTint, 0.2 + 0.24 * wBlend);
        } else {
          const dBlend = Math.min(1, (r - DANGER_RING_RADII.wildsEnd) / 22);
          _color.lerp(cDarkTint, 0.34 + 0.28 * dBlend);
        }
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
      const pts = portal.waypoints;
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

    this.waterMesh = new THREE.Mesh(geo, mat);
    this.waterMesh.position.set(0, -0.35, 95);
    this.waterMesh.receiveShadow = true;
    this.surfaceGroup.add(this.waterMesh);
  }

  private buildHarborDockAndBoat(): void {
    const dp = this.layout.dockPos;
    const dockY = Math.max(0.2, groundHeightAt(dp.x, dp.z, this.biomeId));
    this.mainDockPos.set(dp.x, dockY, dp.z);

    const dock = createDockModel();
    const outwardYaw = Math.atan2(dp.x, dp.z);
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

    const room = createCaveRoomModel(caveLayout.roomRadius, biome.palette.accentGlow);
    room.group.visible = false;
    this.cavesRoot.add(room.group);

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
      const portalObj = createEnemyPortalModel(biome.palette.accentGlow);
      portalObj.group.position.set(p.pos.x, py, p.pos.z);
      portalObj.group.rotation.y = Math.atan2(-p.pos.x, -p.pos.z);
      this.surfaceGroup.add(portalObj.group);

      this.obstacles.push({ x: p.pos.x, z: p.pos.z, radius: 4.8, kind: 'portal' });

      const pathGroup = new THREE.Group();
      const pathDots: THREE.Mesh[] = [];
      for (let i = 0; i < p.waypoints.length - 1; i++) {
        const a = p.waypoints[i];
        const b = p.waypoints[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        const steps = Math.max(2, Math.floor(segLen / 3.4));
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);

        for (let s = 0; s < steps; s++) {
          const t = (s + 0.5) / steps;
          const dx = a.x + (b.x - a.x) * t;
          const dz = a.z + (b.z - a.z) * t;
          if (Math.hypot(dx, dz) < 7.0) continue;
          const dy = groundHeightAt(dx, dz, this.biomeId);
          const dot = new THREE.Mesh(dotGeo, dotMat);
          dot.position.set(dx, dy + 0.14, dz);
          dot.rotation.y = yaw;
          pathGroup.add(dot);
          pathDots.push(dot);
        }
      }
      this.surfaceGroup.add(pathGroup);

      this.portals.push({
        id: p.id,
        index: p.index,
        pos: new THREE.Vector3(p.pos.x, py, p.pos.z),
        waypoints: p.waypoints,
        group: portalObj.group,
        vortex: portalObj.vortex,
        pathGroup,
        pathDots,
      });
    });
  }

  /**
   * Places stone boundary waystones with runic crystal caps along the 3 danger-ring
   * transitions (Frontier 42m, Wilds 76m, Darklands 106m) so the player visually
   * feels leaving safety and stepping into hostile territory in 3D.
   */
  private buildDangerZoneCairns(): void {
    const rings: Array<{ radius: number; count: number; crystalHex: number }> = [
      { radius: DANGER_RING_RADII.safeEnd, count: 8, crystalHex: 0xfacc15 },
      { radius: DANGER_RING_RADII.frontierEnd, count: 10, crystalHex: 0xf97316 },
      { radius: DANGER_RING_RADII.wildsEnd, count: 12, crystalHex: 0xef4444 },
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
  private buildMountainPeaks(): void {
    const rimCrags: Array<{ x: number; z: number; radius: number; height: number; rot: number }> = [
      { x: -116, z: -64, radius: 9.5, height: 15.0, rot: 0.4 },
      { x: -94, z: -102, radius: 10.5, height: 17.5, rot: 1.3 },
      { x: -58, z: -124, radius: 11.5, height: 19.0, rot: 2.1 },
      { x: -18, z: -134, radius: 12.0, height: 20.5, rot: 0.9 },
      { x: 24, z: -133, radius: 11.0, height: 18.0, rot: 2.6 },
      { x: 64, z: -119, radius: 9.8, height: 15.5, rot: 1.7 },
    ];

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

    // 1. Centerpiece Swamp Ambush Lake at SWAMP_AMBUSH_LAKE (-64, 54)
    const lakeGeo = new THREE.CircleGeometry(SWAMP_AMBUSH_LAKE.outerRadius + 0.6, 24);
    lakeGeo.rotateX(-Math.PI / 2);
    const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
    lakeMesh.position.set(SWAMP_AMBUSH_LAKE.x, SWAMP_AMBUSH_LAKE.waterY, SWAMP_AMBUSH_LAKE.z);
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
      rMesh.position.set(SWAMP_AMBUSH_LAKE.x, SWAMP_AMBUSH_LAKE.waterY + 0.04 + i * 0.01, SWAMP_AMBUSH_LAKE.z);
      this.surfaceGroup.add(rMesh);
      this.lakeRippleRings.push(rMesh);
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
    const secondaryPools: Array<{ x: number; z: number; rx: number; rz: number }> = [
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
      const px = -36 - t * 14;
      const pz = 34 + t * 10;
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
      const y = groundHeightAt(m.x, m.z, this.biomeId);
      _dummy.position.set(m.x, Math.max(0.82, y), m.z);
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
    const logMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.92, flatShading: true });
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
    const ruinSpots: Array<{ x: number; z: number; yaw: number; arch: boolean }> = [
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
    const logSpots: Array<{ x: number; z: number; yaw: number }> = [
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

    const isSpotClear = (x: number, z: number): boolean => {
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

    // Place ~255 Low-Poly composite trees across the expanded island (denser & taller in Ancient Forest!)
    this.treeBases = [];
    for (let attempt = 0; attempt < 1500 && this.treeBases.length < 255; attempt++) {
      const angle = rand() * Math.PI * 2;
      const dist = 33 + rand() * (biome.playableRadius - 38);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (!isSpotClear(x, z)) continue;

      const region = getTerrainRegionAt(x, z, 'main', this.biomeId);
      const minSpacing = region.id === 'forest' ? 3.5 : region.id === 'mountains' ? 6.2 : 4.7;
      if (this.treeBases.some((t) => Math.hypot(t.x - x, t.z - z) < minSpacing)) continue;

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
      this.treeBases.push({
        x,
        y,
        z,
        scale,
        phase: rand() * Math.PI * 2,
        rotY: rand() * Math.PI * 2,
      });
      this.obstacles.push({ x, z, radius: 1.55 * scale, kind: 'tree' });
      this.addSolidObstacle('main', x, z, 0.56 * scale);
    }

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

    // Place ~120 Low-Poly Rocks across the expanded island
    const rocks: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
    for (let attempt = 0; attempt < 620 && rocks.length < 120; attempt++) {
      const angle = rand() * Math.PI * 2;
      const dist = 31 + rand() * (biome.playableRadius - 36);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (!isSpotClear(x, z)) continue;
      if (this.treeBases.some((t) => Math.hypot(t.x - x, t.z - z) < 3.4)) continue;
      const y = groundHeightAt(x, z, this.biomeId);
      if (y < 0.1) continue;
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
        roughness: this.biomeId === 'crater' ? 0.35 : 0.88,
        metalness: this.biomeId === 'crater' ? 0.42 : 0.06,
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

      const dock = createDockModel();
      const towardMainYaw = Math.atan2(this.mainDockPos.x - dockWorldX, this.mainDockPos.z - dockWorldZ);
      dock.position.set(dockWorldX, dockY - 0.55, dockWorldZ);
      dock.rotation.y = towardMainYaw;
      group.add(dock);

      const boatAnchorPos = new THREE.Vector3(
        dockWorldX + Math.sin(towardMainYaw) * 8.2,
        -0.25,
        dockWorldZ + Math.cos(towardMainYaw) * 8.2,
      );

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
    if (this.boatGroup && !isSailing) {
      this.boatGroup.position.y = -0.22 + Math.sin(elapsed * 2.1) * 0.14;
      this.boatGroup.rotation.z = Math.sin(elapsed * 1.6) * 0.05;
    }

    // Cave crystals & exit vortices spin
    for (const c of this.caves) {
      c.entranceCrystal.rotation.y = elapsed * 1.9;
      c.entranceCrystal.position.y = 3.85 + Math.sin(elapsed * 2.6) * 0.16;
      c.exitVortex.rotation.z = elapsed * 2.4;
      c.exitVortex.rotation.y = elapsed * 1.3;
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
        p.vortex.rotation.z = elapsed * (1.4 + nightBlend * 2.4);
        const vScale = 0.85 + nightBlend * 0.45 + Math.sin(elapsed * 4) * 0.08;
        p.vortex.scale.set(vScale, vScale * 1.35, 0.35);

        if (p.pathGroup.visible) {
          for (let i = 0; i < p.pathDots.length; i++) {
            const pulse = 0.75 + Math.sin(elapsed * 5.0 - i * 0.65) * 0.35;
            p.pathDots[i].scale.set(pulse, 1, pulse);
          }
        }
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
