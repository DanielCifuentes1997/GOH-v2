import * as THREE from 'three';
import type { WeaponId } from './types';

export type HeroWeaponMeshes = Record<'espada' | 'escudo' | 'arco' | 'flecha' | 'carcaj', THREE.Mesh>;

// Medidas en unidades del cuerpo (el héroe mide 1 antes de escalar).
const BLADE_TIP = 0.43;
const STRING_REST = -0.049;
const LIMB_JOINTS = [0.07, 0.17, 0.316];

export function weaponMeshesOf(scene: THREE.Object3D): HeroWeaponMeshes | null {
  const out: Partial<HeroWeaponMeshes> = {};
  for (const name of ['espada', 'escudo', 'arco', 'flecha', 'carcaj'] as const) {
    const mesh = scene.getObjectByName(name) as THREE.Mesh | undefined;
    if (!mesh?.isMesh) return null;
    out[name] = mesh;
  }
  return out as HeroWeaponMeshes;
}

function copyOf(mesh: THREE.Mesh): THREE.Mesh {
  const m = new THREE.Mesh(mesh.geometry, mesh.material);
  m.name = mesh.name;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Arco con palas que se doblan y cuerda que sigue a la mano que tira.
class HeroBow {
  readonly root = new THREE.Group();
  private limbs: THREE.Bone[] = [];
  private tips: THREE.Bone[] = [];
  private strings: THREE.Mesh[] = [];
  private arrow: THREE.Mesh;
  private node = new THREE.Vector3(0, 0, STRING_REST);
  private hand = new THREE.Vector3();
  private drawn = false;
  private sinceRelease = 9;

  constructor(meshes: HeroWeaponMeshes) {
    const base = new THREE.Bone();
    const bones = [base];
    for (const s of [1, -1]) {
      const inner = new THREE.Bone();
      const outer = new THREE.Bone();
      const tip = new THREE.Bone();
      inner.position.set(0, s * LIMB_JOINTS[0], 0.004);
      outer.position.set(0, s * (LIMB_JOINTS[1] - LIMB_JOINTS[0]), -0.018);
      tip.position.set(0, s * (LIMB_JOINTS[2] - LIMB_JOINTS[1]), -0.032);
      base.add(inner);
      inner.add(outer);
      outer.add(tip);
      bones.push(inner, outer, tip);
      this.limbs.push(inner, outer);
      this.tips.push(tip);
    }
    this.root.add(base);
    this.root.updateMatrixWorld(true);

    const geo = meshes.arco.geometry.clone();
    const pos = geo.attributes.position;
    const index = new Uint16Array(pos.count * 4);
    const weight = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const y = Math.abs(pos.getY(i));
      const k = pos.getY(i) > 0 ? 1 : 4;
      const a = THREE.MathUtils.smoothstep(y, 0.05, 0.11);
      const b = THREE.MathUtils.smoothstep(y, 0.13, 0.22);
      index.set([0, k, k + 1, 0], i * 4);
      weight.set([1 - a, a * (1 - b), a * b, 0], i * 4);
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    const wood = new THREE.SkinnedMesh(geo, meshes.arco.material);
    wood.castShadow = true;
    wood.frustumCulled = false;
    this.root.add(wood);
    wood.bind(new THREE.Skeleton(bones), new THREE.Matrix4());

    const cord = new THREE.CylinderGeometry(0.0014, 0.0014, 1, 4).translate(0, 0.5, 0);
    const cordMat = new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.8 });
    for (let i = 0; i < 2; i++) {
      const s = new THREE.Mesh(cord, cordMat);
      this.strings.push(s);
      this.root.add(s);
    }
    this.arrow = copyOf(meshes.flecha);
    this.arrow.visible = false;
    this.root.add(this.arrow);
    this.shape(0);
  }

  // hand: punto de agarre de la mano derecha; drawing: la animación está en su tramo de tensar.
  update(dt: number, hand: THREE.Object3D, drawing: boolean): void {
    this.root.updateWorldMatrix(true, false);
    this.root.worldToLocal(hand.getWorldPosition(this.hand));
    const near = Math.abs(this.hand.x) < 0.06 && Math.abs(this.hand.y) < 0.07 && this.hand.z < STRING_REST + 0.03;
    const drawn = drawing && near;
    if (this.drawn && !drawn) this.sinceRelease = 0;
    this.drawn = drawn;
    this.sinceRelease += dt;
    if (drawn) this.node.copy(this.hand);
    else {
      const t = this.sinceRelease;
      this.node.set(0, 0, STRING_REST + 0.014 * Math.exp(-t * 9) * Math.cos(t * 95));
    }
    this.arrow.visible = drawn;
    if (drawn) {
      this.arrow.position.copy(this.node);
      _dir.set(0.012, 0.016, 0.008).sub(this.node).normalize();
      this.arrow.quaternion.setFromUnitVectors(_forward, _dir);
    }
    this.shape(drawn ? THREE.MathUtils.clamp((-this.node.z - 0.05) / 0.24, 0, 1) : 0);
  }

  private shape(pull: number): void {
    const a = pull * 0.2;
    this.limbs[0].rotation.x = -a;
    this.limbs[1].rotation.x = -a * 1.35;
    this.limbs[2].rotation.x = a;
    this.limbs[3].rotation.x = a * 1.35;
    this.root.updateWorldMatrix(false, true);
    this.tips.forEach((tip, i) => {
      this.root.worldToLocal(tip.getWorldPosition(_dir)).sub(this.node);
      const s = this.strings[i];
      s.position.copy(this.node);
      s.scale.y = _dir.length();
      s.quaternion.setFromUnitVectors(_up, _dir.normalize());
    });
  }
}

