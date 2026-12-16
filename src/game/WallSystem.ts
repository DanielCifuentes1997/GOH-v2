import * as THREE from 'three';
import { createBuildingModel } from './ProceduralModels';
import { groundHeightAt } from './rules';
import { isTowerWeapon, type TowerWeapon } from './towers';
import type { BiomeId, SavedWallState, Vec2 } from './types';
import {
  WALL_SEGMENT_CAP,
  WALL_TURRET_CAP,
  buildWallSegments,
  segmentRepairPrice,
  wallSegmentMaxHp,
  type WallSegmentGeometry,
  type WallSegmentIssue,
} from './WallPlan';

export interface WallSegmentState extends WallSegmentGeometry {
  hp: number;
  maxHp: number;
}

// Torreón de la muralla. Sin tramo está en el inventario; sin arma no dispara.
export interface WallTurret {
  id: number;
  segmentIndex: number | null;
  buildingType: TowerWeapon | null;
  level: number;
  fireCooldown: number;
  pos: THREE.Vector3;
  model: THREE.Group | null;
  animPart?: THREE.Object3D;
}

export type TurretToggleResult = 'placed' | 'removed' | 'none-available' | 'invalid';

const TURRET_BASE_HEIGHT = 1.2;

const MAX_SEGMENTS = WALL_SEGMENT_CAP[WALL_SEGMENT_CAP.length - 1];
const MERLONS_PER_SEGMENT = 4;
const WALL_DEPTH = 1.45;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _validColor = new THREE.Color(0x34d399);
const _invalidColor = new THREE.Color(0xef4444);

export function wallHeight(level: number): number {
  return 2.0 + level * 0.6;
}

function stoneMaterial(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.08, flatShading: true });
}

// Muralla del jugador: estado de cada tramo, dibujo en 3D y vista previa mientras se traza.
export class WallSystem {
  readonly root = new THREE.Group();
  readonly previewRoot = new THREE.Group();

  level = 1;
  ownedSegments = 0;
  gateOwned = false;
  gate: Vec2 | null = null;
  path: Vec2[] = [];
  segments: WallSegmentState[] = [];
  turrets: WallTurret[] = [];
  onSegmentDestroyed: ((segment: WallSegmentState) => void) | null = null;

  private bodies: THREE.InstancedMesh;
  private merlons: THREE.InstancedMesh;
  private gateGroup: THREE.Group | null = null;
  private turretRoot = new THREE.Group();
  private nextTurretId = 1;
  // Índice de tramo de cada instancia del cuerpo de la muralla, para saber qué tramo se tocó.
  private bodySegmentIndex: number[] = [];
  private previewBodies: THREE.InstancedMesh;
  private previewGate: THREE.Mesh;

