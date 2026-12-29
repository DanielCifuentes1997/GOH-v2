import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assetUrl } from './assetUrl';
import { HeroCape } from './HeroCape';
import { HeroGear, weaponMeshesOf, type HeroWeaponMeshes } from './HeroGear';
import type { CommanderId, WeaponId } from './types';

// Comandantes que ya tienen modelo 3D propio; los demás siguen con el modelo procedural.
export const HERO_MODEL_URLS: Partial<Record<CommanderId, string>> = {
  aldric: assetUrl('models/aldric.glb'),
  torvald: assetUrl('models/torvald.glb'),
};
const HERO_WEAPONS_URL = assetUrl('models/armas.glb');

// Misma altura que tenía el héroe procedural (2,27 con la cresta del casco).
export const HERO_MODEL_HEIGHT = 2.25;
// Torvald cuenta hasta la punta de los cuernos; el escudo de Aldric ya viene en su modelo.
const HERO_TRAITS: Partial<Record<CommanderId, Pick<GltfHeroAsset, 'height' | 'shield'>>> = {
  torvald: { height: 2.42, shield: true },
};
// El golpe de espada se reproduce en este tiempo para encajar con el ataque del juego (0,44 s).
export const HERO_ATTACK_SECONDS = 0.45;

// La espada encadena golpes si el siguiente llega antes de este tiempo.
const COMBO_WINDOW = 0.9;
// Después de pelear se queda en guardia un rato antes de relajarse.
const GUARD_SECONDS = 4;

export interface GltfHeroAsset {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  height?: number;
  shield?: boolean;
  weapons?: HeroWeaponMeshes;
}

export type HeroAnimRole =
  | 'idle'
  | 'guard'
  | 'run'
  | 'attack'
  | 'special'
  | 'bow_idle'
  | 'bow'
  | 'staff_idle'
  | 'staff'
  | 'hit'
  | 'death';

type HeroShot = 'attack' | 'special' | 'bow' | 'staff' | 'hit';

const OWN_CLIP = /^goh_(idle|guard|run|attack|special|bow_idle|bow|staff_idle|staff|hit|death)(_\d+)?$/;
const ROLE_PATTERNS: Array<[HeroAnimRole, RegExp]> = [
  ['attack', /slash|attack|ataque/i],
  ['death', /defeat|death|die|derrota|caer/i],
  ['hit', /hit|impact|golpe/i],
  ['run', /^run|correr/i],
  ['idle', /idle|standing|relax|parado/i],
];
const LOOPS: HeroAnimRole[] = ['idle', 'guard', 'run', 'bow_idle', 'staff_idle'];
// El arco se dispara cada 0,3 s: la animación se acelera para alcanzar a tensar de nuevo.
const SHOT_SPEED: Partial<Record<HeroAnimRole, number>> = { bow: 1.34 };

export function animRoleOf(clipName: string): HeroAnimRole | null {
  const own = OWN_CLIP.exec(clipName);
  if (own) return own[1] as HeroAnimRole;
  for (const [role, pattern] of ROLE_PATTERNS) if (pattern.test(clipName)) return role;
  return null;
}

// Tripo exporta la cadera escalada y los huesos con traslación propia, y la carrera avanza sola.
// Se dejan las rotaciones y la cadera solo sube y baja, fija en su punto de reposo.
export function prepareHeroClip(clip: THREE.AnimationClip, hipsRest: THREE.Vector3): THREE.AnimationClip {
  const out = clip.clone();
  out.tracks = out.tracks.filter((t) => {
    const dot = t.name.lastIndexOf('.');
    const bone = t.name.slice(0, dot);
    const prop = t.name.slice(dot + 1);
    if (prop === 'scale') return false;
    if (prop === 'position') return /Hips$/.test(bone);
    return true;
  });
  const hips = out.tracks.find((t) => /Hips\.position$/.test(t.name));
  // Los movimientos propios ya vienen en el sitio y usan la cadera para cargar el peso.
  if (hips && !OWN_CLIP.test(clip.name)) {
    const v = hips.values;
    for (let i = 0; i < v.length; i += 3) {
      v[i] = hipsRest.x;
      v[i + 2] = hipsRest.z;
    }
  }
  return out;
}