const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _forward = new THREE.Vector3(0, 0, 1);

function createStaff(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3423, roughness: 0.92 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xa8792f, metalness: 0.85, roughness: 0.42 });
  const crystal = new THREE.MeshStandardMaterial({ color: 0x67d8f0, emissive: 0x2aa8d8, emissiveIntensity: 1.6, roughness: 0.18 });
  // Vara torcida: un tubo que ondula un poco para que no parezca un palo de fábrica.
  const spine = new THREE.CatmullRomCurve3(
    [-0.6, -0.4, -0.2, 0, 0.16, 0.29].map((y, i) => new THREE.Vector3(Math.sin(i * 2.1) * 0.006, y, Math.cos(i * 1.7) * 0.005)),
  );
  g.add(new THREE.Mesh(new THREE.TubeGeometry(spine, 24, 0.0115, 7), wood));
  for (const y of [-0.58, 0.075, 0.27]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.022, 10), gold);
    ring.position.y = y;
    g.add(ring);
  }
  for (let i = 0; i < 3; i++) {
    const claw = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.006, 0.27, 0),
          new THREE.Vector3(0.042, 0.31, 0),
          new THREE.Vector3(0.04, 0.36, 0),
          new THREE.Vector3(0.016, 0.4, 0),
        ]),
        8,
        0.0055,
        5,
      ),
      gold,
    );
    claw.rotation.y = (i / 3) * Math.PI * 2;
    g.add(claw);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), crystal);
  gem.scale.y = 1.5;
  gem.position.y = 0.345;
  g.add(gem);
  g.traverse((o) => {
    o.castShadow = (o as THREE.Mesh).isMesh === true;
  });
  return g;
}

const TRAIL_SAMPLES = 12;
const TRAIL_SMOOTH = 4;
const TRAIL_POINTS = (TRAIL_SAMPLES - 1) * TRAIL_SMOOTH + 1;
const TRAIL_LIFE = 0.12;

interface TrailSample {
  a: THREE.Vector3;
  b: THREE.Vector3;
  age: number;
}

function between(out: THREE.Vector3, p: THREE.Vector3[], t: number): THREE.Vector3 {
  const t2 = t * t;
  const t3 = t2 * t;
  return out
    .set(0, 0, 0)
    .addScaledVector(p[0], (-t3 + 2 * t2 - t) / 2)
    .addScaledVector(p[1], (3 * t3 - 5 * t2 + 2) / 2)
    .addScaledVector(p[2], (-3 * t3 + 4 * t2 + t) / 2)
    .addScaledVector(p[3], (t3 - t2) / 2);
}

// Estela de la punta de la hoja durante el golpe; se guarda en el espacio del mundo y se curva entre cuadros.
class SwordTrail {
  readonly mesh: THREE.Mesh;
  private samples: TrailSample[] = [];
  private geo = new THREE.BufferGeometry();
  private position = new Float32Array(TRAIL_POINTS * 6);
  private color = new Float32Array(TRAIL_POINTS * 6);

