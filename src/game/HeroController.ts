// ============================================================================
// BASTIÓN DEL ALBA — HeroController
// Location-Aware Movement (Main Island / Cave Room / Boat Island),
// Dash + Invulnerability, Procedural Animations, 3 Weapons + Specials
// ============================================================================

import * as THREE from 'three';
import { gapToBox } from './FinalBattle';
import type { AudioManager } from './AudioManager';
import type { CombatAndFX } from './CombatAndFX';
import { CLOSE_VIEW } from './CameraRig';
import { HERO_CROWD_DAMAGE, HERO_RESPAWN, WEAPONS } from './config';
import type { ActiveEnemy, EnemyManager } from './EnemyManager';
import { getLoadedHeroModel, HeroAnimatedBody, type GltfHeroAsset } from './HeroGltfBody';
import { createHeroModel, type HeroModelRig } from './ProceduralModels';
import {
  clampPointToRange,
  computeDamageWithCrit,
  getHeroDashCooldown,
  getHeroMaxHp,
  getHeroMoveSpeed,
  getHeroRegenPerSec,
  getWeaponDamage,
  groundHeightAt,
} from './rules';
import type { BiomeId, CommanderId, ForgeState, Phase4RuntimeModifiers, Vec2, WeaponId } from './types';
import type { WorldResourceNode } from './WorldGenerator';

export interface HeroInputState {
  moveX: number;
  moveZ: number;
  dashPressed: boolean;
  attackPressed: boolean;
  attackHeld: boolean;
  autoAttack: boolean;
  specialPressed: boolean;
  cameraYaw: number;
  aimWorldPos: THREE.Vector3 | null;
  // Vista cercana: hacia dónde se mira en el suelo. Con null (vista de arriba) se ataca al enemigo más cercano.
  lookDir?: Vec2 | null;
  // Desde los ojos del héroe el cuerpo mira siempre al frente.
  firstPerson?: boolean;
}

// De cerca se ataca a lo que está en la mira, con un margen para no exigir puntería perfecta.
const AIM_SIDE_MARGIN = 1.3;
const AIM_SPREAD = 0.09;
const SWORD_ARC_COS = 0.2;

// Dónde queda la base del cuello respecto a los ojos en primera persona, con la mirada al frente.
// Cada arma se corre lo justo para que se vea sin tapar la mira.
const NECK_FROM_EYES: Record<WeaponId, THREE.Vector3> = {
  sword: new THREE.Vector3(0.2, -0.2, 0.3),
  bow: new THREE.Vector3(-0.06, -0.24, 0.08),
  staff: new THREE.Vector3(0.24, -0.2, 0.3),
};
const _neck = new THREE.Vector3();
const _eyes = new THREE.Vector3();
const _tiltAxis = new THREE.Vector3(1, 0, 0);

export interface AimCandidate {
  dx: number;
  dz: number;
  dist: number;
  radius: number;
}

// Qué tan centrado está un enemigo en la mira: 0 es justo al frente; null si queda fuera.
export function aimOffset(c: AimCandidate, look: Vec2, melee: boolean): number | null {
  const flat = Math.hypot(c.dx, c.dz);
  if (flat < 0.4) return 0;
  const ahead = c.dx * look.x + c.dz * look.z;
  if (melee) return ahead / flat >= SWORD_ARC_COS || c.dist < 1.6 ? c.dist * (1.6 - ahead / flat) : null;
  if (ahead <= 0) return null;
  const side = Math.max(0, Math.abs(c.dx * look.z - c.dz * look.x) - c.radius);
  return side <= AIM_SIDE_MARGIN + ahead * AIM_SPREAD ? side + ahead * 0.03 : null;
}

const _moveDir = new THREE.Vector3();
const _kbDir = new THREE.Vector3();

export class HeroController {
  public rig: HeroModelRig;
  public readonly commanderId: CommanderId;
  // Modelo 3D con animaciones (si el comandante tiene uno y ya cargó); si no, se usa el procedural.
  public body: HeroAnimatedBody | null = null;
  public pos = new THREE.Vector3(0, 1.6, 8.2);
  public yaw = 0;

  public hp = 160;
  public maxHp = 160;
  public respawnTimer = 0;

  public equippedWeapon: WeaponId = 'sword';
  public attackCooldown = 0;
  public specialCooldown = 0;
  public dashCooldown = 0;
  public dashActiveTimer = 0;
  public invulnTimer = 0;
  public respawnDelay = HERO_RESPAWN.exploring;
  // Después de un golpe los siguientes duelen menos, pero duelen: rodeado se pierde vida mucho más rápido.
  private staggerTimer = 0;
  public damageMultiplier = 1;
  public extraMaxHp = 0;
  public extraRegen = 0;
  public extraCritChance = 0;
  public cooldownMult = 1;
  public magicDamageMult = 1;
  public rangedDamageMult = 1;
  public splashBurnDamage = 0;