  constructor(private readonly biomeId: BiomeId) {
    this.bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stoneMaterial(0x9ca3af), MAX_SEGMENTS);
    this.merlons = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.5, 0.55, WALL_DEPTH + 0.1),
      stoneMaterial(0x646b75),
      MAX_SEGMENTS * MERLONS_PER_SEGMENT,
    );
    this.bodies.userData.foundationId = 'wall';
    this.root.add(this.turretRoot);
    for (const mesh of [this.bodies, this.merlons]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.count = 0;
      this.root.add(mesh);
    }

    const previewMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      roughness: 0.5,
      flatShading: true,
    });
    this.previewBodies = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), previewMat, MAX_SEGMENTS + 40);
    this.previewBodies.count = 0;
    this.previewRoot.add(this.previewBodies);

    this.previewGate = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.6, 0.3, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.6, transparent: true, opacity: 0.8 }),
    );
    this.previewGate.visible = false;
    this.previewRoot.add(this.previewGate);
  }

  // Piezas de la muralla que responden al clic o al toque para abrir su menú.
  clickTargets(): THREE.Object3D[] {
    const targets: THREE.Object3D[] = [this.bodies];
    if (this.gateGroup) targets.push(...this.gateGroup.children);
    this.turretRoot.traverse((o) => {
      if (o instanceof THREE.Mesh) targets.push(o);
    });
    return targets;
  }

  hasWall(): boolean {
    return this.segments.length > 0;
  }

  // Levanta la muralla con todos sus tramos a vida completa según el nivel actual.
  build(gate: Vec2, path: Vec2[]): void {
    const { segments } = buildWallSegments(gate, path);
    this.gate = { ...gate };
    this.path = path.map((p) => ({ ...p }));
    this.segments = segments.map((s) => {
      const maxHp = wallSegmentMaxHp(this.level, s.isGate);
      return { ...s, hp: maxHp, maxHp };
    });
    this.ownedSegments = Math.max(this.ownedSegments, segments.length - 1);
    this.gateOwned = true;
    for (const t of this.turrets) t.segmentIndex = null;
    this.rebuildMeshes();
  }

  turretCap(): number {
    return WALL_TURRET_CAP[Math.max(0, Math.min(2, this.level - 1))];
  }

  buyTurret(): boolean {
    if (this.turrets.length >= this.turretCap()) return false;
    this.turrets.push({
      id: this.nextTurretId++,
      segmentIndex: null,
      buildingType: null,
      level: 0,
      fireCooldown: 0,
      pos: new THREE.Vector3(),
      model: null,
    });
    return true;
  }

  // Pone un torreón del inventario en el tramo, o lo devuelve al inventario si ya había uno. La puerta no lleva torreón.
  toggleTurretAt(segmentIndex: number): TurretToggleResult {
    const seg = this.segments[segmentIndex];
    if (!seg || seg.isGate) return 'invalid';
    const here = this.turrets.find((t) => t.segmentIndex === segmentIndex);
    if (here) {
      here.segmentIndex = null;
      this.rebuildTurrets();
      return 'removed';
    }
    const free = this.turrets.find((t) => t.segmentIndex === null);
    if (!free) return 'none-available';
    free.segmentIndex = segmentIndex;
    this.rebuildTurrets();
    return 'placed';
  }

  setTurretWeapon(id: number, weapon: TowerWeapon): void {
    const t = this.turrets.find((x) => x.id === id);
    if (!t) return;
    t.buildingType = weapon;
    t.level = 1;
    t.fireCooldown = 0;
    this.rebuildTurrets();
  }

  upgradeTurret(id: number): void {
    const t = this.turrets.find((x) => x.id === id);
    if (!t || !t.buildingType || t.level >= 3) return;
    t.level += 1;
    this.rebuildTurrets();
  }

  // Torreones que disparan: colocados, con arma y con su tramo en pie.
  activeTurrets(): Array<WallTurret & { buildingType: TowerWeapon }> {
    return this.turrets.filter(
      (t): t is WallTurret & { buildingType: TowerWeapon } =>
        t.segmentIndex !== null && t.buildingType !== null && (this.segments[t.segmentIndex]?.hp ?? 0) > 0,
    );
  }

  // Tramo que corresponde a una pieza tocada de la muralla (cuerpo instanciado, puerta o torreón).
  segmentIndexFromHit(object: THREE.Object3D, instanceId: number | null): number | null {
    if (object === this.bodies && instanceId !== null) return this.bodySegmentIndex[instanceId] ?? null;
    if (typeof object.userData.turretSegment === 'number') return object.userData.turretSegment;
    if (this.gateGroup && this.gateGroup.children.includes(object)) return this.segments.findIndex((s) => s.isGate);
    return null;
  }

  // Sube toda la muralla de nivel: los tramos en pie ganan la vida extra del nivel; los huecos siguen siendo huecos.
  setLevel(level: number): void {
    this.level = level;
    for (const s of this.segments) {
      const newMax = wallSegmentMaxHp(level, s.isGate);
      if (s.hp > 0) s.hp = Math.min(newMax, s.hp + (newMax - s.maxHp));
      s.maxHp = newMax;
    }
    this.rebuildMeshes();
  }

  // Repara con el oro disponible: primero los huecos y luego los tramos más dañados. Devuelve el oro gastado.
  repair(availableGold: number): { spent: number; repaired: number } {
    const damaged = this.segments
      .filter((s) => s.hp < s.maxHp)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    let spent = 0;
    let repaired = 0;
    for (const s of damaged) {
      const price = segmentRepairPrice(s, this.level);
      if (spent + price > availableGold) continue;
      spent += price;
      s.hp = s.maxHp;
      repaired++;
    }
    if (repaired > 0) this.rebuildMeshes();
    return { spent, repaired };
  }

  // Cura una fracción de la vida máxima a los tramos en pie que estén dañados. Devuelve cuántos curó.
  healStanding(ratio: number): number {
    let healed = 0;
    for (const s of this.segments) {
      if (s.hp <= 0 || s.hp >= s.maxHp) continue;
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * ratio);
      healed++;
    }
    return healed;
  }

  // Daña un tramo; al llegar a cero queda un hueco y su torreón vuelve al inventario con su arma.
  damageSegment(segment: WallSegmentState, amount: number): void {
    if (segment.hp <= 0 || amount <= 0) return;
    segment.hp = Math.max(0, segment.hp - amount);
    if (segment.hp === 0) {
      const index = this.segments.indexOf(segment);
      for (const t of this.turrets) {
        if (t.segmentIndex === index) t.segmentIndex = null;
      }
      this.rebuildMeshes();
      this.onSegmentDestroyed?.(segment);
    }
  }

  private placeSegment(mesh: THREE.InstancedMesh, index: number, seg: WallSegmentGeometry, height: number, depth: number, lift = 0): void {
    const mx = (seg.a.x + seg.b.x) / 2;
    const mz = (seg.a.z + seg.b.z) / 2;
    const length = Math.hypot(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
    const gy = groundHeightAt(mx, mz, this.biomeId);
    _q.setFromAxisAngle(_up, Math.atan2(-(seg.b.z - seg.a.z), seg.b.x - seg.a.x));
    _p.set(mx, gy + height / 2 + lift, mz);
    _s.set(length + 0.12, height, depth);
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(index, _m);
  }

  private rebuildMeshes(): void {
    const h = wallHeight(this.level);
    let bodyCount = 0;
    let merlonCount = 0;
    this.bodySegmentIndex = [];
    for (const [segIndex, seg] of this.segments.entries()) {
      if (seg.isGate || seg.hp <= 0) continue;
      this.bodySegmentIndex[bodyCount] = segIndex;
      this.placeSegment(this.bodies, bodyCount++, seg, h, WALL_DEPTH);
      const dx = seg.b.x - seg.a.x;
      const dz = seg.b.z - seg.a.z;
      const angle = Math.atan2(-dz, dx);
      for (let i = 0; i < MERLONS_PER_SEGMENT; i++) {
        const t = (i + 0.5) / MERLONS_PER_SEGMENT;
        const x = seg.a.x + dx * t;
        const z = seg.a.z + dz * t;
        _q.setFromAxisAngle(_up, angle);
        _p.set(x, groundHeightAt(x, z, this.biomeId) + h + 0.25, z);
        _s.set(1, 1, 1);
        _m.compose(_p, _q, _s);
        this.merlons.setMatrixAt(merlonCount++, _m);
      }
    }
    this.bodies.count = bodyCount;
    this.merlons.count = merlonCount;
    this.bodies.instanceMatrix.needsUpdate = true;
    this.merlons.instanceMatrix.needsUpdate = true;
    this.bodies.computeBoundingSphere();
    this.merlons.computeBoundingSphere();

    if (this.gateGroup) {
      this.root.remove(this.gateGroup);
      this.gateGroup = null;
    }
    const gateSeg = this.segments.find((s) => s.isGate);
    if (gateSeg && gateSeg.hp > 0) {
      this.gateGroup = this.createGateModel(gateSeg, h);
      this.gateGroup.traverse((o) => {
        o.userData.foundationId = 'wall';
      });
      this.root.add(this.gateGroup);
    }
    this.rebuildTurrets();
  }

  // Dibuja los torreones colocados: una base de piedra sobre el muro y encima la torre que lleven.
  private rebuildTurrets(): void {
    for (const child of [...this.turretRoot.children]) this.turretRoot.remove(child);
    const h = wallHeight(this.level);
    for (const t of this.turrets) {
      t.model = null;
      t.animPart = undefined;
      if (t.segmentIndex === null) continue;
      const seg = this.segments[t.segmentIndex];
      if (!seg || seg.hp <= 0) continue;
      const mx = (seg.a.x + seg.b.x) / 2;
      const mz = (seg.a.z + seg.b.z) / 2;
      const top = groundHeightAt(mx, mz, this.biomeId) + h;
      t.pos.set(mx, top + TURRET_BASE_HEIGHT, mz);

      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, TURRET_BASE_HEIGHT, 8), stoneMaterial(0x8b929c));
      base.position.y = TURRET_BASE_HEIGHT / 2;
      base.castShadow = true;
      g.add(base);
      if (t.buildingType) {
        const weapon = createBuildingModel(t.buildingType, t.level, []);
        weapon.group.scale.setScalar(0.55);
        weapon.group.position.y = TURRET_BASE_HEIGHT;
        g.add(weapon.group);
        t.animPart = weapon.animPart;
      }
      g.position.set(mx, top, mz);
      g.rotation.y = Math.atan2(mx, mz);
      g.traverse((o) => {
        o.userData.foundationId = 'wall';
        o.userData.turretSegment = t.segmentIndex;
      });
      this.turretRoot.add(g);
      t.model = g;
    }
  }

  private createGateModel(seg: WallSegmentGeometry, h: number): THREE.Group {
    const g = new THREE.Group();
    const length = Math.hypot(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
    const tower = stoneMaterial(0x8b929c);
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.85, flatShading: true });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.3, h + 1.1, WALL_DEPTH + 0.5), tower);
      post.position.set((side * length) / 2, (h + 1.1) / 2, 0);
      post.castShadow = true;
      g.add(post);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.5, length - 1.3), h * 0.85, 0.35), wood);
    door.position.y = (h * 0.85) / 2;
    door.castShadow = true;
    g.add(door);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(length + 1.3, 0.55, WALL_DEPTH + 0.3), tower);
    lintel.position.y = h + 0.3;
    g.add(lintel);

    const mx = (seg.a.x + seg.b.x) / 2;
    const mz = (seg.a.z + seg.b.z) / 2;
    g.position.set(mx, groundHeightAt(mx, mz, this.biomeId), mz);
    g.rotation.y = Math.atan2(-(seg.b.z - seg.a.z), seg.b.x - seg.a.x);
    return g;
  }

  // Vista previa del trazo: la puerta en amarillo y cada tramo en verde si es válido o en rojo si no.
  setPreview(gate: Vec2 | null, segments: WallSegmentGeometry[], issues: Array<WallSegmentIssue | null>): void {
    if (gate) {
      this.previewGate.position.set(gate.x, groundHeightAt(gate.x, gate.z, this.biomeId) + 0.2, gate.z);
      this.previewGate.visible = true;
    } else {
      this.previewGate.visible = false;
    }
    const n = Math.min(segments.length, this.previewBodies.instanceMatrix.count);
    for (let i = 0; i < n; i++) {
      this.placeSegment(this.previewBodies, i, segments[i], segments[i].isGate ? 3.2 : 2.2, WALL_DEPTH);
      this.previewBodies.setColorAt(i, issues[i] ? _invalidColor : _validColor);
    }
    this.previewBodies.count = n;
    this.previewBodies.instanceMatrix.needsUpdate = true;
    if (this.previewBodies.instanceColor) this.previewBodies.instanceColor.needsUpdate = true;
    this.previewBodies.computeBoundingSphere();
    this.previewRoot.visible = true;
  }

  clearPreview(): void {
    this.previewRoot.visible = false;
    this.previewGate.visible = false;
    this.previewBodies.count = 0;
  }

  export(): SavedWallState | null {
    if (!this.gate || !this.hasWall()) return null;
    return {
      gate: { ...this.gate },
      path: this.path.map((p) => ({ ...p })),
      level: this.level,
      ownedSegments: this.ownedSegments,
      gateOwned: this.gateOwned,
      segmentHealth: this.segments.map((s) => Math.round((s.hp / s.maxHp) * 10000) / 10000),
      turrets: this.turrets.map((t) => ({ segmentIndex: t.segmentIndex, weapon: t.buildingType, level: t.level })),
    };
  }

  // Restaura la muralla guardada; si no hay, deja la aldea sin muralla.
  restore(saved: SavedWallState | null | undefined): void {
    this.segments = [];
    this.gate = null;
    this.path = [];
    this.level = saved?.level ?? 1;
    this.ownedSegments = saved?.ownedSegments ?? 0;
    this.gateOwned = saved?.gateOwned ?? false;
    if (saved) {
      this.build(saved.gate, saved.path);
      this.segments.forEach((s, i) => {
        const health = saved.segmentHealth[i];
        if (typeof health === 'number') s.hp = Math.round(Math.max(0, Math.min(1, health)) * s.maxHp);
      });
      this.ownedSegments = saved.ownedSegments;
    }
    this.turrets = [];
    for (const st of saved?.turrets ?? []) {
      const weapon = isTowerWeapon(st.weapon) ? st.weapon : null;
      const index = st.segmentIndex;
      const taken = this.turrets.some((t) => t.segmentIndex === index);
      const seg = index !== null ? this.segments[index] : undefined;
      const validIndex = index !== null && !taken && seg && !seg.isGate && seg.hp > 0 ? index : null;
      this.turrets.push({
        id: this.nextTurretId++,
        segmentIndex: validIndex,
        buildingType: weapon,
        level: weapon ? Math.max(1, Math.min(3, st.level)) : 0,
        fireCooldown: 0,
        pos: new THREE.Vector3(),
        model: null,
      });
    }
    this.rebuildMeshes();
  }

  dispose(): void {
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      }
    });
    this.previewBodies.geometry.dispose();
    (this.previewBodies.material as THREE.Material).dispose();
    this.previewGate.geometry.dispose();
    (this.previewGate.material as THREE.Material).dispose();
  }
}
