import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canCompleteMission,
  canRepeatDay,
  isAtMission,
  missionOfDay,
  missionSteps,
  missionPoint,
  pendingMission,
  sealedChestDay,
  type CampaignDay,
} from './Campaign';
import { BIOMES, DIFFICULTIES, ENEMIES, getBiomeMapLayout, getMissions } from './config';
import { EnemyManager } from './EnemyManager';
import { generateWaveDefinition, getCampaignEnemyScale, getChestCycleScaling, sanitizeSavedActiveRun } from './rules';
import { fakeAudio as audio, fakeCombat as combat, installCanvasStub } from './testing/browserStubs';
import type { BiomeId } from './types';

installCanvasStub();
const BIOMES_TO_TEST: BiomeId[] = ['emerald', 'fjord', 'crater'];

const day = (biomeId: BiomeId, night: number, completed: string[] = [], isInfinite = false): CampaignDay => ({
  biomeId,
  night,
  isInfinite,
  completed: new Set(completed),
});

test('Hay una misión por cada día hasta la víspera de la fortaleza, y su lugar se abre ese mismo día', () => {
  for (const b of BIOMES_TO_TEST) {
    const layout = getBiomeMapLayout(b);
    const missions = getMissions(b);
    assert.deepEqual(missions.map((m) => m.unlockNight), Array.from({ length: BIOMES[b].nights - 1 }, (_, i) => i + 1));
    for (const m of missions) {
      assert.equal(missionOfDay(day(b, m.unlockNight))?.id, m.id);
      if (m.targetKind === 'cave_clear') assert.equal(layout.caves.find((c) => c.id === m.targetId)?.unlockNight, m.unlockNight);
      if (m.targetKind === 'island_clear') {
        const isl = layout.boatIslands.find((i) => i.id === m.targetId);
        assert.equal(isl?.unlockNight, m.unlockNight);
        assert.ok(isl.caves.every((c) => c.unlockNight === m.unlockNight), `${isl.name}: una cueva se abre otro día`);
      }
      assert.doesNotMatch(m.description, /D[ií]a \d/, `${m.id}: el texto no debe repetir el día`);
    }
    // Una cueva que no es misión se abre en un día de campamento, para que no se junten dos lugares nuevos.
    for (const c of layout.caves.filter((c) => !missions.some((m) => m.targetId === c.id))) {
      assert.equal(missions[c.unlockNight - 1].targetKind, 'chest', `${c.name} se abre junto con otra cueva o isla`);
    }
    assert.equal(missionOfDay(day(b, BIOMES[b].nights)), null, 'el día de la fortaleza no hay misión');
    assert.match(BIOMES[b].subtitle, new RegExp(`día ${BIOMES[b].nights}$`));
  }
});

test('La batalla espera a la misión del día; en infinito y con la fortaleza abierta no', () => {
  const [first, second] = getMissions('emerald');
  assert.equal(pendingMission(day('emerald', 1))?.id, first.id);
  assert.equal(pendingMission(day('emerald', 1, [first.id])), null);
  assert.equal(pendingMission(day('emerald', 2, [first.id]))?.id, second.id);
  assert.equal(pendingMission(day('emerald', 1, [], true)), null);
  assert.equal(pendingMission(day('emerald', BIOMES.emerald.nights + 4)), null);

  assert.equal(canCompleteMission(day('emerald', 1), second), false, 'la misión de mañana no se cumple hoy');
  assert.equal(canCompleteMission(day('emerald', 1, [], true), second), true);
  assert.equal(canCompleteMission(day('emerald', 3, [second.id]), second), false, 'no se cobra dos veces');
});