  private dashDir = new THREE.Vector3(0, 0, 1);
  private walkDistance = 0;
  private swingAnimTimer = 0;
  private spinAnimTimer = 0;
  private regenAccum = 0;
  private arrowRainZones: Array<{
    locationKey: string;
    x: number;
    y: number;
    z: number;
    remaining: number;
    tickTimer: number;
    damage: number;
  }> = [];

  private biomeId: BiomeId;
  private lookDir: Vec2 | null = null;
  private firstPerson = false;

  constructor(biomeId: BiomeId, commanderId: CommanderId, forge: ForgeState) {
    this.biomeId = biomeId;
    this.commanderId = commanderId;
    this.rig = createHeroModel(this.commanderId);
    this.maxHp = getHeroMaxHp(forge);
    this.hp = this.maxHp;

    const startY = groundHeightAt(this.pos.x, this.pos.z, biomeId);
    this.pos.y = startY;
    this.rig.root.position.copy(this.pos);
    this.equipWeapon('sword', forge);
    const asset = getLoadedHeroModel(this.commanderId);
    if (asset) this.attachGltfBody(asset);
  }

  public attachGltfBody(asset: GltfHeroAsset): void {
    if (this.body) return;
    const procedural = [...this.rig.bodyPivot.children];
    const body = new HeroAnimatedBody(asset, { bow: this.rig.weaponSlots.bow, staff: this.rig.weaponSlots.staff });
    for (const child of procedural) child.visible = false;
    this.rig.bodyPivot.add(body.model);
    this.rig.weaponSlots = body.weaponSlots;
    this.body = body;
    this.showWeapon(this.equippedWeapon);
    if (!this.isAlive()) body.playDeath();
  }

  private showWeapon(weaponId: WeaponId): void {
    this.rig.weaponSlots.sword.visible = weaponId === 'sword';
    this.rig.weaponSlots.bow.visible = weaponId === 'bow';
    this.rig.weaponSlots.staff.visible = weaponId === 'staff';
    this.body?.setWeapon(weaponId);
  }

  // Desde los ojos del héroe el cuerpo se inclina con la mirada, para que las manos y el arma queden siempre a la vista.
  public setFirstPerson(on: boolean, pitch: number): void {
    const pivot = this.rig.bodyPivot;
    if (!on && !this.firstPerson) return;
    this.firstPerson = on;
    this.body?.setFirstPerson(on);
    if (!this.body) {
      // El modelo por piezas no tiene huesos: se dejan solo los brazos con el arma.
      const { leftArm, rightArm } = this.rig;
      for (const child of pivot.children) child.visible = !on || child === leftArm || child === rightArm;
    }
    pivot.position.set(0, 0, 0);
    pivot.rotation.set(0, 0, 0);
    if (!on) return;
    // Ancla el cuello a los ojos para que, aunque el cuerpo se agache o embista, las manos sigan en su sitio en la pantalla.
    pivot.rotation.x = this.isAlive() ? pitch : 0;
    this.rig.root.updateWorldMatrix(true, false);
    pivot.updateMatrix();
    const neck = this.body?.neckIn(this.rig.root, _neck) ?? _neck.set(0, 1.62, 0).applyAxisAngle(_tiltAxis, pivot.rotation.x);
    _eyes.copy(NECK_FROM_EYES[this.equippedWeapon]).applyAxisAngle(_tiltAxis, pivot.rotation.x);
    _eyes.y += CLOSE_VIEW.eyeHeight;
    pivot.position.copy(_eyes).sub(neck);
  }

  public isAlive(): boolean {
    return this.respawnTimer <= 0 && this.hp > 0;
  }

  public teleportTo(x: number, y: number, z: number, yaw?: number): void {
    this.pos.set(x, y, z);
    if (yaw !== undefined) this.yaw = yaw;
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    this.dashActiveTimer = 0;
  }

  public equipWeapon(weaponId: WeaponId, forge: ForgeState): boolean {
    if (!forge.weaponsUnlocked[weaponId]) return false;
    this.equippedWeapon = weaponId;
    this.showWeapon(weaponId);
    return true;
  }

  /**
   * Immediately reflects Smithy purchases (Vitality, Boots, Weapons)
   * without requiring a restart or death.
   */
  public syncForge(forge: ForgeState): void {
    const nextMax = getHeroMaxHp(forge) + this.extraMaxHp;
    if (nextMax > this.maxHp) {
      this.hp += nextMax - this.maxHp;
    }
    this.maxHp = nextMax;
    this.hp = Math.min(this.maxHp, this.hp);
    if (!forge.weaponsUnlocked[this.equippedWeapon]) {
      this.equipWeapon('sword', forge);
    }
  }

