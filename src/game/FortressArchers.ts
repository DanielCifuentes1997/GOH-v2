import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AudioManager } from './AudioManager';
import type { AlliedSoldier } from './BuildingSystem';
import type { CombatAndFX } from './CombatAndFX';
import { DIFFICULTIES } from './config';
import { groundHeightAt, resolveObstacleCollisions } from './rules';
import type { BiomeId, BiomeMapLayout, DifficultyId, FortressLayout, Vec2 } from './types';

// Arqueros sobre las murallas de la fortaleza enemiga y cierre del recinto para el héroe y su escolta.

export const FORTRESS_ARCHERS = {
  // Metros desde la muralla: más que cualquier arma del héroe y lejos de cuevas, campamentos y del saliente.
  range: 35,
  cooldown: 2.2,
  damage: { emerald: 14, fjord: 16, crater: 18 } as Record<BiomeId, number>,
  spacing: 8,
  arrowSpeed: 34,
  // La flecha solo hiere cerca de donde cae: cambiar de dirección la esquiva.
  hitRadius: 1.6,
};

export const WALL_TOP = 4.8;
// Los personajes no se acercan más que esto a la cara de la muralla.
const FORTRESS_MARGIN = 1.6;

export function distanceToFortress(f: FortressLayout, x: number, z: number): number {
  return Math.hypot(Math.max(0, Math.abs(x - f.pos.x) - f.width / 2), Math.max(0, Math.abs(z - f.pos.z) - f.depth / 2));
}

// Nadie del bando del jugador entra al recinto, ni por las puertas abiertas: sale por el lado más cercano.
export function clampOutsideFortress(f: FortressLayout, x: number, z: number, pad: number): Vec2 {
  const hw = f.width / 2 + FORTRESS_MARGIN + Math.abs(pad);
  const hd = f.depth / 2 + FORTRESS_MARGIN + Math.abs(pad);
  const lx = x - f.pos.x;
  const lz = z - f.pos.z;
  const px = hw - Math.abs(lx);
  const pz = hd - Math.abs(lz);
  if (px <= 0 || pz <= 0) return { x, z };
  if (px < pz) return { x: f.pos.x + (lx < 0 ? -hw : hw), z };
  return { x, z: f.pos.z + (lz < 0 ? -hd : hd) };
}

// Punto de la muralla donde queda la puerta de una ruta (coordenadas locales de la fortaleza).
export function fortressGateOnWall(f: FortressLayout, gate: Vec2): Vec2 {
  const gx = gate.x - f.pos.x;
  const gz = gate.z - f.pos.z;
  const t = Math.min(f.width / 2 / Math.max(Math.abs(gx), 0.001), f.depth / 2 / Math.max(Math.abs(gz), 0.001));
  return { x: gx * t, z: gz * t };
}

// Puertas sin repetir: varias rutas pueden salir por la misma.
export function fortressGates(layout: BiomeMapLayout): Vec2[] {
  const f = layout.fortress;
  if (!f) return [];
  const gates: Vec2[] = [];
  for (const p of layout.portals) {
    const g = fortressGateOnWall(f, p.pos);
    if (!gates.some((o) => Math.hypot(o.x - g.x, o.z - g.z) < 1)) gates.push(g);
  }
  return gates;
}

// Puestos en lo alto de la muralla, repartidos por los cuatro lados y sin tapar las puertas.
export function archerPosts(layout: BiomeMapLayout): Vec2[] {
  const f = layout.fortress;
  if (!f) return [];
  const gates = fortressGates(layout);
  const hw = f.width / 2;
  const hd = f.depth / 2;
  const posts: Vec2[] = [];
  const side = (len: number, at: (t: number) => Vec2) => {
    const n = Math.floor((len - 7) / FORTRESS_ARCHERS.spacing);
    for (let i = 0; i <= n; i++) {
      const p = at((i - n / 2) * FORTRESS_ARCHERS.spacing);
      if (gates.some((g) => Math.hypot(g.x - p.x, g.z - p.z) < 7.6)) continue;
      posts.push({ x: f.pos.x + p.x, z: f.pos.z + p.z });
    }
  };
  side(f.width, (t) => ({ x: t, z: -hd }));
  side(f.width, (t) => ({ x: t, z: hd }));
  side(f.depth, (t) => ({ x: -hw, z: t }));
  side(f.depth, (t) => ({ x: hw, z: t }));
  return posts;
}