// Piernas y cadera van en la capa baja; columna, brazos y cabeza en la alta.
const LOWER_BODY = /(Hips|UpLeg|Leg|Foot|Toe(Base|_End)?)\.[a-z]+$/;

export function splitClip(clip: THREE.AnimationClip, part: 'lower' | 'upper'): THREE.AnimationClip {
  const out = clip.clone();
  out.name = `${clip.name}#${part}`;
  out.tracks = out.tracks.filter((t) => LOWER_BODY.test(t.name) === (part === 'lower'));
  return out;
}

// Corriendo, las piernas mandan en la cadera: el giro que el golpe le daba pasa a la columna para seguir apuntando igual.
export function freeUpperClip(clip: THREE.AnimationClip, hipsRest: THREE.Quaternion): THREE.AnimationClip {
  const out = splitClip(clip, 'upper');
  out.name = `${clip.name}#free`;
  const hips = clip.tracks.find((t) => /Hips\.quaternion$/.test(t.name));
  const spine = out.tracks.find((t) => /Spine\.quaternion$/.test(t.name));
  if (!hips || !spine) return out;
  const times = hips.times.length > spine.times.length ? hips.times : spine.times;
  const values = new Float32Array(times.length * 4);
  const undo = hipsRest.clone().invert();
  const h = new THREE.Quaternion();
  const s = new THREE.Quaternion();
  const read = (t: THREE.KeyframeTrack, i: number, q: THREE.Quaternion) => q.fromArray(t.values, t.times.length === times.length ? i * 4 : 0);
  for (let i = 0; i < times.length; i++) {
    read(hips, i, h).premultiply(undo);
    read(spine, i, s).premultiply(h).normalize().toArray(values, i * 4);
  }
  out.tracks[out.tracks.indexOf(spine)] = new THREE.QuaternionKeyframeTrack(spine.name, times, values);
  return out;
}

const loaded = new Map<CommanderId, GltfHeroAsset>();
const pending = new Map<CommanderId, Promise<GltfHeroAsset | null>>();

let weaponsPending: Promise<HeroWeaponMeshes | null> | null = null;

function loadWeapons(): Promise<HeroWeaponMeshes | null> {
  weaponsPending ??= new GLTFLoader()
    .loadAsync(HERO_WEAPONS_URL)
    .then((gltf) => weaponMeshesOf(gltf.scene))
    .catch(() => null);
  return weaponsPending;
}

export function getLoadedHeroModel(id: CommanderId): GltfHeroAsset | undefined {
  return loaded.get(id);
}

export function loadHeroModel(id: CommanderId): Promise<GltfHeroAsset | null> {
  const url = HERO_MODEL_URLS[id];
  if (!url) return Promise.resolve(null);
  const cached = loaded.get(id);
  if (cached) return Promise.resolve(cached);
  let p = pending.get(id);
  if (!p) {
    p = Promise.all([new GLTFLoader().loadAsync(url), loadWeapons()])
      .then(([gltf, weapons]) => {
        const asset: GltfHeroAsset = {
          scene: gltf.scene,
          clips: gltf.animations,
          weapons: weapons ?? undefined,
          ...HERO_TRAITS[id],
        };
        loaded.set(id, asset);
        return asset;
      })
      .catch(() => null);
    pending.set(id, p);
  }
  return p;
}

function findBone(root: THREE.Object3D, name: string): THREE.Object3D | undefined {
  return root.getObjectByName(`mixamorig${name}`) ?? root.getObjectByName(`mixamorig:${name}`);
}