  public syncPhase4(mods: Phase4RuntimeModifiers, forge: ForgeState): void {
    this.extraMaxHp = mods.heroMaxHpBonus;
    this.extraRegen = mods.heroRegenBonus;
    this.extraCritChance = mods.heroCritBonus;
    this.cooldownMult = mods.cooldownMult;
    this.magicDamageMult = mods.magicDamageMult;
    this.rangedDamageMult = mods.rangedDamageMult;
    this.splashBurnDamage = mods.splashBurnDamage;
    this.syncForge(forge);
  }

  public takeDamage(
    amount: number,
    combat: CombatAndFX,
    audio: AudioManager,
    camera: THREE.Camera,
    vw: number,
    vh: number,
    onDowned?: () => void,
  ): void {
    if (!this.isAlive() || this.invulnTimer > 0) return;
    const crowded = this.staggerTimer > 0;
    if (crowded) amount = Math.max(1, Math.round(amount * HERO_CROWD_DAMAGE));
    else this.staggerTimer = 0.25;
    this.hp = Math.max(0, this.hp - amount);
    combat.addShake(0.2);
    audio.playHitImpact(false);
    combat.emitFloatingText(
      this.pos.clone().add(new THREE.Vector3(0, 2.3, 0)),
      `-${amount}`,
      'damage',
      camera,
      vw,
      vh,
    );

    if (this.hp <= 0) {
      this.respawnTimer = this.respawnDelay;
      // Con modelo animado se ve caer; el procedural desaparece como antes.
      if (this.body) this.body.playDeath();
      else this.rig.bodyPivot.visible = false;
      combat.spawnBurst(this.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xef4444, 22, 8, 1.1, 0.65);
      onDowned?.();
    } else if (!crowded) {
      this.body?.triggerHit();
    }
  }

  public heal(
    amount: number,
    combat?: CombatAndFX,
    camera?: THREE.Camera,
    vw = 1280,
    vh = 720,
    showPopup = false,
  ): boolean {
    if (!this.isAlive() || this.hp >= this.maxHp || amount <= 0) return false;
    const prev = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const gained = Math.round(this.hp - prev);
    if (showPopup && gained >= 4 && combat && camera) {
      combat.emitFloatingText(
        this.pos.clone().add(new THREE.Vector3(0, 2.35, 0)),
        `+${gained}`,
        'heal',
        camera,
        vw,
        vh,
      );
    }
    return this.hp > prev;
  }

  public healFullAtDawn(combat: CombatAndFX, camera: THREE.Camera, vw: number, vh: number): void {
    const missing = this.maxHp - this.hp;
    this.respawnTimer = 0;
    this.rig.bodyPivot.visible = true;
    this.body?.reset();
    this.hp = this.maxHp;
    if (missing > 5) {
      combat.emitFloatingText(
        this.pos.clone().add(new THREE.Vector3(0, 2.4, 0)),
        `+${Math.round(missing)}`,
        'heal',
        camera,
        vw,
        vh,
      );
      combat.spawnBurst(this.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x4ade80, 14, 5, 0.9, 0.55, 4);
    }
  }