// Hacia afuera de la muralla donde está la puerta.
export function gateNormal(f: FortressLayout, gate: Vec2): Vec2 {
  return Math.abs(Math.abs(gate.x) - f.width / 2) < 0.01 ? { x: Math.sign(gate.x), z: 0 } : { x: 0, z: Math.sign(gate.z) };
}

export function isInsideFortress(f: FortressLayout, x: number, z: number, margin = 0): boolean {
  return Math.abs(x - f.pos.x) < f.width / 2 + margin && Math.abs(z - f.pos.z) < f.depth / 2 + margin;
}

// Con una brecha abierta se puede entrar por ella; las puertas que siguen en pie todavía frenan.
export function blockClosedGates(f: FortressLayout, closed: Vec2[], x: number, z: number, pad: number): Vec2 {
  const circles = closed.flatMap((g) => {
    const n = gateNormal(f, g);
    return [-2, 0, 2].map((k) => ({ x: f.pos.x + g.x + n.z * k, z: f.pos.z + g.z + n.x * k, radius: 1.5 }));
  });
  return resolveObstacleCollisions(x, z, pad, circles);
}

// Hay muralla en pie entre dos puntos: uno adentro, otro afuera, y la línea no pasa por una brecha.
export function wallBetween(f: FortressLayout, openGates: Vec2[], a: Vec2, b: Vec2, breachHalfWidth: number): boolean {
  if (isInsideFortress(f, a.x, a.z) === isInsideFortress(f, b.x, b.z)) return false;
  for (const g of openGates) {
    const n = gateNormal(f, g);
    const ax = a.x - f.pos.x - g.x;
    const az = a.z - f.pos.z - g.z;
    const bx = b.x - f.pos.x - g.x;
    const bz = b.z - f.pos.z - g.z;
    const da = ax * n.x + az * n.z;
    const db = bx * n.x + bz * n.z;
    if (da * db > 0 || da === db) continue;
    const t = da / (da - db);
    if (Math.abs((ax + (bx - ax) * t) * n.z + (az + (bz - az) * t) * n.x) <= breachHalfWidth) return false;
  }
  return true;
}

// Puestos sobre la muralla a los lados de una puerta, con su pie por dentro.
export function battlementPost(f: FortressLayout, gate: Vec2, i: number): { top: Vec2; foot: Vec2 } {
  const n = gateNormal(f, gate);
  const half = (n.x === 0 ? f.width : f.depth) / 2 - 1.4;
  const at = n.x === 0 ? gate.x : gate.z;
  const along = Math.max(-half, Math.min(half, at + (i % 2 === 0 ? 1 : -1) * (4.6 + Math.floor(i / 2) * 1.4)));
  const p = (back: number): Vec2 =>
    n.x === 0
      ? { x: f.pos.x + along, z: f.pos.z + gate.z - n.z * back }
      : { x: f.pos.x + gate.x - n.x * back, z: f.pos.z + along };
  return { top: p(0), foot: p(2.8) };
}

// Para ir de un lado a otro de la muralla se pasa por la puerta caída más cercana.
export function fortressStep(f: FortressLayout, openGates: Vec2[], from: Vec2, to: Vec2): Vec2 {
  const inside = isInsideFortress(f, from.x, from.z);
  if (openGates.length === 0 || inside === isInsideFortress(f, to.x, to.z)) return to;
  let best = to;
  let bestD = Infinity;
  for (const g of openGates) {
    const n = gateNormal(f, g);
    const gx = f.pos.x + g.x;
    const gz = f.pos.z + g.z;
    const d = Math.hypot(from.x - gx, from.z - gz) + Math.hypot(to.x - gx, to.z - gz);
    if (d >= bestD) continue;
    bestD = d;
    const across = Math.abs((from.x - gx) * n.z) + Math.abs((from.z - gz) * n.x);
    const side = inside ? -1 : 1;
    // Primero se pone frente a la brecha y después la cruza.
    const out = across > 4 ? side * 5 : -side * 5;
    best = { x: gx + n.x * out, z: gz + n.z * out };
  }
  return best;
}

// Puestos en el patio, por filas detrás de la puerta principal.
export function courtyardPost(f: FortressLayout, gate: Vec2, i: number): Vec2 {
  const n = gateNormal(f, gate);
  const side = ((i % 5) - 2) * 3;
  const back = 6 + Math.floor(i / 5) * 2.4;
  return { x: f.pos.x + gate.x - n.x * back + n.z * side, z: f.pos.z + gate.z - n.z * back + n.x * side };
}

