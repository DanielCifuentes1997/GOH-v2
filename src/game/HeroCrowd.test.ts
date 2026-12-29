import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SAVE_DATA, HERO_CROWD_DAMAGE, HERO_RESPAWN } from './config';
import { createForge } from './Forge';
import { HeroController } from './HeroController';
import { fakeAudio as audio, fakeCombat as combat, installCanvasStub, noop } from './testing/browserStubs';

installCanvasStub();

function hero(): HeroController {
  return new HeroController('emerald', 'aldric', createForge(DEFAULT_SAVE_DATA.weaponsUnlocked));
}
const hit = (h: HeroController, damage: number) => h.takeDamage(damage, combat, audio, noop, 100, 100);

test('rodeado, el héroe recibe todos los golpes: el primero completo y los demás reducidos', () => {
  const h = hero();
  const full = h.hp;
  hit(h, 20);
  const first = full - h.hp;
  assert.equal(first, 20);
  for (let i = 0; i < 3; i++) hit(h, 20);
  assert.equal(full - h.hp, 20 + 3 * Math.round(20 * HERO_CROWD_DAMAGE));
});

test('al esquivar o al reaparecer no recibe daño', () => {
  const h = hero();
  h.invulnTimer = 0.3;
  const before = h.hp;
  hit(h, 50);
  assert.equal(h.hp, before);
});

test('caer en batalla cuesta más tiempo que caer explorando', () => {
  assert.ok(HERO_RESPAWN.battle > HERO_RESPAWN.exploring);
  const h = hero();
  h.respawnDelay = HERO_RESPAWN.battle;
  hit(h, 99999);
  assert.equal(h.isAlive(), false);
  assert.equal(h.respawnTimer, HERO_RESPAWN.battle);
});
