import * as THREE from 'three';
import type { CombatAndFX } from './CombatAndFX';
import type { ActiveEnemy } from './EnemyManager';
import type { CommanderId, EnemyDamageSource, Phase4RuntimeModifiers } from './types';

export interface CommanderSkillContext {
  heroPos: THREE.Vector3;
  heroYaw: number;
  heroMaxHp: number;
  localEnemies: ActiveEnemy[];
  combat: Pick<CombatAndFX, 'spawnGroundRing' | 'spawnBurst' | 'spawnProjectile'>;
  // Se lee en cada uso: algunas habilidades activan un buff que cambia los modificadores a mitad de la habilidad.
  getMods: () => Phase4RuntimeModifiers;
  getGroundY: (x: number, z: number) => number;
  healHero: (amount: number) => void;
  healNearbySoldiers: (radius: number, ratio: number) => number;
  healAllBuildings: (ratio: number) => number;
  damageEnemy: (
    enemy: ActiveEnemy,
    damage: number,
    knockbackDir: THREE.Vector3 | null,
    knockbackStrength: number,
    slowFactor: number,
    slowDuration: number,
    source: EnemyDamageSource,
  ) => void;
  startBuff: (seconds: number) => void;
  showBanner: (message: string, duration: number) => void;
}

// Égida del Alba: cura al héroe 35% y a las tropas cercanas 30%, y empuja a los enemigos alrededor.
function aegisOfDawn(ctx: CommanderSkillContext): void {
  const { heroPos, combat } = ctx;
  ctx.healHero(Math.round(ctx.heroMaxHp * 0.35));
  const healed = ctx.healNearbySoldiers(16, 0.3);
  combat.spawnGroundRing(heroPos.x, heroPos.y, heroPos.z, 10.5, 0x60a5fa, 0.65);
  combat.spawnBurst(heroPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xfacc15, 28, 9.5, 1.2, 0.6);
  for (const e of ctx.localEnemies) {
    const dx = e.pos.x - heroPos.x;
    const dz = e.pos.z - heroPos.z;
    const d = Math.hypot(dx, dz);
    if (d <= 10.5 + e.radius) {
      const kb = new THREE.Vector3(dx / (d || 1), 0, dz / (d || 1));
      ctx.damageEnemy(e, Math.round(48 * ctx.getMods().heroDamageMult), kb, 15, 0.65, 2.2, 'magic');
    }
  }
  ctx.showBanner(`¡Égida del Alba! Héroe y ${healed} tropas restaurados`, 2.6);
}

// Lluvia de Flechas: andanada perforante sobre el enemigo más cercano o, si no hay, frente al héroe.
function arrowRain(ctx: CommanderSkillContext): void {
  const { heroPos, combat } = ctx;
  let center = heroPos.clone().add(new THREE.Vector3(Math.sin(ctx.heroYaw) * 11, 0, Math.cos(ctx.heroYaw) * 11));
  let bestDist = 26;
  for (const e of ctx.localEnemies) {
    const d = Math.hypot(e.pos.x - heroPos.x, e.pos.z - heroPos.z);
    if (d < bestDist) {
      bestDist = d;
      center = e.pos.clone();
    }
  }
  const cy = ctx.getGroundY(center.x, center.z);
  combat.spawnGroundRing(center.x, cy, center.z, 8.5, 0x4ade80, 0.85);
  const mods = ctx.getMods();
  const dmg = Math.round(78 * mods.heroDamageMult * mods.rangedDamageMult);
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const rad = 1.4 + (i % 3) * 2.2;
    const tx = center.x + Math.cos(ang) * rad;
    const tz = center.z + Math.sin(ang) * rad;
    combat.spawnProjectile({
      kind: 'arrow',
      start: new THREE.Vector3(tx + 2, cy + 16, tz - 2),
      targetPos: new THREE.Vector3(tx, cy + 0.3, tz),
      speed: 48,
      arcHeight: 0,
      damage: dmg,
      onImpact: (p) => combat.spawnBurst(p, 0x86efac, 5, 4.5, 0.55, 0.28),
    });
  }
  for (const e of ctx.localEnemies) {
    if (Math.hypot(e.pos.x - center.x, e.pos.z - center.z) <= 8.8 + e.radius) {
      ctx.damageEnemy(e, dmg, null, 0, 0.55, 3.5, 'siege');
    }
  }
  ctx.showBanner('¡Lluvia de Flechas perforantes lanzada!', 2.4);
}