test('Los pasos de la misión se marcan al llegar, vencer a los guardianes y abrir los cofres', () => {
  const fresh = { completed: false, reached: false, guardiansLeft: 3, chestsOpened: 0, chestsTotal: 1 };
  const [camp] = getMissions('emerald');
  const done = (m: typeof camp, p: Partial<typeof fresh>, glide = false) =>
    missionSteps(m, glide, { ...fresh, ...p }).map((s) => s.done);
  assert.deepEqual(done(camp, {}), [false, false, false]);
  assert.deepEqual(done(camp, { reached: true }), [true, false, false]);
  assert.deepEqual(done(camp, { reached: true, guardiansLeft: 0 }), [true, true, false]);
  // Una misión cumplida no vuelve a mostrar pasos pendientes aunque los guardianes reaparezcan.
  assert.deepEqual(done(camp, { completed: true }), [true, true, true]);
  assert.equal(missionSteps(camp, false, fresh)[1].text, 'Vence a los guardianes (quedan 3)');

  const island = getMissions('crater').find((m) => m.targetKind === 'island_clear')!;
  assert.match(missionSteps(island, true, fresh)[0].text, /^Planea hacia la Isla/);
  assert.match(missionSteps(island, false, fresh)[0].text, /^Zarpa hacia la Isla/);
  assert.equal(missionSteps(island, true, { ...fresh, chestsTotal: 5, chestsOpened: 2 })[2].text, 'Abre los cofres (2 de 5)');
  // Sin cofres cargados todavía no se da por abierto nada.
  assert.equal(missionSteps(island, true, { ...fresh, chestsTotal: 0 })[2].done, false);
});

test('El primer paso reconoce el lugar de cada misión', () => {
  for (const b of BIOMES_TO_TEST) {
    const chests = getBiomeMapLayout(b).outerZones.map((z, i) => ({ id: `chest_${i}`, pos: z.chestPos }));
    for (const m of getMissions(b)) {
      assert.equal(isAtMission(m, { kind: 'main' }, { x: 0, z: 8 }, chests), false, `${b} ${m.id}: cumplido junto al castillo`);
      if (m.targetKind === 'chest') {
        assert.ok(isAtMission(m, { kind: 'main' }, chests.find((c) => c.id === m.targetId)!.pos, chests));
      } else {
        const at = (id: string) =>
          m.targetKind === 'cave_clear' ? { kind: 'cave' as const, caveId: id } : { kind: 'island' as const, islandId: id };
        assert.equal(isAtMission(m, at(m.targetId), { x: 0, z: 0 }, chests), true);
        assert.equal(isAtMission(m, at('otra'), { x: 0, z: 0 }, chests), false);
      }
    }
  }
});

test('El cofre de una misión futura está sellado hasta su día; los demás no', () => {
  for (const b of BIOMES_TO_TEST) {
    for (const m of getMissions(b).filter((x) => x.targetKind === 'chest')) {
      if (m.unlockNight > 1) assert.equal(sealedChestDay(day(b, m.unlockNight - 1), m.targetId), m.unlockNight);
      assert.equal(sealedChestDay(day(b, m.unlockNight), m.targetId), null);
      assert.equal(sealedChestDay(day(b, 1, [], true), m.targetId), null);
    }
    assert.equal(sealedChestDay(day(b, 1), 'chest_1'), null);
  }
});

test('El minimapa sabe a dónde ir en cada misión', () => {
  for (const b of BIOMES_TO_TEST) {
    const layout = getBiomeMapLayout(b);
    const places = {
      chests: layout.outerZones.map((z, i) => ({ id: `chest_${i}`, pos: z.chestPos })),
      caves: layout.caves.map((c) => ({ layout: c, entrancePos: c.entrancePos })),
      mainDockPos: { x: 7, z: 9 },
    };
    for (const m of getMissions(b)) {
      const at = missionPoint(m, places);
      assert.ok(at, `${b} ${m.id}: sin destino`);
      if (m.targetKind === 'island_clear') assert.deepEqual(at, { x: 7, z: 9 });
    }
  }
});

test('El día se puede repetir salvo al amanecer o con el castillo enemigo caído', () => {
  assert.equal(canRepeatDay('day', true, false), true);
  assert.equal(canRepeatDay('night', true, false), true);
  assert.equal(canRepeatDay('dawn', true, false), false);
  assert.equal(canRepeatDay('night', true, true), false);
  assert.equal(canRepeatDay('day', false, false), false);
});

function strength(b: BiomeId, night: number) {
  const scale = getCampaignEnemyScale(b, night);
  const groups = generateWaveDefinition(b, night, false, 'normal').groups;
  const sum = (f: (e: (typeof ENEMIES)[keyof typeof ENEMIES]) => number) => groups.reduce((s, g) => s + g.count * f(ENEMIES[g.type]), 0);
  return {
    count: sum(() => 1),
    power: sum((e) => e.maxHp * scale) * sum((e) => (e.damage * (1 + (scale - 1) * 0.55)) / e.attackCooldown),
  };
}