const LOOK: Record<BiomeId, { skin: number; cloth: number; hood: number }> = {
  emerald: { skin: 0x6f8f3e, cloth: 0x5a4026, hood: 0x3b2a1a },
  fjord: { skin: 0xc9a58a, cloth: 0x4a5868, hood: 0x8a97a6 },
  crater: { skin: 0xb98f7a, cloth: 0x7a1f1a, hood: 0x2a1518 },
};

function archerGeometry(biomeId: BiomeId): THREE.BufferGeometry {
  const look = LOOK[biomeId];
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number) => {
    const geo = g.index ? g.toNonIndexed() : g;
    const c = new THREE.Color(color);
    const n = geo.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geo);
  };
  add(new THREE.CylinderGeometry(0.3, 0.46, 1.15, 6).translate(0, 0.62, 0), look.cloth);
  add(new THREE.SphereGeometry(0.25, 7, 5).translate(0, 1.45, 0.03), look.skin);
  add(new THREE.ConeGeometry(0.35, 0.62, 6).translate(0, 1.68, -0.05), look.hood);
  add(new THREE.BoxGeometry(0.15, 0.15, 0.75).translate(0.24, 1.08, 0.38), look.cloth);
  add(new THREE.BoxGeometry(0.15, 0.15, 0.5).translate(-0.28, 1.05, 0.16), look.cloth);
  add(new THREE.TorusGeometry(0.62, 0.045, 4, 9, Math.PI).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2).translate(0.24, 1.1, 0.72), 0x3b2412);
  add(new THREE.BoxGeometry(0.02, 1.2, 0.02).translate(0.24, 1.1, 0.72), 0xd8cfc0);
  add(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 5).rotateZ(0.4).translate(-0.12, 1.05, -0.36), look.hood);
  return mergeGeometries(parts);
}

export interface ArcherTargets {
  hero: { pos: THREE.Vector3; isAlive: () => boolean; takeDamage: (amount: number) => void };
  soldiers: AlliedSoldier[];
  damageSoldier: (s: AlliedSoldier, amount: number) => void;
}

interface Archer {
  x: number;
  y: number;
  z: number;
  yaw: number;
  restYaw: number;
  timer: number;
  alive: boolean;
}

export class FortressArchers {
  public readonly root = new THREE.Group();
  // El héroe está al alcance de las murallas.
  public heroInRange = false;
  private archers: Archer[] = [];
  private mesh: THREE.InstancedMesh | null = null;
  private fortress: FortressLayout | null;
  private damage: number;
  // Última posición de cada blanco, para apuntar a donde va.
  private lastPos = new WeakMap<object, Vec2>();
  private dummy = new THREE.Object3D();

  constructor(layout: BiomeMapLayout, biomeId: BiomeId, difficulty: DifficultyId) {
    this.fortress = layout.fortress ?? null;
    this.damage = Math.round(FORTRESS_ARCHERS.damage[biomeId] * DIFFICULTIES[difficulty].enemyDamageMult);
    const f = this.fortress;
    if (!f) return;
    this.archers = archerPosts(layout).map((p, i) => {
      const restYaw = Math.abs(Math.abs(p.x - f.pos.x) - f.width / 2) < 0.1 ? Math.atan2(p.x - f.pos.x, 0) : Math.atan2(0, p.z - f.pos.z);
      return { x: p.x, y: groundHeightAt(p.x, p.z, biomeId) + WALL_TOP, z: p.z, yaw: restYaw, restYaw, timer: (i * 0.37) % FORTRESS_ARCHERS.cooldown, alive: true };
    });
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    this.mesh = new THREE.InstancedMesh(archerGeometry(biomeId), mat, this.archers.length);
    this.mesh.castShadow = true;
    this.root.add(this.mesh);
    this.writeMatrices();
    this.mesh.computeBoundingSphere();
  }

  public posts(): Array<{ x: number; y: number; z: number }> {
    return this.archers.map((a) => ({ x: a.x, y: a.y, z: a.z }));
  }

  public setAlive(index: number, alive: boolean): void {
    if (!this.archers[index]) return;
    this.archers[index].alive = alive;
    this.writeMatrices();
  }

  public reviveAll(): void {
    for (const a of this.archers) a.alive = true;
    this.writeMatrices();
  }