// Forja de Guerra: repara 22% las estructuras en pie y da +40% de daño a las torres por 12 s.
function warForge(ctx: CommanderSkillContext): void {
  const { heroPos, combat } = ctx;
  const repaired = ctx.healAllBuildings(0.22);
  ctx.startBuff(12);
  combat.spawnGroundRing(heroPos.x, heroPos.y, heroPos.z, 7.5, 0xfb923c, 0.65);
  combat.spawnBurst(heroPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfb923c, 26, 9, 1.1, 0.55);
  ctx.showBanner(`¡Forja de Guerra! +40% daño de Torres (12s) · ${repaired} estructuras reparadas`, 3.0);
}

// Tormenta Estelar: 3 meteoros arcanos sobre los enemigos más cercanos, con daño mágico y ralentización.
function starStorm(ctx: CommanderSkillContext): void {
  const { heroPos, combat } = ctx;
  const targets = [...ctx.localEnemies]
    .sort((a, b) => a.pos.distanceToSquared(heroPos) - b.pos.distanceToSquared(heroPos))
    .slice(0, 3);
  const impactPoints =
    targets.length > 0
      ? targets.map((t) => t.pos.clone())
      : [0, 1, 2].map((idx) => {
          const ang = ctx.heroYaw + (idx - 1) * 0.55;
          return heroPos.clone().add(new THREE.Vector3(Math.sin(ang) * 9, 0, Math.cos(ang) * 9));
        });
  const mods = ctx.getMods();
  const meteorDmg = Math.round(92 * mods.heroDamageMult * mods.magicDamageMult);
  for (const pt of impactPoints) {
    const py = ctx.getGroundY(pt.x, pt.z);
    combat.spawnGroundRing(pt.x, py, pt.z, 5.5, 0xc084fc, 0.7);
    combat.spawnProjectile({
      kind: 'arcaneOrb',
      start: new THREE.Vector3(pt.x - 4, py + 18, pt.z - 3),
      targetPos: new THREE.Vector3(pt.x, py + 0.5, pt.z),
      speed: 36,
      arcHeight: 0,
      damage: meteorDmg,
      onImpact: (pos) => {
        combat.spawnBurst(pos, 0xc084fc, 22, 9.5, 1.2, 0.55);
        for (const e of ctx.localEnemies) {
          if (e.alive && Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z) <= 5.8 + e.radius) {
            ctx.damageEnemy(e, meteorDmg, null, 0, 0.5, 3.5, 'magic');
          }
        }
      },
    });
  }
  ctx.showBanner('¡Tormenta Estelar invocada!', 2.4);
}

// Aullido de la Manada: 12 s de +35% de daño y +25% de velocidad, y un rugido que daña alrededor.
function packHowl(ctx: CommanderSkillContext): void {
  const { heroPos, combat } = ctx;
  ctx.startBuff(12);
  combat.spawnGroundRing(heroPos.x, heroPos.y, heroPos.z, 11, 0xf87171, 0.65);
  combat.spawnBurst(heroPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xf87171, 28, 10, 1.2, 0.55);
  for (const e of ctx.localEnemies) {
    if (Math.hypot(e.pos.x - heroPos.x, e.pos.z - heroPos.z) <= 9.5 + e.radius) {
      ctx.damageEnemy(e, Math.round(52 * ctx.getMods().heroDamageMult), null, 0, 0.7, 2.5, 'melee');
    }
  }
  ctx.showBanner('¡Aullido de la Manada! +35% Daño y +25% Velocidad (12s)', 2.8);
}

const COMMANDER_SKILLS: Record<CommanderId, (ctx: CommanderSkillContext) => void> = {
  aldric: aegisOfDawn,
  lyra: arrowRain,
  torvald: warForge,
  valerius: starStorm,
  kaelen: packHowl,
};

export function castCommanderSkill(commanderId: CommanderId, ctx: CommanderSkillContext): void {
  COMMANDER_SKILLS[commanderId]?.(ctx);
}
