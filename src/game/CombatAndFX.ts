// ============================================================================
// BASTIÓN DEL ALBA — CombatAndFX
// Pooled 3D InstancedMesh Particles, Physics Projectiles, Flying Dawn Coins,
// Telegraph Rings, Floating Screen Numbers, Hitstop & Screen Shake
// ============================================================================

import * as THREE from 'three';
import type { FloatingNumberItem } from './types';

export type ProjectileKind =
  | 'arrow'
  | 'cannonball'
  | 'iceShard'
  | 'arcaneOrb'
  | 'darkBolt'
  | 'javelin'
  | 'fireBomb';

export interface ProjectileOptions {
  kind: ProjectileKind;
  start: THREE.Vector3;
  targetPos: THREE.Vector3;
  speed: number;
  arcHeight: number;
  damage: number;
  splashRadius?: number;
  slowFactor?: number;
  slowDuration?: number;
  fromEnemy?: boolean;
  isCrit?: boolean;
  onImpact: (impactPos: THREE.Vector3) => void;
}

interface ActiveProjectile {
  mesh: THREE.Mesh;
  kind: ProjectileKind;
  start: THREE.Vector3;
  target: THREE.Vector3;
  progress: number;
  duration: number;
  arcHeight: number;
  onImpact: (impactPos: THREE.Vector3) => void;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  color: THREE.Color;
}

interface FlyingCoin {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  progress: number;
  duration: number;
  goldValue: number;
  arcHeight: number;
}

interface GroundRing {
  mesh: THREE.Mesh;
  fillMesh: THREE.Mesh;
  innerSigil?: THREE.Mesh;
  isDanger: boolean;
  elapsed: number;
  duration: number;
  maxRadius: number;
  onComplete?: () => void;
}

const MAX_PARTICLES = 360;
const _dummy = new THREE.Object3D();
const _projVec = new THREE.Vector3();
const _tempPos = new THREE.Vector3();
const _nextPos = new THREE.Vector3();

export class CombatAndFX {
  private scene: THREE.Scene;
  private fxGroup = new THREE.Group();

  // Pooled particles via single InstancedMesh (zero GC)
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Projectiles, flying coins, ground telegraph rings
  private projectiles: ActiveProjectile[] = [];
  private flyingCoins: FlyingCoin[] = [];
  private rings: GroundRing[] = [];