function createProvisionalSword(): THREE.Group {
  const sword = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xc8d0d8, metalness: 0.8, roughness: 0.35 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3f45, metalness: 0.6, roughness: 0.5 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3e2b, roughness: 0.9 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 0.014), steel);
  blade.position.y = 0.52;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.045), iron);
  guard.position.y = 0.13;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.17, 6), wood);
  grip.position.y = 0.035;
  sword.add(blade, guard, grip);
  return sword;
}

function renamed(clip: THREE.AnimationClip, suffix: string): THREE.AnimationClip {
  clip.name += suffix;
  return clip;
}

// No pinta nada, pero la malla que lo usa sigue dando sombra.
const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const ARM_BONES = /(ForeArm|Hand\w*)$/;
const armIndexes = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

// Copia de la malla con solo los triángulos de antebrazos y manos; comparte vértices y huesos con el cuerpo.
export function armsOnly(mesh: THREE.SkinnedMesh, model: THREE.Object3D): THREE.SkinnedMesh {
  let geo = armIndexes.get(mesh.geometry);
  if (!geo) {
    geo = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(mesh.geometry.attributes)) geo.setAttribute(name, attr);
    const isArm = mesh.skeleton.bones.map((b) => ARM_BONES.test(b.name));
    const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
    const weight = (v: number) => {
      let w = 0;
      for (let k = 0; k < 4; k++) if (isArm[skinIndex.getComponent(v, k)]) w += skinWeight.getComponent(v, k);
      return w;
    };
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    const keep: number[] = [];
    for (let i = 0; i < count; i += 3) {
      const tri = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      if (tri.every((v) => weight(v) > 0.45)) keep.push(...tri);
    }
    geo.setIndex(keep);
    armIndexes.set(mesh.geometry, geo);
  }
  const arms = new THREE.SkinnedMesh(geo, mesh.material);
  arms.name = 'brazos';
  arms.frustumCulled = false;
  arms.receiveShadow = true;
  arms.visible = false;
  (mesh.parent ?? model).add(arms);
  arms.position.copy(mesh.position);
  arms.quaternion.copy(mesh.quaternion);
  arms.scale.copy(mesh.scale);
  arms.bind(mesh.skeleton, mesh.bindMatrix);
  return arms;
}

interface Shot {
  // Cuerpo entero: quieto usa las tres piezas del mismo golpe; corriendo solo el torso.
  upper: THREE.AnimationAction;
  free: THREE.AnimationAction;
  lower: THREE.AnimationAction | null;
}

type Layer = 'lower' | 'upper' | 'full';

export class HeroAnimatedBody {
  public readonly model: THREE.Object3D;
  public readonly weaponSlots: Record<WeaponId, THREE.Group>;
  private mixer: THREE.AnimationMixer;
  // Capas: piernas y torso por separado para poder pelear corriendo; el cuerpo
  // completo se usa para recibir golpe y morir.
  private lower = new Map<HeroAnimRole, THREE.AnimationAction>();
  private upper = new Map<HeroAnimRole, THREE.AnimationAction>();
  private full = new Map<HeroAnimRole, THREE.AnimationAction>();
  private shots = new Map<HeroAnimRole, Shot[]>();
  private roleOf = new Map<THREE.AnimationAction, HeroAnimRole>();
  private active: Record<Layer, THREE.AnimationAction | null> = { lower: null, upper: null, full: null };
  private moving = false;
  private oneShot: HeroShot | null = null;
  private shot: Shot | null = null;
  private dead = false;
  private weapon: WeaponId = 'sword';
  private guardTimer = 0;
  private combo = 0;
  private sinceAttack = 99;
  private gear: HeroGear | null = null;
  private cape: HeroCape | null = null;
  private neckBone: THREE.Object3D | undefined;
  private bodyMeshes: THREE.SkinnedMesh[] = [];
  private arms: THREE.SkinnedMesh[] = [];
  private firstPerson = false;