  public update(
    dt: number,
    elapsed: number,
    isDay: boolean,
    currentLocationKey: string,
    input: HeroInputState,
    forge: ForgeState,
    enemyManager: EnemyManager,
    resourceNodes: WorldResourceNode[],
    combat: CombatAndFX,
    audio: AudioManager,
    camera: THREE.Camera,
    vw: number,
    vh: number,
    getGroundY: (x: number, z: number) => number,
    clampPos: (x: number, z: number, pad: number) => Vec2,
    onEnemyKilled: (e: ActiveEnemy) => void,
    onGoldHarvested: (gold: number, pos: THREE.Vector3) => void,
    onRespawnAtCastle: () => void,
  ): void {
    this.lookDir = input.lookDir ?? null;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.specialCooldown = Math.max(0, this.specialCooldown - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.staggerTimer = Math.max(0, this.staggerTimer - dt);
    this.swingAnimTimer = Math.max(0, this.swingAnimTimer - dt);
    this.spinAnimTimer = Math.max(0, this.spinAnimTimer - dt);
    this.body?.update(dt, this.rig.root.rotation.y);

    this.updateArrowRain(dt, currentLocationKey, enemyManager, combat, audio, camera, vw, vh, onEnemyKilled);

    if (this.respawnTimer > 0) {
      this.respawnTimer = Math.max(0, this.respawnTimer - dt);
      if (this.respawnTimer === 0) {
        onRespawnAtCastle();
        this.pos.set(0, groundHeightAt(0, 8.2, this.biomeId), 8.2);
        this.hp = this.maxHp;
        this.invulnTimer = 1.8;
        this.rig.bodyPivot.visible = true;
        this.body?.reset();
        this.rig.root.position.copy(this.pos);
        combat.spawnBurst(this.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0x4ade80, 20, 6.5, 1.0, 0.6, 4);
      }
      return;
    }

    // Passive HP regeneration
    if (this.hp < this.maxHp) {
      const regenRate = (getHeroRegenPerSec(forge) + this.extraRegen) * (isDay ? 2.2 : 1.0);
      this.regenAccum += regenRate * dt;
      if (this.regenAccum >= 1) {
        const gain = Math.floor(this.regenAccum);
        this.regenAccum -= gain;
        this.hp = Math.min(this.maxHp, this.hp + gain);
      }
    }

    // Camera-relative movement direction
    const sinY = Math.sin(input.cameraYaw);
    const cosY = Math.cos(input.cameraYaw);
    const worldX = input.moveX * cosY + input.moveZ * sinY;
    const worldZ = -input.moveX * sinY + input.moveZ * cosY;
    _moveDir.set(worldX, 0, worldZ);
    const hasMove = _moveDir.lengthSq() > 0.001;
    if (hasMove) _moveDir.normalize();

    // Dash trigger
    if (input.dashPressed && this.dashCooldown <= 0) {
      this.dashCooldown = Math.max(0.6, getHeroDashCooldown(forge) * this.cooldownMult);
      this.dashActiveTimer = 0.22;
      this.invulnTimer = Math.max(this.invulnTimer, 0.34);
      if (hasMove) {
        this.dashDir.copy(_moveDir);
      } else if (this.lookDir) {
        this.dashDir.set(this.lookDir.x, 0, this.lookDir.z);
      } else {
        this.dashDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      }
      audio.playDash();
      combat.spawnBurst(this.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 0xfef3c7, 10, 5.5, 0.75, 0.35, 3);
    }

    const moveSpeed = getHeroMoveSpeed(forge);
    let movedDist = 0;
    if (this.dashActiveTimer > 0) {
      this.dashActiveTimer = Math.max(0, this.dashActiveTimer - dt);
      const step = moveSpeed * 2.75 * dt;
      this.pos.x += this.dashDir.x * step;
      this.pos.z += this.dashDir.z * step;
      movedDist = step;
      this.yaw = Math.atan2(this.dashDir.x, this.dashDir.z);
      combat.spawnBurst(this.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xfde68a, 2, 2.5, 0.55, 0.25, 2);
    } else if (hasMove) {
      const step = moveSpeed * dt;
      this.pos.x += _moveDir.x * step;
      this.pos.z += _moveDir.z * step;
      movedDist = step;
      const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * (1 - Math.exp(-14 * dt));
    }

    if (input.firstPerson && this.lookDir) this.yaw = Math.atan2(this.lookDir.x, this.lookDir.z);

    // Location-aware clamping & terrain elevation
    const clamped = clampPos(this.pos.x, this.pos.z, 0.75);
    this.pos.x = clamped.x;
    this.pos.z = clamped.z;
    this.pos.y = getGroundY(this.pos.x, this.pos.z);

    // Procedural walk animation
    this.walkDistance += movedDist;
    const isMoving = movedDist > 0.005;
    const stride = isMoving ? Math.sin(this.walkDistance * 2.2) : 0;
    // El modelo animado ya trae su propio rebote al correr y al respirar.
    const bob = this.body ? 0 : isMoving ? Math.abs(Math.sin(this.walkDistance * 2.2)) * 0.14 : Math.sin(elapsed * 2.6) * 0.03;
    this.body?.setMoving(isMoving);

    this.rig.root.position.set(this.pos.x, this.pos.y + bob, this.pos.z);
    if (this.spinAnimTimer > 0) {
      this.rig.root.rotation.y += dt * 24;
    } else {
      this.rig.root.rotation.y = this.yaw;
    }

    this.rig.bodyPivot.rotation.x = THREE.MathUtils.damp(
      this.rig.bodyPivot.rotation.x,
      this.dashActiveTimer > 0 ? 0.28 : isMoving && !this.body ? 0.1 : 0,
      12,
      dt,
    );
    this.rig.bodyPivot.rotation.z = isMoving && !this.body ? stride * 0.06 : 0;
    this.rig.leftLeg.rotation.x = stride * 0.55;
    this.rig.rightLeg.rotation.x = -stride * 0.55;
    this.rig.leftArm.rotation.x = -stride * 0.35;
    this.rig.cape.rotation.x = 0.16 + (isMoving ? 0.24 + Math.abs(stride) * 0.12 : Math.sin(elapsed * 2) * 0.04);

    if (this.swingAnimTimer > 0) {
      const p = 1 - this.swingAnimTimer / 0.22;
      this.rig.rightArm.rotation.x = -1.35 + Math.sin(p * Math.PI) * 1.9;
      this.rig.rightArm.rotation.y = -0.6 + p * 1.2;
    } else {
      this.rig.rightArm.rotation.x = THREE.MathUtils.damp(this.rig.rightArm.rotation.x, stride * 0.3, 14, dt);
      this.rig.rightArm.rotation.y = THREE.MathUtils.damp(this.rig.rightArm.rotation.y, 0, 14, dt);
    }

    // Filter targets strictly to current location
    // La muralla enemiga cubre a los de adentro.
    const localEnemies = enemyManager.enemies.filter(
      (e) => e.alive && e.locationKey === currentLocationKey && !enemyManager.isCovered(e, this.pos.x, this.pos.z),
    );
    const localNodes = resourceNodes.filter((n) => n.hitsLeft > 0 && n.locationKey === currentLocationKey);

    const weaponCfg = WEAPONS[this.equippedWeapon];
    const nearestEnemy = this.findNearestEnemy(localEnemies, weaponCfg.range);
    const nearestResource = this.findNearestResource(localNodes, Math.max(4.6, weaponCfg.range * 0.55));

    const wantAttack =
      input.attackPressed || input.attackHeld || (input.autoAttack && nearestEnemy !== null);

    if (wantAttack && this.attackCooldown <= 0) {
      if (nearestEnemy) {
        this.performPrimaryAttack(
          nearestEnemy,
          input.aimWorldPos,
          forge,
          enemyManager,
          localEnemies,
          localNodes,
          combat,
          audio,
          camera,
          vw,
          vh,
          onEnemyKilled,
          onGoldHarvested,
        );
      } else if ((input.attackPressed || input.attackHeld) && nearestResource) {
        this.hitResourceNode(nearestResource, combat, audio, onGoldHarvested);
        this.attackCooldown = weaponCfg.attackCooldown;
        this.swingAnimTimer = 0.22;
        this.body?.triggerAttack();
      } else if (input.attackPressed || input.attackHeld) {
        this.performPrimaryAttack(
          null,
          input.aimWorldPos,
          forge,
          enemyManager,
          localEnemies,
          localNodes,
          combat,
          audio,
          camera,
          vw,
          vh,
          onEnemyKilled,
          onGoldHarvested,
        );
      }
    }

    // Special Ability (M or Right-Click non-drag)
    if (input.specialPressed && this.specialCooldown <= 0) {
      this.performSpecialAbility(
        nearestEnemy,
        input.aimWorldPos,
        currentLocationKey,
        forge,
        enemyManager,
        localEnemies,
        combat,
        audio,
        camera,
        vw,
        vh,
        getGroundY,
        onEnemyKilled,
      );
    }
  }

  private performPrimaryAttack(
    target: ActiveEnemy | null,
    aimWorldPos: THREE.Vector3 | null,
    forge: ForgeState,
    enemyManager: EnemyManager,
    localEnemies: ActiveEnemy[],
    localNodes: WorldResourceNode[],
    combat: CombatAndFX,
    audio: AudioManager,
    camera: THREE.Camera,
    vw: number,
    vh: number,
    onEnemyKilled: (e: ActiveEnemy) => void,
    onGoldHarvested: (gold: number, pos: THREE.Vector3) => void,
  ): void {
    const cfg = WEAPONS[this.equippedWeapon];
    this.attackCooldown = cfg.attackCooldown;
    this.swingAnimTimer = 0.22;
    this.body?.triggerAttack();

    const weaponAffinityMult =
      this.equippedWeapon === 'staff'
        ? this.magicDamageMult
        : this.equippedWeapon === 'bow'
          ? this.rangedDamageMult
          : 1;
    const baseDmg = Math.round(
      getWeaponDamage(this.equippedWeapon, forge.weaponLevels[this.equippedWeapon]) *
        this.damageMultiplier *
        weaponAffinityMult,
    );
    const aimPoint = target
      ? target.pos
      : (this.lookDir && this.equippedWeapon === 'sword' ? null : aimWorldPos) || this.pointAhead(8);

    const dx = aimPoint.x - this.pos.x;
    const dz = aimPoint.z - this.pos.z;
    if (dx * dx + dz * dz > 0.01) {
      this.yaw = Math.atan2(dx, dz);
    }

    if (this.equippedWeapon === 'sword') {
      audio.playSwordSlash();
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      combat.spawnBurst(
        new THREE.Vector3(this.pos.x + fwdX * 1.9, this.pos.y + 1.2, this.pos.z + fwdZ * 1.9),
        0xfef08a,
        6,
        4.5,
        0.55,
        0.22,
        4,
      );

      for (const e of localEnemies) {
        if (!e.alive || e.structure === 'archer' || e.onBattlement) continue;
        const ex = e.pos.x - this.pos.x;
        const ez = e.pos.z - this.pos.z;
        const dist = Math.hypot(ex, ez);
        if (dist <= cfg.range + e.radius) {
          const dot = dist > 0.01 ? (ex * fwdX + ez * fwdZ) / dist : 1;
          if (dot > -0.15 || dist < 2.1) {
            const hit = computeDamageWithCrit(baseDmg, Math.min(0.75, 0.2 + this.extraCritChance), Math.random());
            _kbDir.set(ex / (dist || 1), 0, ez / (dist || 1));
            enemyManager.applyDamage(
              e,
              hit.amount,
              hit.isCrit,
              _kbDir,
              7.5,
              combat,
              audio,
              camera,
              vw,
              vh,
              onEnemyKilled,
              undefined,
              undefined,
              'melee',
            );
            if (this.splashBurnDamage > 0) {
              combat.spawnBurst(e.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xfb7185, 6, 4.5, 0.65, 0.28);
              for (const near of localEnemies) {
                if (near.alive && near.id !== e.id && Math.hypot(near.pos.x - e.pos.x, near.pos.z - e.pos.z) <= 3.2) {
                  enemyManager.applyDamage(near, this.splashBurnDamage, false, null, 0, combat, audio, camera, vw, vh, onEnemyKilled, undefined, undefined, 'magic');
                }
              }
            }
          }
        }
      }

      for (const n of localNodes) {
        if (n.hitsLeft <= 0) continue;
        if (Math.hypot(n.pos.x - this.pos.x, n.pos.z - this.pos.z) <= cfg.range + 1.2) {
          this.hitResourceNode(n, combat, audio, onGoldHarvested);
        }
      }
    } else if (this.equippedWeapon === 'bow') {
      audio.playBowShot();
      const start = this.pos.clone().add(new THREE.Vector3(0, 1.35, 0));
      const clampedAim = clampPointToRange(this.pos.x, this.pos.z, aimPoint.x, aimPoint.z, cfg.range);
      const dest = new THREE.Vector3(
        clampedAim.x,
        target ? target.pos.y + (target.isFlying ? 2.6 : 1.1) : this.freeShotHeight(aimPoint, 1.1),
        clampedAim.z,
      );

      const hit = computeDamageWithCrit(baseDmg, 0.24, Math.random());
      combat.spawnProjectile({
        kind: 'arrow',
        start,
        targetPos: dest,
        speed: 40,
        arcHeight: 0.7,
        damage: hit.amount,
        onImpact: (impactPos) => {
          combat.spawnBurst(impactPos, 0xfef08a, 5, 4, 0.5, 0.24);
          if (target && target.alive) {
            _kbDir.subVectors(target.pos, this.pos).setY(0).normalize();
            enemyManager.applyDamage(
              target,
              hit.amount,
              hit.isCrit,
              _kbDir,
              3.5,
              combat,
              audio,
              camera,
              vw,
              vh,
              onEnemyKilled,
              undefined,
              undefined,
              'ranged',
            );
          } else {
            for (const e of localEnemies) {
              if (!e.alive) continue;
              if (Math.hypot(e.pos.x - impactPos.x, e.pos.z - impactPos.z) < 2.2) {
                enemyManager.applyDamage(e, hit.amount, hit.isCrit, null, 0, combat, audio, camera, vw, vh, onEnemyKilled, undefined, undefined, 'ranged');
                break;
              }
            }
          }
        },
      });
    } else if (this.equippedWeapon === 'staff') {
      audio.playArcaneCast();
      const start = this.pos.clone().add(new THREE.Vector3(0, 1.55, 0));
      const clampedAim = clampPointToRange(this.pos.x, this.pos.z, aimPoint.x, aimPoint.z, cfg.range);
      const dest = new THREE.Vector3(
        clampedAim.x,
        target ? target.pos.y + (target.isFlying ? 2.6 : 1.1) : this.freeShotHeight(aimPoint, 1.0),
        clampedAim.z,
      );

      const hit = computeDamageWithCrit(baseDmg, 0.18, Math.random());
      combat.spawnProjectile({
        kind: 'arcaneOrb',
        start,
        targetPos: dest,
        speed: 25,
        arcHeight: 1.1,
        damage: hit.amount,
        splashRadius: 3.8,
        onImpact: (impactPos) => {
          combat.spawnBurst(impactPos, 0x38bdf8, 14, 7.2, 0.9, 0.42, 6);
          for (const e of localEnemies) {
            if (!e.alive) continue;
            const d = Math.hypot(e.pos.x - impactPos.x, e.pos.z - impactPos.z);
            if (d <= 3.8 + e.radius) {
              _kbDir.set(e.pos.x - impactPos.x, 0, e.pos.z - impactPos.z).normalize();
              enemyManager.applyDamage(
                e,
                hit.amount,
                hit.isCrit,
                _kbDir,
                5.5,
                combat,
                audio,
                camera,
                vw,
                vh,
                onEnemyKilled,
                undefined,
                undefined,
                'magic',
              );
            }
          }
        },
      });
    }
  }

  private performSpecialAbility(
    nearestEnemy: ActiveEnemy | null,
    aimWorldPos: THREE.Vector3 | null,
    currentLocationKey: string,
    forge: ForgeState,
    enemyManager: EnemyManager,
    localEnemies: ActiveEnemy[],
    combat: CombatAndFX,
    audio: AudioManager,
    camera: THREE.Camera,
    vw: number,
    vh: number,
    getGroundY: (x: number, z: number) => number,
    onEnemyKilled: (e: ActiveEnemy) => void,
  ): void {
    const cfg = WEAPONS[this.equippedWeapon];
    this.specialCooldown = Math.max(1.5, cfg.specialCooldown * this.cooldownMult);
    const weaponAffinityMult =
      this.equippedWeapon === 'staff'
        ? this.magicDamageMult
        : this.equippedWeapon === 'bow'
          ? this.rangedDamageMult
          : 1;
    const baseDmg = getWeaponDamage(this.equippedWeapon, forge.weaponLevels[this.equippedWeapon]);
    const specialDmg = Math.round(baseDmg * cfg.specialDamageMult * this.damageMultiplier * weaponAffinityMult);

    audio.playSpecialAbility();
    this.body?.triggerSpecial();
    combat.addShake(0.32);

    if (this.equippedWeapon === 'sword') {
      this.spinAnimTimer = 0.45;
      combat.spawnGroundRing(this.pos.x, this.pos.y, this.pos.z, cfg.specialRadius, 0xfbbf24, 0.42);
      combat.spawnBurst(this.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xfde047, 26, 10.5, 1.15, 0.5, 6);

      for (const e of localEnemies) {
        if (!e.alive || e.structure === 'archer' || e.onBattlement) continue;
        const dx = e.pos.x - this.pos.x;
        const dz = e.pos.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d <= cfg.specialRadius + e.radius) {
          _kbDir.set(dx / (d || 1), 0, dz / (d || 1));
          enemyManager.applyDamage(
            e,
            specialDmg,
            true,
            _kbDir,
            14.5,
            combat,
            audio,
            camera,
            vw,
            vh,
            onEnemyKilled,
            undefined,
            undefined,
            'melee',
          );
        }
      }
    } else if (this.equippedWeapon === 'bow') {
      const rawCenter = nearestEnemy
        ? nearestEnemy.pos.clone()
        : aimWorldPos
          ? aimWorldPos.clone()
          : this.pointAhead(10);
      const clampedCenter = clampPointToRange(this.pos.x, this.pos.z, rawCenter.x, rawCenter.z, cfg.range);
      const cy = getGroundY(clampedCenter.x, clampedCenter.z);
      combat.spawnGroundRing(clampedCenter.x, cy, clampedCenter.z, cfg.specialRadius, 0x38bdf8, 2.4);
      this.arrowRainZones.push({
        locationKey: currentLocationKey,
        x: clampedCenter.x,
        y: cy,
        z: clampedCenter.z,
        remaining: 2.4,
        tickTimer: 0.05,
        damage: specialDmg,
      });
    } else if (this.equippedWeapon === 'staff') {
      combat.spawnGroundRing(this.pos.x, this.pos.y, this.pos.z, cfg.specialRadius, 0x67e8f9, 0.55);
      combat.spawnBurst(this.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xff7b29, 20, 11.0, 1.25, 0.58, 5);
      combat.spawnBurst(this.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 0x67e8f9, 22, 10.0, 1.15, 0.62, 5);

      for (const e of localEnemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - this.pos.x;
        const dz = e.pos.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d <= cfg.specialRadius + e.radius) {
          _kbDir.set(dx / (d || 1), 0, dz / (d || 1));
          enemyManager.applyDamage(
            e,
            specialDmg,
            true,
            _kbDir,
            9.0,
            combat,
            audio,
            camera,
            vw,
            vh,
            onEnemyKilled,
            0.55,
            4.2,
            'magic',
          );
        }
      }
    }
  }

  private updateArrowRain(
    dt: number,
    currentLocationKey: string,
    enemyManager: EnemyManager,
    combat: CombatAndFX,
    audio: AudioManager,
    camera: THREE.Camera,
    vw: number,
    vh: number,
    onEnemyKilled: (e: ActiveEnemy) => void,
  ): void {
    for (let i = this.arrowRainZones.length - 1; i >= 0; i--) {
      const z = this.arrowRainZones[i];
      z.remaining -= dt;
      z.tickTimer -= dt;
      if (z.tickTimer <= 0 && z.locationKey === currentLocationKey) {
        z.tickTimer = 0.28;
        audio.playBowShot();
        for (let k = 0; k < 3; k++) {
          const ang = Math.random() * Math.PI * 2;
          const rad = Math.random() * 5.8;
          const tx = z.x + Math.cos(ang) * rad;
          const tz = z.z + Math.sin(ang) * rad;
          combat.spawnProjectile({
            kind: 'arrow',
            start: new THREE.Vector3(tx + 1.5, z.y + 15, tz - 1.5),
            targetPos: new THREE.Vector3(tx, z.y + 0.2, tz),
            speed: 44,
            arcHeight: 0,
            damage: z.damage,
            onImpact: (pos) => {
              combat.spawnBurst(pos, 0x93c5fd, 4, 4, 0.5, 0.24);
            },
          });
        }
        for (const e of enemyManager.enemies) {
          if (!e.alive || e.locationKey !== z.locationKey || enemyManager.isCovered(e, this.pos.x, this.pos.z)) continue;
          if (Math.hypot(e.pos.x - z.x, e.pos.z - z.z) <= 6.5 + e.radius) {
            enemyManager.applyDamage(e, z.damage, false, null, 0, combat, audio, camera, vw, vh, onEnemyKilled, undefined, undefined, 'ranged');
          }
        }
      }
      if (z.remaining <= 0) {
        this.arrowRainZones.splice(i, 1);
      }
    }
  }

  private hitResourceNode(
    node: WorldResourceNode,
    combat: CombatAndFX,
    audio: AudioManager,
    onGoldHarvested: (gold: number, pos: THREE.Vector3) => void,
  ): void {
    if (node.hitsLeft <= 0) return;
    node.hitsLeft -= 1;
    node.hitBounce = 1.0;
    const color = node.kind === 'gold' ? 0xffd24c : 0x52e5ff;
    combat.spawnBurst(node.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), color, 12, 6.2, 0.85, 0.48);
    audio.playCoinCollect();
    onGoldHarvested(node.goldPerHit, node.pos);

    if (node.hitsLeft <= 0) {
      node.group.visible = false;
      combat.spawnBurst(node.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x9ca3af, 16, 7.2, 1.0, 0.55);
    }
  }

  private findNearestEnemy(enemies: ActiveEnemy[], maxRange: number): ActiveEnemy | null {
    let best: ActiveEnemy | null = null;
    let bestDist = maxRange;
    let bestOffset = Infinity;
    for (const e of enemies) {
      if (!e.alive) continue;
      // Puertas y castillo: distancia a la pared, y solo si no hay un enemigo más a mano.
      const d = e.box
        ? gapToBox(e.box, e.pos, this.pos.x, this.pos.z).gap + 1.5
        : Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
      if (this.equippedWeapon === 'sword' && (e.structure === 'archer' || e.onBattlement)) continue;
      if (this.lookDir) {
        if (d >= maxRange) continue;
        const offset = aimOffset(
          { dx: e.pos.x - this.pos.x, dz: e.pos.z - this.pos.z, dist: d, radius: e.radius },
          this.lookDir,
          this.equippedWeapon === 'sword',
        );
        if (offset !== null && offset < bestOffset) {
          bestOffset = offset;
          best = e;
        }
      } else if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private pointAhead(dist: number): THREE.Vector3 {
    const x = this.lookDir ? this.lookDir.x : Math.sin(this.yaw);
    const z = this.lookDir ? this.lookDir.z : Math.cos(this.yaw);
    return new THREE.Vector3(this.pos.x + x * dist, this.pos.y, this.pos.z + z * dist);
  }

  // Altura a la que llega un tiro sin objetivo: de cerca, donde apunta la mira; desde arriba, a la altura del pecho.
  private freeShotHeight(aim: THREE.Vector3, chest: number): number {
    return this.lookDir ? THREE.MathUtils.clamp(aim.y, this.pos.y - 6, this.pos.y + 9) : this.pos.y + chest;
  }

  private findNearestResource(nodes: WorldResourceNode[], maxRange: number): WorldResourceNode | null {
    let best: WorldResourceNode | null = null;
    let bestDist = maxRange;
    for (const n of nodes) {
      if (n.hitsLeft <= 0) continue;
      const d = Math.hypot(n.pos.x - this.pos.x, n.pos.z - this.pos.z);
      // De cerca solo cuenta la veta que está al frente.
      if (this.lookDir && (n.pos.x - this.pos.x) * this.lookDir.x + (n.pos.z - this.pos.z) * this.lookDir.z < 0) continue;
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  }
}