test('La dificultad sube cada día y cada bioma es más duro que el anterior, sin pasar de 60 enemigos', () => {
  for (const b of BIOMES_TO_TEST) {
    for (let n = 2; n <= BIOMES[b].nights + 8; n++) {
      const now = strength(b, n);
      const before = strength(b, n - 1);
      assert.ok(now.power >= before.power && now.count >= before.count, `${b}: el día ${n} es más fácil que el ${n - 1}`);
      assert.ok(now.count <= 60, `${b}: ${now.count} enemigos el día ${n}`);
      if (n <= BIOMES[b].nights) assert.ok(now.power < before.power * 3, `${b}: el día ${n} salta demasiado`);
    }
  }
  for (let n = 1; n <= 9; n++) {
    assert.ok(strength('fjord', n).power > strength('emerald', n).power, `día ${n}: el Fiordo debe ser más duro que Esmeralda`);
    assert.ok(strength('crater', n).power > strength('fjord', n).power, `día ${n}: el Cráter debe ser el más duro`);
  }
});

test('Repetir el día devuelve a los guardianes como estaban, con la fuerza de su ciclo', () => {
  const layout = getBiomeMapLayout('emerald');
  const enemies = new EnemyManager('emerald', [], 'normal');
  enemies.respawnGuardiansForCycle(layout, 1, 'main');
  const total = enemies.enemies.length;
  assert.deepEqual(enemies.deadGuardians(), []);

  const list = () => enemies.enemies.filter((e) => e.alive).map((e) => [e.guardianIndex, e.type, e.maxHp, e.locationKey, e.homePos.x, e.homePos.z]);
  const kill = (i: number) => {
    const e = enemies.enemies.find((x) => x.guardianIndex === i)!;
    e.alive = false;
  };
  kill(0);
  kill(7);
  const morning = list();
  const dead = enemies.deadGuardians();
  assert.deepEqual(dead, [0, 7]);

  kill(3);
  kill(20);
  enemies.spawnLakeAmbush(0, 0, 0, 4, 4, 2, 1, combat, audio);
  enemies.restoreGuardians(layout, 1, dead, 'main');
  assert.deepEqual(list(), morning);
  assert.equal(enemies.enemies.length, total - 2, 'quedaron monstruos de más');
  assert.deepEqual(enemies.deadGuardians(), dead);

  const first = layout.outerZones[0].guardians[1];
  const e = enemies.enemies.find((x) => x.guardianIndex === 1)!;
  assert.equal(e.type, first.type);
  const base = ENEMIES[first.type].maxHp * first.scaleMult * DIFFICULTIES.normal.enemyHpMult;
  assert.ok(e.maxHp >= base * getChestCycleScaling(1).guardianScaleMult * 0.99, 'volvió con la fuerza del primer ciclo');
});

test('La partida guardada conserva guardianes, minas, decisión pendiente y el amanecer del mismo día', () => {
  const base = { biomeId: 'fjord', night: 4, gold: 50 };
  const run = sanitizeSavedActiveRun({
    ...base,
    deadGuardians: [3, 9],
    nodeHits: [0, 'x', 2],
    pendingDawnEventId: 'no_existe',
    seenDawnEventIds: ['a', 5],
    dawn: { ...base, gold: 300, deadGuardians: [3], dawn: { ...base } },
  })!;
  assert.deepEqual(run.deadGuardians, [3, 9]);
  assert.deepEqual(run.nodeHits, [0, 0, 2]);
  assert.equal(run.pendingDawnEventId, undefined);
  assert.deepEqual(run.seenDawnEventIds, ['a']);
  assert.equal(run.dawn?.gold, 300);
  assert.deepEqual(run.dawn?.deadGuardians, [3]);
  assert.equal(run.dawn?.dawn, undefined);
  assert.equal(sanitizeSavedActiveRun({ ...base, dawn: { ...base, night: 3 } })?.dawn, undefined, 'un amanecer de otro día no sirve');

  const old = sanitizeSavedActiveRun(base)!;
  assert.equal(old.deadGuardians, undefined);
  assert.equal(old.nodeHits, undefined);
});