  constructor() {
    const index: number[] = [];
    for (let i = 0; i < TRAIL_POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo.setIndex(index);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.position, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.color, 3));
    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(dt: number, sword: THREE.Object3D, swinging: boolean): void {
    for (const s of this.samples) s.age += dt;
    this.samples = this.samples.filter((s) => s.age < TRAIL_LIFE);
    if (swinging) {
      this.samples.unshift({
        a: sword.localToWorld(new THREE.Vector3(0, BLADE_TIP * 0.55, 0)),
        b: sword.localToWorld(new THREE.Vector3(0, BLADE_TIP, 0)),
        age: 0,
      });
      // Si el héroe viaja a otro lugar, la estela no cruza el mapa.
      if (this.samples[1]?.b.distanceTo(this.samples[0].b) > 4) this.samples.length = 1;
      this.samples.length = Math.min(this.samples.length, TRAIL_SAMPLES);
    }
    this.mesh.visible = this.samples.length > 1;
    const parent = this.mesh.parent;
    if (!this.mesh.visible || !parent) return;
    const last = this.samples.length - 1;
    const at = (i: number) => this.samples[THREE.MathUtils.clamp(i, 0, last)];
    for (let i = 0; i < TRAIL_POINTS; i++) {
      const u = Math.min(i / TRAIL_SMOOTH, last);
      const k = Math.min(Math.floor(u), last - 1);
      const t = u - k;
      const near = [at(k - 1), at(k), at(k + 1), at(k + 2)];
      parent.worldToLocal(between(_dir, near.map((s) => s.a), t)).toArray(this.position, i * 6);
      parent.worldToLocal(between(_dir, near.map((s) => s.b), t)).toArray(this.position, i * 6 + 3);
      const glow = 0.26 * (1 - THREE.MathUtils.lerp(at(k).age, at(k + 1).age, t) / TRAIL_LIFE) ** 2;
      this.color.fill(0, i * 6, i * 6 + 3);
      this.color.set([glow * 0.95, glow * 0.97, glow], i * 6 + 3);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

export interface HeroGearState {
  dt: number;
  swinging: boolean;
  drawing: boolean;
}

// Armas del modelo: cada una cuelga del punto de agarre que trae el esqueleto en la mano.
export class HeroGear {
  readonly slots: Record<WeaponId, THREE.Group> = { sword: new THREE.Group(), bow: new THREE.Group(), staff: new THREE.Group() };
  private sword: THREE.Mesh;
  private bow: HeroBow;
  private trail = new SwordTrail();
  private shield: THREE.Mesh | null = null;
  private quiver: THREE.Mesh | null = null;
  private equipped: WeaponId = 'sword';

  constructor(
    model: THREE.Object3D,
    meshes: HeroWeaponMeshes,
    private rightGrip: THREE.Object3D,
    leftGrip: THREE.Object3D,
    back: THREE.Object3D | undefined,
    withShield: boolean,
  ) {
    this.sword = copyOf(meshes.espada);
    this.sword.rotation.y = -Math.PI / 2;
    this.slots.sword.add(this.sword);
    this.bow = new HeroBow(meshes);
    this.slots.bow.add(this.bow.root);
    this.slots.staff.add(createStaff());
    rightGrip.add(this.slots.sword, this.slots.staff);
    leftGrip.add(this.slots.bow);
    model.add(this.trail.mesh);
    if (withShield) {
      this.shield = copyOf(meshes.escudo);
      this.shield.position.z = 0.03;
      leftGrip.add(this.shield);
    }
    if (back) {
      this.quiver = copyOf(meshes.carcaj);
      [-0.012, 0.004, 0.014].forEach((x, i) => {
        const arrow = copyOf(meshes.flecha);
        arrow.rotation.x = Math.PI / 2;
        arrow.position.set(x, 0.24 - i * 0.008, i % 2 ? 0.01 : -0.006);
        this.quiver!.add(arrow);
      });
      back.add(this.quiver);
    }
    this.show('sword');
  }

  show(weapon: WeaponId): void {
    this.equipped = weapon;
    for (const id of ['sword', 'bow', 'staff'] as const) this.slots[id].visible = id === weapon;
    if (this.shield) this.shield.visible = weapon === 'sword';
    if (this.quiver) this.quiver.visible = weapon === 'bow';
  }

  update({ dt, swinging, drawing }: HeroGearState): void {
    if (this.equipped === 'bow') this.bow.update(dt, this.rightGrip, drawing);
    this.trail.update(dt, this.sword, swinging && this.equipped === 'sword');
  }
}
