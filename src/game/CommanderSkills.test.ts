import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { castCommanderSkill, type CommanderSkillContext } from './CommanderSkills';
import type { ActiveEnemy } from './EnemyManager';
import { computePhase4Modifiers } from './rules';
import type { Phase4RuntimeModifiers } from './types';

interface Hit {
  enemy: string;
  damage: number;
  knockback: boolean;
  source: string;
}

function enemy(id: string, x: number, z: number): ActiveEnemy {
  return { id, pos: new THREE.Vector3(x, 0, z), radius: 0.8, alive: true } as unknown as ActiveEnemy;
}

function setup(enemies: ActiveEnemy[], mods: Phase4RuntimeModifiers) {
  const hits: Hit[] = [];
  const log: string[] = [];
  const impacts: Array<(p: THREE.Vector3) => void> = [];
  let currentMods = mods;
  const ctx: CommanderSkillContext = {
    heroPos: new THREE.Vector3(0, 0, 0),
    heroYaw: 0,
    heroMaxHp: 200,
    localEnemies: enemies,
    combat: {
      spawnGroundRing: () => {},
      spawnBurst: () => {},
      spawnProjectile: (opts: { onImpact: (p: THREE.Vector3) => void }) => impacts.push(opts.onImpact),
    } as unknown as CommanderSkillContext['combat'],
    getMods: () => currentMods,
    getGroundY: () => 0,
    healHero: (amount) => log.push(`heroe+${amount}`),
    healNearbySoldiers: (radius, ratio) => {
      log.push(`tropas r${radius} ${ratio}`);
      return 4;
    },
    healAllBuildings: (ratio) => {
      log.push(`edificios ${ratio}`);
      return 3;
    },
    damageEnemy: (e, damage, kb, _strength, _slow, _dur, source) =>
      hits.push({ enemy: (e as unknown as { id: string }).id, damage, knockback: kb !== null, source }),
    startBuff: (seconds) => {
      log.push(`buff ${seconds}`);
      currentMods = { ...currentMods, heroDamageMult: currentMods.heroDamageMult * 1.35 };
    },
    showBanner: (msg) => log.push(msg),
  };
  return { ctx, hits, log, impacts };
}

const baseMods = computePhase4Modifiers('aldric', [], {}, 'clear', { id: 'aldric', active: false }, {
  supplies: 0,
  heroMaxHp: 0,
  allyDamage: 0,
  allyHp: 0,
  towerDamage: 0,
});

test('Aldric cura al héroe 35% y a las tropas, y empuja y daña solo a los enemigos dentro de 10,5 m', () => {
  const { ctx, hits, log } = setup([enemy('cerca', 5, 0), enemy('lejos', 30, 0)], baseMods);
  castCommanderSkill('aldric', ctx);
  assert.deepEqual(log.slice(0, 2), ['heroe+70', 'tropas r16 0.3']);
  assert.deepEqual(hits, [{ enemy: 'cerca', damage: Math.round(48 * baseMods.heroDamageMult), knockback: true, source: 'magic' }]);
  assert.match(log.at(-1)!, /4 tropas restaurados/);
});

test('Lyra apunta al enemigo más cercano dentro de 26 m y daña la zona con daño de asedio', () => {
  const { ctx, hits } = setup([enemy('a', 20, 0), enemy('b', 12, 0), enemy('fuera', 60, 0)], baseMods);
  castCommanderSkill('lyra', ctx);
  const dmg = Math.round(78 * baseMods.heroDamageMult * baseMods.rangedDamageMult);
  assert.deepEqual(hits, [
    { enemy: 'a', damage: dmg, knockback: false, source: 'siege' },
    { enemy: 'b', damage: dmg, knockback: false, source: 'siege' },
  ]);
});

test('Torvald repara 22% los edificios y activa el buff de 12 s', () => {
  const { ctx, log, hits } = setup([enemy('a', 2, 0)], baseMods);
  castCommanderSkill('torvald', ctx);
  assert.deepEqual(log.slice(0, 2), ['edificios 0.22', 'buff 12']);
  assert.equal(hits.length, 0);
});

test('Valerius lanza 3 meteoros a los 3 enemigos más cercanos y el daño llega al impactar', () => {
  const enemies = [enemy('e1', 3, 0), enemy('e2', 40, 0), enemy('e3', 6, 0), enemy('e4', 10.5, 0)];
  const { ctx, hits, impacts } = setup(enemies, baseMods);
  castCommanderSkill('valerius', ctx);
  assert.equal(impacts.length, 3);
  assert.equal(hits.length, 0);
  impacts[0](new THREE.Vector3(3, 0, 0));
  assert.deepEqual(
    hits.map((h) => h.enemy),
    ['e1', 'e3'],
  );
  assert.ok(hits.every((h) => h.source === 'magic'));
});

test('Kaelen activa el buff antes del rugido y el daño usa los modificadores ya recalculados', () => {
  const { ctx, hits, log } = setup([enemy('a', 4, 0)], baseMods);
  castCommanderSkill('kaelen', ctx);
  assert.equal(log[0], 'buff 12');
  assert.equal(hits[0].damage, Math.round(52 * baseMods.heroDamageMult * 1.35));
  assert.equal(hits[0].source, 'melee');
});