  // Shared projectile geometries & materials
  private arrowGeo = new THREE.ConeGeometry(0.11, 0.95, 5);
  private javelinGeo = new THREE.ConeGeometry(0.14, 1.55, 5);
  private cannonGeo = new THREE.DodecahedronGeometry(0.32, 0);
  private orbGeo = new THREE.OctahedronGeometry(0.28, 0);
  private coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.1, 8);

  private matArrow = new THREE.MeshStandardMaterial({ color: 0xf4e3b8, roughness: 0.5, flatShading: true });
  private matJavelin = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.45, flatShading: true });
  private matCannon = new THREE.MeshStandardMaterial({ color: 0x25282e, roughness: 0.4, metalness: 0.7, flatShading: true });
  private matIce = new THREE.MeshStandardMaterial({ color: 0x8ef1ff, emissive: 0x22d3ee, emissiveIntensity: 0.85, roughness: 0.2, flatShading: true });
  private matArcane = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x3b82f6, emissiveIntensity: 1.0, roughness: 0.15, flatShading: true });
  private matDark = new THREE.MeshStandardMaterial({ color: 0xd946ef, emissive: 0xa855f7, emissiveIntensity: 1.1, roughness: 0.2, flatShading: true });
  private matFireBomb = new THREE.MeshStandardMaterial({ color: 0xff8a3d, emissive: 0xff3d00, emissiveIntensity: 1.25, roughness: 0.2, flatShading: true });
  private matCoin = new THREE.MeshStandardMaterial({ color: 0xffd24c, emissive: 0xc27b0a, emissiveIntensity: 0.45, roughness: 0.22, metalness: 0.85, flatShading: true });

  // Juice state
  public shakeTrauma = 0;
  public hitstopTimer = 0;

  private floatingIdCounter = 1;
  private onFloatingText?: (item: FloatingNumberItem) => void;
  private onCoinArrived?: (gold: number, pos: THREE.Vector3) => void;

  constructor(
    scene: THREE.Scene,
    onFloatingText?: (item: FloatingNumberItem) => void,
    onCoinArrived?: (gold: number, pos: THREE.Vector3) => void,
  ) {
    this.scene = scene;
    this.onFloatingText = onFloatingText;
    this.onCoinArrived = onCoinArrived;
    this.arrowGeo.rotateX(Math.PI / 2);
    this.javelinGeo.rotateX(Math.PI / 2);
    this.coinGeo.rotateX(Math.PI / 2);

    this.scene.add(this.fxGroup);

    // Initialize pooled InstancedMesh for 3D particles
    const pGeo = new THREE.OctahedronGeometry(0.2, 0);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.1,
      flatShading: true,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        gravity: 14,
        color: new THREE.Color(0xffffff),
      });
      this.particleMesh.setMatrixAt(i, zeroMat);
      this.particleMesh.setColorAt(i, white);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.fxGroup.add(this.particleMesh);
  }

  public addShake(amount: number): void {
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + amount);
  }

  public triggerHitstop(duration: number): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, duration);
  }

  public spawnBurst(
    pos: THREE.Vector3,
    colorHex: number,
    count = 10,
    speed = 6,
    scale = 1,
    life = 0.55,
    gravity = 14,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;

      const angle = Math.random() * Math.PI * 2;
      const horiz = (0.35 + Math.random() * 0.85) * speed;
      slot.active = true;
      slot.x = pos.x + (Math.random() - 0.5) * 0.4;
      slot.y = pos.y + Math.random() * 0.4;
      slot.z = pos.z + (Math.random() - 0.5) * 0.4;
      slot.vx = Math.cos(angle) * horiz;
      slot.vy = (0.45 + Math.random() * 0.85) * speed;
      slot.vz = Math.sin(angle) * horiz;
      slot.life = life * (0.7 + Math.random() * 0.5);
      slot.maxLife = slot.life;
      slot.scale = scale * (0.65 + Math.random() * 0.65);
      slot.gravity = gravity;
      slot.color.setHex(colorHex);
      this.particleMesh.setColorAt(this.particleCursor === 0 ? MAX_PARTICLES - 1 : this.particleCursor - 1, slot.color);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  public spawnProjectile(opts: ProjectileOptions): void {
    let geo: THREE.BufferGeometry = this.arrowGeo;
    let mat = this.matArrow;
    if (opts.kind === 'cannonball') {
      geo = this.cannonGeo;
      mat = this.matCannon;
    } else if (opts.kind === 'javelin') {
      geo = this.javelinGeo;
      mat = this.matJavelin;
    } else if (opts.kind === 'fireBomb') {
      geo = this.cannonGeo;
      mat = this.matFireBomb;
    } else if (opts.kind === 'iceShard') {
      geo = this.orbGeo;
      mat = this.matIce;
    } else if (opts.kind === 'arcaneOrb') {
      geo = this.orbGeo;
      mat = this.matArcane;
    } else if (opts.kind === 'darkBolt') {
      geo = this.orbGeo;
      mat = this.matDark;
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(opts.start);
    this.fxGroup.add(mesh);

    const dist = Math.max(0.5, opts.start.distanceTo(opts.targetPos));
    const duration = Math.max(0.08, dist / opts.speed);

    this.projectiles.push({
      mesh,
      kind: opts.kind,
      start: opts.start.clone(),
      target: opts.targetPos.clone(),
      progress: 0,
      duration,
      arcHeight: opts.arcHeight,
      onImpact: opts.onImpact,
    });
  }

  public spawnFlyingCoin(startPos: THREE.Vector3, goldValue: number, delayOffset = 0): void {
    const mesh = new THREE.Mesh(this.coinGeo, this.matCoin);
    mesh.position.copy(startPos);
    this.fxGroup.add(mesh);

    this.flyingCoins.push({
      mesh,
      start: startPos.clone(),
      progress: -delayOffset,
      duration: 0.72 + Math.random() * 0.35,
      goldValue,
      arcHeight: 4.5 + Math.random() * 2.5,
    });
  }

  public spawnGroundRing(
    x: number,
    y: number,
    z: number,
    maxRadius: number,
    colorHex: number,
    duration: number,
    onComplete?: () => void,
    isDanger = false,
  ): void {
    const rimThickness = isDanger ? Math.min(0.45, Math.max(0.28, maxRadius * 0.08)) : 0.24;
    const outerGeo = new THREE.RingGeometry(Math.max(0.1, maxRadius - rimThickness), maxRadius, 32);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: isDanger ? 0.94 : 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(outerGeo, outerMat);
    mesh.position.set(x, y + 0.1, z);

    const fillGeo = new THREE.CircleGeometry(1, 28);
    fillGeo.rotateX(-Math.PI / 2);
    const fillMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: isDanger ? 0.34 : 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fillMesh = new THREE.Mesh(fillGeo, fillMat);
    fillMesh.position.set(x, y + 0.08, z);
    fillMesh.scale.set(0.05, 1, 0.05);

    this.fxGroup.add(mesh);
    this.fxGroup.add(fillMesh);

    let innerSigil: THREE.Mesh | undefined;
    if (isDanger) {
      const sigGeo = new THREE.RingGeometry(0.18, Math.min(0.65, maxRadius * 0.18), 4);
      sigGeo.rotateX(-Math.PI / 2);
      const sigMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      innerSigil = new THREE.Mesh(sigGeo, sigMat);
      innerSigil.position.set(x, y + 0.12, z);
      this.fxGroup.add(innerSigil);
    }

    this.rings.push({
      mesh,
      fillMesh,
      innerSigil,
      isDanger,
      elapsed: 0,
      duration,
      maxRadius,
      onComplete,
    });
  }

  public emitFloatingText(
    worldPos: THREE.Vector3,
    text: string,
    kind: FloatingNumberItem['kind'],
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
  ): void {
    if (!this.onFloatingText) return;
    _projVec.copy(worldPos);
    _projVec.project(camera);
    if (_projVec.z < -1 || _projVec.z > 1) return;
    const x = ((_projVec.x + 1) * 0.5) * viewportW;
    const y = ((-_projVec.y + 1) * 0.5) * viewportH;
    if (x < -40 || x > viewportW + 40 || y < -40 || y > viewportH + 40) return;

    this.onFloatingText({
      id: this.floatingIdCounter++,
      text,
      kind,
      x: Math.round(x + (Math.random() - 0.5) * 18),
      y: Math.round(y),
    });
  }

  public update(dt: number, realDt: number, heroPos: THREE.Vector3): void {
    // Decay shake trauma & hitstop in real time
    this.shakeTrauma = Math.max(0, this.shakeTrauma - realDt * 2.4);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - realDt);
    }

    // 1. Update pooled particles
    let anyActive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyActive = true;
      p.life -= realDt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= p.gravity * realDt;
      p.x += p.vx * realDt;
      p.y += p.vy * realDt;
      p.z += p.vz * realDt;
      const ratio = Math.max(0, p.life / p.maxLife);
      const s = p.scale * ratio;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyActive) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.progress += dt / proj.duration;
      const t = Math.min(1, proj.progress);

      _tempPos.lerpVectors(proj.start, proj.target, t);
      _tempPos.y += Math.sin(t * Math.PI) * proj.arcHeight;
      proj.mesh.position.copy(_tempPos);

      if (t < 0.99) {
        const tNext = Math.min(1, t + 0.05);
        _nextPos.lerpVectors(proj.start, proj.target, tNext);
        _nextPos.y += Math.sin(tNext * Math.PI) * proj.arcHeight;
        proj.mesh.lookAt(_nextPos);
      }

      if (proj.progress >= 1) {
        this.fxGroup.remove(proj.mesh);
        const impact = proj.target.clone();
        const cb = proj.onImpact;
        this.projectiles.splice(i, 1);
        cb(impact);
      }
    }

    // 3. Update flying dawn coins homing toward hero
    for (let i = this.flyingCoins.length - 1; i >= 0; i--) {
      const c = this.flyingCoins[i];
      c.progress += dt / c.duration;
      if (c.progress < 0) {
        c.mesh.visible = false;
        continue;
      }
      c.mesh.visible = true;
      const t = Math.min(1, c.progress);
      const ease = t * t * (3 - 2 * t);
      _tempPos.set(heroPos.x, heroPos.y + 1.2, heroPos.z);
      c.mesh.position.lerpVectors(c.start, _tempPos, ease);
      c.mesh.position.y += Math.sin(t * Math.PI) * c.arcHeight;
      c.mesh.rotation.y += dt * 11;

      if (t >= 1) {
        this.fxGroup.remove(c.mesh);
        const val = c.goldValue;
        this.flyingCoins.splice(i, 1);
        this.onCoinArrived?.(val, heroPos);
      }
    }

    // 4. Update ground telegraph / AoE rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.elapsed += dt;
      const t = Math.min(1, r.elapsed / r.duration);
      const rad = Math.max(0.05, r.maxRadius * t);
      r.fillMesh.scale.set(rad, 1, rad);
      if (r.isDanger) {
        const pulse = t > 0.7 ? 0.55 + Math.sin(r.elapsed * 32) * 0.3 : 0.34;
        (r.fillMesh.material as THREE.MeshBasicMaterial).opacity = pulse;
        if (r.innerSigil) {
          r.innerSigil.rotation.y += dt * 4.5;
          const s = 0.85 + Math.sin(r.elapsed * 18) * 0.22;
          r.innerSigil.scale.set(s, 1, s);
        }
      }
      if (t >= 1) {
        this.fxGroup.remove(r.mesh);
        this.fxGroup.remove(r.fillMesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        r.fillMesh.geometry.dispose();
        (r.fillMesh.material as THREE.Material).dispose();
        if (r.innerSigil) {
          this.fxGroup.remove(r.innerSigil);
          r.innerSigil.geometry.dispose();
          (r.innerSigil.material as THREE.Material).dispose();
        }
        const cb = r.onComplete;
        this.rings.splice(i, 1);
        cb?.();
      }
    }
  }

  public clearAll(): void {
    for (const p of this.projectiles) this.fxGroup.remove(p.mesh);
    this.projectiles = [];
    for (const c of this.flyingCoins) this.fxGroup.remove(c.mesh);
    this.flyingCoins = [];
    for (const r of this.rings) {
      this.fxGroup.remove(r.mesh);
      this.fxGroup.remove(r.fillMesh);
      r.mesh.geometry.dispose();
      (r.mesh.material as THREE.Material).dispose();
      r.fillMesh.geometry.dispose();
      (r.fillMesh.material as THREE.Material).dispose();
      if (r.innerSigil) {
        this.fxGroup.remove(r.innerSigil);
        r.innerSigil.geometry.dispose();
        (r.innerSigil.material as THREE.Material).dispose();
      }
    }
    this.rings = [];
  }

  public dispose(): void {
    this.clearAll();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.arrowGeo.dispose();
    this.javelinGeo.dispose();
    this.cannonGeo.dispose();
    this.orbGeo.dispose();
    this.coinGeo.dispose();
    this.matArrow.dispose();
    this.matJavelin.dispose();
    this.matCannon.dispose();
    this.matIce.dispose();
    this.matArcane.dispose();
    this.matDark.dispose();
    this.matFireBomb.dispose();
    this.matCoin.dispose();
    this.scene.remove(this.fxGroup);
  }
}