  constructor(asset: GltfHeroAsset, proceduralWeapons?: Partial<Record<WeaponId, THREE.Group>>) {
    this.model = SkeletonUtils.clone(asset.scene);
    const box = new THREE.Box3().setFromObject(this.model);
    const height = Math.max(0.01, box.max.y - box.min.y);
    this.model.scale.setScalar((asset.height ?? HERO_MODEL_HEIGHT) / height);
    this.model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
      }
    });

    const hips = findBone(this.model, 'Hips');
    this.neckBone = findBone(this.model, 'Neck');
    this.model.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) this.bodyMeshes.push(o as THREE.SkinnedMesh);
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.buildActions(asset.clips, hips?.position.clone() ?? new THREE.Vector3(), hips?.quaternion.clone() ?? new THREE.Quaternion());
    this.mixer.addEventListener('finished', (ev) => {
      const mine = ev.action === this.active.full ? this.oneShot === 'hit' : ev.action === this.active.upper;
      if (this.oneShot && mine) this.finishOneShot();
    });

    this.cape = HeroCape.create(this.model, (name) => findBone(this.model, name));
    this.weaponSlots = this.createGear(asset) ?? this.createWeaponSlots(proceduralWeapons);
    this.refresh(0);
  }

  private buildActions(clips: THREE.AnimationClip[], hipsRest: THREE.Vector3, hipsTurn: THREE.Quaternion): void {
    const seen = new Set<string>();
    const action = (clip: THREE.AnimationClip, role: HeroAnimRole, once: boolean, speed = 1) => {
      const a = this.mixer.clipAction(clip);
      if (once) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      a.timeScale = speed;
      this.roleOf.set(a, role);
      return a;
    };
    for (const clip of clips) {
      const role = animRoleOf(clip.name);
      if (!role) continue;
      const own = OWN_CLIP.test(clip.name);
      // Los golpes propios admiten variantes; en lo demás manda la primera animación de cada papel.
      const key = own && role === 'attack' ? clip.name : role;
      if (seen.has(key)) continue;
      seen.add(key);
      const prepared = prepareHeroClip(clip, hipsRest);
      if (LOOPS.includes(role)) {
        this.lower.set(role, action(splitClip(prepared, 'lower'), role, false));
        this.upper.set(role, action(splitClip(prepared, 'upper'), role, false));
      } else if (role === 'hit' || role === 'death') {
        this.full.set(role, action(prepared, role, true, role === 'hit' && !own ? 2 : 1));
      } else {
        const speed = role === 'attack' ? clip.duration / HERO_ATTACK_SECONDS : (SHOT_SPEED[role] ?? 1);
        const list = this.shots.get(role) ?? [];
        // Dos copias de los disparos sueltos para fundir uno con el siguiente.
        const copies = own && role !== 'attack' ? 2 : 1;
        for (let i = 0; i < copies; i++) {
          const c = i ? prepared.clone() : prepared;
          if (i) c.name = `${prepared.name}@${i}`;
          list.push({
            upper: action(splitClip(c, 'upper'), role, true, speed),
            free: action(own ? freeUpperClip(c, hipsTurn) : renamed(splitClip(c, 'upper'), '#free'), role, true, speed),
            lower: own ? action(splitClip(c, 'lower'), role, true, speed) : null,
          });
        }
        this.shots.set(role, list);
      }
    }
  }

  public hasRole(role: HeroAnimRole): boolean {
    return this.lower.has(role) || this.shots.has(role) || this.full.has(role);
  }

  // Lo que se ve: muerte o golpe recibido (cuerpo completo), ataque (torso) o la base.
  public get currentRole(): HeroAnimRole | null {
    const a = this.active.full ?? this.active.upper;
    return (a && this.roleOf.get(a)) ?? null;
  }

  public get legsRole(): HeroAnimRole | null {
    return (this.active.lower && this.roleOf.get(this.active.lower)) ?? null;
  }

  public setWeapon(weapon: WeaponId): void {
    this.gear?.show(weapon);
    if (this.weapon === weapon) return;
    this.weapon = weapon;
    if (this.oneShot !== 'hit') this.oneShot = null;
    this.refresh(0.2);
  }

  // Primera persona: se ven solo los brazos y las armas; el cuerpo entero sigue ahí para dar sombra.
  public setFirstPerson(on: boolean): void {
    if (this.firstPerson === on) return;
    this.firstPerson = on;
    if (on && this.arms.length === 0) this.arms = this.bodyMeshes.map((m) => armsOnly(m, this.model));
    for (const a of this.arms) a.visible = on;
    for (const m of this.bodyMeshes) {
      const own = m.userData.ownMaterial as THREE.Material | undefined;
      if (on) {
        m.userData.ownMaterial = m.material;
        m.material = unseen;
      } else if (own) m.material = own;
    }
    this.refresh(0.2);
  }

  // Base del cuello en el espacio del modelo ya colocado: es lo que se ancla a los ojos.
  public neckIn(space: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 | null {
    if (!this.neckBone) return null;
    this.neckBone.updateWorldMatrix(true, false);
    return space.worldToLocal(this.neckBone.getWorldPosition(out));
  }

  public setMoving(moving: boolean): void {
    if (this.moving === moving) return;
    this.moving = moving;
    this.refresh(0.2);
  }

  public triggerAttack(): void {
    const role: HeroShot = this.weapon === 'sword' ? 'attack' : this.weapon;
    const count = this.shots.get(role)?.length ?? 0;
    if (this.dead || !count) return;
    const chained = role !== 'attack' || this.sinceAttack < COMBO_WINDOW;
    this.combo = chained ? (this.combo + 1) % count : 0;
    this.sinceAttack = 0;
    this.startShot(role, this.shots.get(role)![this.combo]);
  }

  public triggerSpecial(): void {
    // Solo la espada tiene remolino propio; arco y báculo repiten su gesto de ataque.
    if (this.weapon !== 'sword') return this.triggerAttack();
    const list = this.shots.get('special');
    if (this.dead || !list) return;
    this.startShot('special', list[this.shot === list[0] ? 1 : 0]);
  }

  public triggerHit(): void {
    // Un golpe recibido no corta el ataque ni la carrera; solo se ve quieto.
    if (this.dead || (this.oneShot && this.oneShot !== 'hit') || this.moving || !this.full.has('hit')) return;
    this.oneShot = 'hit';
    this.guardTimer = GUARD_SECONDS;
    this.refresh(0.1, true);
  }

  public playDeath(): void {
    this.dead = true;
    this.oneShot = null;
    this.refresh(0.15, true);
  }

  public reset(): void {
    this.dead = false;
    this.oneShot = null;
    this.guardTimer = 0;
    this.refresh(0);
    this.mixer.update(0);
    this.cape?.reset();
  }

  public update(dt: number, yaw = 0): void {
    this.sinceAttack += dt;
    if (this.guardTimer > 0 && !this.oneShot) {
      this.guardTimer -= dt;
      if (this.guardTimer <= 0) this.refresh(0.5);
    }
    this.mixer.update(dt);
    this.cape?.update(dt, this.moving && !this.dead ? 1 : 0, yaw);
    if (!this.gear) return;
    const swinging = this.oneShot === 'attack' || this.oneShot === 'special';
    const time = this.active.upper?.time ?? 0;
    this.gear.update({
      dt,
      swinging: swinging && !this.dead && time > 0.04 && time < (this.oneShot === 'special' ? 0.45 : 0.24),
      drawing: this.oneShot === 'bow' && (time < 0.02 || time > 0.24),
    });
  }

  private startShot(role: HeroShot, shot: Shot): void {
    this.oneShot = role;
    this.shot = shot;
    this.guardTimer = GUARD_SECONDS;
    this.refresh(0.06, true);
  }

  private finishOneShot(): void {
    this.oneShot = null;
    this.refresh(0.2);
  }

  private baseRole(): HeroAnimRole {
    if (this.moving && this.lower.has('run')) return 'run';
    const stance: HeroAnimRole = this.weapon === 'sword' ? 'guard' : `${this.weapon}_idle`;
    const alert = this.weapon !== 'sword' || this.guardTimer > 0 || this.firstPerson;
    return alert && this.lower.has(stance) ? stance : 'idle';
  }

  private refresh(fade: number, restartOneShot = false): void {
    const base = this.baseRole();
    let lower: THREE.AnimationAction | null = null;
    let upper: THREE.AnimationAction | null = null;
    let full: THREE.AnimationAction | null = null;
    if (this.dead && this.full.has('death')) full = this.full.get('death')!;
    else if (this.oneShot === 'hit') full = this.full.get('hit') ?? null;
    if (!full) {
      const shot = this.oneShot ? this.shot : null;
      lower = (!this.moving && shot?.lower) || (this.lower.get(base) ?? null);
      upper = (shot ? (this.moving ? shot.free : shot.upper) : this.upper.get(base)) ?? null;
      // Arrancar o parar a mitad del golpe lo continúa donde iba.
      const time = this.active.upper?.time ?? 0;
      const goesOn = shot !== null && !restartOneShot;
      this.setLayer('full', null, fade, false);
      this.setLayer('lower', lower, fade, restartOneShot && lower === shot?.lower, goesOn && lower === shot?.lower ? time : 0);
      this.setLayer('upper', upper, fade, restartOneShot, goesOn ? time : 0);
      return;
    }
    this.setLayer('full', full, fade, restartOneShot);
    this.setLayer('lower', null, fade, false);
    this.setLayer('upper', null, fade, false);
  }

  private setLayer(layer: Layer, action: THREE.AnimationAction | null, fade: number, restart: boolean, from = 0): void {
    const prev = this.active[layer];
    if (prev === action) {
      if (action && restart) action.reset().play();
      return;
    }
    if (action) {
      action.reset();
      action.time = from;
      action.enabled = true;
      action.setEffectiveWeight(1);
      action.play();
      if (prev && fade > 0) prev.crossFadeTo(action, fade, false);
      else if (prev) prev.stop();
      else if (fade > 0) action.fadeIn(fade);
    } else if (prev) {
      if (fade > 0) prev.fadeOut(fade);
      else prev.stop();
    }
    this.active[layer] = action;
  }

  private createGear(asset: GltfHeroAsset): Record<WeaponId, THREE.Group> | null {
    const right = this.model.getObjectByName('Agarre_D');
    const left = this.model.getObjectByName('Agarre_I');
    if (!asset.weapons || !right || !left) return null;
    this.gear = new HeroGear(this.model, asset.weapons, right, left, this.model.getObjectByName('Espalda'), asset.shield === true);
    return this.gear.slots;
  }

  // Respaldo si no cargaron las armas: espada sencilla y arco y báculo procedurales en la mano derecha.
  private createWeaponSlots(proceduralWeapons?: Partial<Record<WeaponId, THREE.Group>>): Record<WeaponId, THREE.Group> {
    const hand = findBone(this.model, 'RightHand');
    const slots = { sword: new THREE.Group(), bow: new THREE.Group(), staff: new THREE.Group() };
    if (!hand) return slots;
    this.model.updateMatrixWorld(true);
    const s = new THREE.Vector3();
    hand.getWorldScale(s);
    // La escala de la mano ya incluye la del modelo; así las armas miden lo mismo que en el mundo.
    const worldToHand = 1 / (s.x || 1);

    const sword = createProvisionalSword();
    sword.rotation.x = Math.PI / 2;
    sword.position.set(0, 0.08, 0.03);
    slots.sword.add(sword);

    for (const id of ['bow', 'staff'] as const) {
      const g = proceduralWeapons?.[id];
      if (!g) continue;
      g.position.set(0, 0, 0);
      g.rotation.set(0, 0, Math.PI);
      g.visible = true;
      g.scale.setScalar(0.75);
      slots[id].add(g);
    }
    for (const slot of Object.values(slots)) {
      slot.scale.setScalar(worldToHand);
      hand.add(slot);
    }
    return slots;
  }
}