  public update(dt: number, targets: ArcherTargets, combat: CombatAndFX, audio: AudioManager): void {
    const f = this.fortress;
    if (!f || !this.mesh || dt <= 0) return;
    const range = FORTRESS_ARCHERS.range;
    const near: Array<{ pos: THREE.Vector3; vx: number; vz: number; soldier: AlliedSoldier | null }> = [];
    const track = (key: object, pos: THREE.Vector3, soldier: AlliedSoldier | null) => {
      const last = this.lastPos.get(key);
      this.lastPos.set(key, { x: pos.x, z: pos.z });
      if (distanceToFortress(f, pos.x, pos.z) > range) return;
      // Un salto grande entre fotogramas es un traslado, no una carrera.
      const vx = last ? (pos.x - last.x) / dt : 0;
      const vz = last ? (pos.z - last.z) / dt : 0;
      const real = Math.hypot(vx, vz) < 40;
      near.push({ pos, vx: real ? vx : 0, vz: real ? vz : 0, soldier });
    };
    if (targets.hero.isAlive()) track(targets.hero.pos, targets.hero.pos, null);
    for (const s of targets.soldiers) if (s.alive) track(s, s.pos, s);
    this.heroInRange = near.some((t) => t.soldier === null) && this.archers.some((a) => a.alive);

    for (const a of this.archers) {
      if (!a.alive) continue;
      a.timer = Math.max(0, a.timer - dt);
      let best: (typeof near)[number] | null = null;
      let bestD = range;
      for (const t of near) {
        const d = Math.hypot(t.pos.x - a.x, t.pos.z - a.z);
        if (d <= bestD) {
          bestD = d;
          best = t;
        }
      }
      const wanted = best ? Math.atan2(best.pos.x - a.x, best.pos.z - a.z) : a.restYaw;
      const turn = Math.atan2(Math.sin(wanted - a.yaw), Math.cos(wanted - a.yaw));
      a.yaw += turn * Math.min(1, dt * 7);
      if (best && a.timer <= 0) {
        a.timer = FORTRESS_ARCHERS.cooldown * (0.9 + Math.random() * 0.2);
        this.shoot(a, best, targets, combat, audio);
      }
    }
    if (near.length > 0 || this.archers.some((a) => Math.abs(a.yaw - a.restYaw) > 0.01)) this.writeMatrices();
  }

  private shoot(
    a: Archer,
    t: { pos: THREE.Vector3; vx: number; vz: number; soldier: AlliedSoldier | null },
    targets: ArcherTargets,
    combat: CombatAndFX,
    audio: AudioManager,
  ): void {
    audio.playBowShot();
    const start = new THREE.Vector3(a.x, a.y + 1.1, a.z);
    const aim = new THREE.Vector3(t.pos.x, t.pos.y + 1.1, t.pos.z);
    // Dos vueltas bastan para que el tiempo de vuelo y el punto de encuentro coincidan.
    for (let i = 0; i < 2; i++) {
      const flight = start.distanceTo(aim) / FORTRESS_ARCHERS.arrowSpeed;
      aim.x = t.pos.x + t.vx * flight;
      aim.z = t.pos.z + t.vz * flight;
    }
    combat.spawnProjectile({
      kind: 'arrow',
      start,
      targetPos: aim,
      speed: FORTRESS_ARCHERS.arrowSpeed,
      arcHeight: 2.2,
      damage: this.damage,
      fromEnemy: true,
      onImpact: (pos) => {
        combat.spawnBurst(pos, 0xf5b971, 5, 4, 0.5, 0.25);
        if (Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z) > FORTRESS_ARCHERS.hitRadius) return;
        if (t.soldier) {
          if (t.soldier.alive) targets.damageSoldier(t.soldier, this.damage);
        } else if (targets.hero.isAlive()) {
          targets.hero.takeDamage(this.damage);
        }
      },
    });
  }

  private writeMatrices(): void {
    if (!this.mesh) return;
    this.archers.forEach((a, i) => {
      this.dummy.position.set(a.x, a.y, a.z);
      this.dummy.rotation.set(0, a.yaw, 0);
      this.dummy.scale.setScalar(a.alive ? 1.25 : 0);
      this.dummy.updateMatrix();
      this.mesh!.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh?.geometry.dispose();
    (this.mesh?.material as THREE.Material | undefined)?.dispose();
  }
}
