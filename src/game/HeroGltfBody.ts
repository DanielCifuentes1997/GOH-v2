import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CommanderId, WeaponId } from './types';

// Comandantes que ya tienen modelo 3D propio; los demás siguen con el modelo procedural.
export const HERO_MODEL_URLS: Partial<Record<CommanderId, string>> = {
  aldric: '/models/aldric.glb',
};

// Misma altura que tenía el héroe procedural (2,27 con la cresta del casco).
export const HERO_MODEL_HEIGHT = 2.25;
// El golpe de espada se reproduce en este tiempo para encajar con el ataque del juego (0,44 s).
export const HERO_ATTACK_SECONDS = 0.45;

export interface GltfHeroAsset {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
}

export type HeroAnimRole = 'idle' | 'run' | 'attack' | 'hit' | 'death';

const ROLE_PATTERNS: Array<[HeroAnimRole, RegExp]> = [
  ['attack', /slash|attack|ataque/i],
  ['death', /defeat|death|die|derrota|caer/i],
  ['hit', /hit|impact|golpe/i],
  ['run', /^run|correr/i],
  ['idle', /idle|standing|relax|parado/i],
];

export function animRoleOf(clipName: string): HeroAnimRole | null {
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
  if (hips) {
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

const loaded = new Map<CommanderId, GltfHeroAsset>();
const pending = new Map<CommanderId, Promise<GltfHeroAsset | null>>();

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
    p = new GLTFLoader()
      .loadAsync(url)
      .then((gltf) => {
        const asset = { scene: gltf.scene, clips: gltf.animations };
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

export class HeroAnimatedBody {
  public readonly model: THREE.Object3D;
  public readonly weaponSlots: Record<WeaponId, THREE.Group>;
  private mixer: THREE.AnimationMixer;
  // Capas: piernas y torso por separado para que el golpe mueva solo el torso; el cuerpo
  // completo se usa para recibir golpe y morir.
  private lower = new Map<HeroAnimRole, THREE.AnimationAction>();
  private upper = new Map<HeroAnimRole, THREE.AnimationAction>();
  private full = new Map<HeroAnimRole, THREE.AnimationAction>();
  private active: Record<'lower' | 'upper' | 'full', THREE.AnimationAction | null> = { lower: null, upper: null, full: null };
  private moving = false;
  private oneShot: 'attack' | 'hit' | null = null;
  private dead = false;

  constructor(asset: GltfHeroAsset, proceduralWeapons?: Partial<Record<WeaponId, THREE.Group>>) {
    this.model = SkeletonUtils.clone(asset.scene);
    const box = new THREE.Box3().setFromObject(this.model);
    const height = Math.max(0.01, box.max.y - box.min.y);
    this.model.scale.setScalar(HERO_MODEL_HEIGHT / height);
    this.model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
      }
    });

    const hips = findBone(this.model, 'Hips');
    const hipsRest = hips ? hips.position.clone() : new THREE.Vector3();
    this.mixer = new THREE.AnimationMixer(this.model);
    const seen = new Set<HeroAnimRole>();
    for (const clip of asset.clips) {
      const role = animRoleOf(clip.name);
      if (!role || seen.has(role)) continue;
      seen.add(role);
      const prepared = prepareHeroClip(clip, hipsRest);
      if (role === 'idle' || role === 'run') {
        this.lower.set(role, this.mixer.clipAction(splitClip(prepared, 'lower')));
        this.upper.set(role, this.mixer.clipAction(splitClip(prepared, 'upper')));
      } else if (role === 'attack') {
        const action = this.mixer.clipAction(splitClip(prepared, 'upper'));
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.timeScale = clip.duration / HERO_ATTACK_SECONDS;
        this.upper.set(role, action);
      } else {
        const action = this.mixer.clipAction(prepared);
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        if (role === 'hit') action.timeScale = 2;
        this.full.set(role, action);
      }
    }
    this.mixer.addEventListener('finished', (ev) => {
      if (this.oneShot === 'attack' && ev.action === this.upper.get('attack')) this.finishOneShot();
      if (this.oneShot === 'hit' && ev.action === this.full.get('hit')) this.finishOneShot();
    });

    this.weaponSlots = this.createWeaponSlots(proceduralWeapons);
    this.refresh(0);
  }

  public hasRole(role: HeroAnimRole): boolean {
    return this.lower.has(role) || this.upper.has(role) || this.full.has(role);
  }

  // Lo que se ve: muerte o golpe recibido (cuerpo completo), ataque (torso) o la base.
  public get currentRole(): HeroAnimRole | null {
    for (const [role, a] of this.full) if (a === this.active.full) return role;
    for (const [role, a] of this.upper) if (a === this.active.upper) return role;
    return null;
  }

  public get legsRole(): HeroAnimRole | null {
    for (const [role, a] of this.lower) if (a === this.active.lower) return role;
    return null;
  }

  public setMoving(moving: boolean): void {
    if (this.moving === moving) return;
    this.moving = moving;
    this.refresh(0.2);
  }

  public triggerAttack(): void {
    if (this.dead || !this.upper.has('attack')) return;
    if (this.oneShot === 'hit') this.oneShot = null;
    this.oneShot = 'attack';
    this.refresh(0.06, true);
  }

  public triggerHit(): void {
    // Un golpe recibido no corta el ataque ni la carrera; solo se ve quieto.
    if (this.dead || this.oneShot === 'attack' || this.moving || !this.full.has('hit')) return;
    this.oneShot = 'hit';
    this.refresh(0.12, true);
  }

  public playDeath(): void {
    this.dead = true;
    this.oneShot = null;
    this.refresh(0.15, true);
  }

  public reset(): void {
    this.dead = false;
    this.oneShot = null;
    this.refresh(0);
  }

  public update(dt: number): void {
    this.mixer.update(dt);
  }

  private finishOneShot(): void {
    this.oneShot = null;
    this.refresh(0.15);
  }

  private refresh(fade: number, restartOneShot = false): void {
    const base = this.moving && this.lower.has('run') ? 'run' : 'idle';
    let lower: THREE.AnimationAction | null = null;
    let upper: THREE.AnimationAction | null = null;
    let full: THREE.AnimationAction | null = null;
    if (this.dead && this.full.has('death')) full = this.full.get('death')!;
    else if (this.oneShot === 'hit') full = this.full.get('hit') ?? null;
    if (!full) {
      lower = this.lower.get(base) ?? null;
      upper = (this.oneShot === 'attack' ? this.upper.get('attack') : this.upper.get(base)) ?? null;
    }
    this.setLayer('full', full, fade, restartOneShot);
    this.setLayer('lower', lower, fade, false);
    this.setLayer('upper', upper, fade, restartOneShot && this.oneShot === 'attack');
  }

  private setLayer(layer: 'lower' | 'upper' | 'full', action: THREE.AnimationAction | null, fade: number, restart: boolean): void {
    const prev = this.active[layer];
    if (prev === action) {
      if (action && restart) action.reset().play();
      return;
    }
    if (action) {
      action.reset();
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

  // Las armas cuelgan del hueso de la mano derecha; el arco y el báculo son los procedurales mientras no haya modelo.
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
