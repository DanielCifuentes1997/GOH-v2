import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLY_UNIT_ORDER,
  ALLY_UNITS,
  BIOMES,
  BUILDING_ORDER,
  BUILDINGS,
  DEFAULT_SAVE_DATA,
  ENEMIES,
  FACTIONS,
  MISSIONS,
  getBiomeMapLayout,
} from './config';
import {
  COMMANDER_ORDER,
  COMMANDERS,
  DAWN_EVENTS,
  LORD_UPGRADE_ORDER,
  LORD_UPGRADES,
  MAX_RELIC_SLOTS,
  RELIC_ORDER,
  RELICS,
  WEATHERS,
} from './phase4Data';
import {
  applyEnemyDamageMitigation,
  clampPointToRange,
  clampToPlayableIsland,
  computeAllyIncomingDamage,
  computeBossPhase,
  computeCrownBankingOnDawn,
  computeDamageWithCrit,
  computeDawnCrownReward,
  computeFactionAdaptation,
  computeJoystickVector,
  computePhase4Modifiers,
  computeSuppliesCapacity,
  computeSuppliesUsed,
  computeSurvivingBuildingDawnHp,
  computeTacticalDamageModifier,
  countRemainingChestGuardians,
  generateWaveDefinition,
  getAllyUnitStatsForLevel,
  getBuildingActionCost,
  getCastleUpgradeCost,
  getChestCycleScaling,
  getChestRespawnCycle,
  getControlKeyLabels,
  getDangerZoneAt,
  getDaysUntilNextChestRespawn,
  getDistanceDangerMultiplier,
  getFoundationCost,
  getGuardianPursuitRanges,
  getHeroDashCooldown,
  getHeroMaxHp,
  getHeroMoveSpeed,
  getInfiniteEnemyScale,
  getStartingGold,
  getTerrainRegionAt,
  getWeaponDamage,
  getXpRequiredForLordLevel,
  groundHeightAt,
  isBuildingUnlocked,
  isInsideSwampLakeAmbush,
  getAmbushLake,
  pickDawnEvent,
  remoteIslandGroundHeight,
  resolveObstacleCollisions,
  rollDawnWeather,
  rollLordUpgradeChoices,
  rollRelicDrop,
  sanitizeSaveData,
  sanitizeSavedActiveRun,
  shouldShowSoloDangerWarning,
  shouldShowWildBossBar,
  summarizeSavedActiveRun,
  summarizeWave,
  SWAMP_AMBUSH_LAKE,
  validateFoundationPlacement,
  roundIslandGroundHeight,
  roundIslandRegionAt,
} from './rules';
import { buildSharedIslandLayout } from './maps/sharedIslandLayout';

test('massive island terrain height keeps buildable plain flat and drops off into coast', () => {
  assert.equal(groundHeightAt(0, 0, 'emerald'), 1.6);
  assert.equal(groundHeightAt(24, 18, 'emerald'), 1.6);
  const outer = groundHeightAt(75, 0, 'emerald');
  assert.ok(outer > 0.3 && outer < 2.2, `expected outer height between 0.3 and 2.2, got ${outer}`);
  const ocean = groundHeightAt(156, 0, 'emerald');
  assert.ok(ocean < -1.0, `expected deep seabed below -1, got ${ocean}`);
});

test('clampToPlayableIsland prevents falling off massive island and clipping into castle', () => {
  const insideCastle = clampToPlayableIsland(0.5, 0.2, 'emerald', 0.7);
  assert.ok(Math.hypot(insideCastle.x, insideCastle.z) >= 5.69);

  const farOut = clampToPlayableIsland(210, 0, 'emerald', 0.7);
  assert.ok(Math.hypot(farOut.x, farOut.z) <= 134);
});

test('free foundation placement rejects castle, trees, rocks, overlap and accepts clear ground', () => {
  const existing = [{ x: 14, z: 0 }];
  const obstacles = [
    { x: -16, z: 0, radius: 1.8, kind: 'tree' as const },
    { x: 0, z: 18, radius: 1.9, kind: 'rock' as const },
  ];

  // Clear open meadow
  const ok = validateFoundationPlacement(0, -14, 'emerald', existing, obstacles);
  assert.equal(ok.valid, true);

  // Too close to Castle
  const nearCastle = validateFoundationPlacement(4, 2, 'emerald', existing, obstacles);
  assert.equal(nearCastle.valid, false);

  // Overlapping existing foundation
  const overlap = validateFoundationPlacement(16, 1, 'emerald', existing, obstacles);
  assert.equal(overlap.valid, false);

  // Blocked by a tree
  const treeBlocked = validateFoundationPlacement(-15, 0, 'emerald', existing, obstacles);
  assert.equal(treeBlocked.valid, false);
  assert.match(treeBlocked.reason || '', /árbol/i);

  // Blocked by a rock
  const rockBlocked = validateFoundationPlacement(0, 17, 'emerald', existing, obstacles);
  assert.equal(rockBlocked.valid, false);
  assert.match(rockBlocked.reason || '', /roca/i);
});

test('difficulty normal vs hard adjusts starting gold, building costs, foundation costs, and crowns', () => {
  const save = structuredClone(DEFAULT_SAVE_DATA);
  assert.ok(getStartingGold(save, 'emerald', 'hard') < getStartingGold(save, 'emerald', 'normal'));
  assert.ok(getFoundationCost('hard', 0) > getFoundationCost('normal', 0));
  assert.ok(
    (getBuildingActionCost('cannon', 0, 'hard') ?? 0) >
      (getBuildingActionCost('cannon', 0, 'normal') ?? 0),
  );
  assert.ok(
    computeDawnCrownReward(3, 'emerald', false, 'hard') >
      computeDawnCrownReward(3, 'emerald', false, 'normal'),
  );
});

test('destroyed buildings do NOT regenerate at dawn while surviving damaged buildings recover partially', () => {
  assert.equal(computeSurvivingBuildingDawnHp(0, 200, true, 'normal'), 0);
  assert.equal(computeSurvivingBuildingDawnHp(0, 200, false, 'hard'), 0);
  const partialNormal = computeSurvivingBuildingDawnHp(100, 200, false, 'normal');
  assert.ok(partialNormal > 100 && partialNormal < 200);
  const partialHard = computeSurvivingBuildingDawnHp(100, 200, false, 'hard');
  assert.ok(partialHard < partialNormal);
});

test('permanent upgrades scale hero vitality, speed, dash cooldown, and starting gold', () => {
  const save = structuredClone(DEFAULT_SAVE_DATA);
  const baseHp = getHeroMaxHp(save);
  const baseSpeed = getHeroMoveSpeed(save);
  const baseDash = getHeroDashCooldown(save);
  const baseGold = getStartingGold(save, 'emerald', 'normal');

  save.upgrades.vitality = 3;
  save.upgrades.boots = 3;
  save.upgrades.treasury = 2;

  assert.equal(getHeroMaxHp(save), baseHp + 60);
  assert.ok(getHeroMoveSpeed(save) > baseSpeed);
  assert.ok(getHeroDashCooldown(save) < baseDash);
  assert.equal(getStartingGold(save, 'emerald', 'normal'), baseGold + 12);
});

test('ice tower unlock, max building level null, weapon scaling, and wave boss rules', () => {
  const save = structuredClone(DEFAULT_SAVE_DATA);
  assert.equal(isBuildingUnlocked('archer', save), true);
  assert.equal(isBuildingUnlocked('ice', save), false);
  save.upgrades.iceTower = 1;
  assert.equal(isBuildingUnlocked('ice', save), true);

  assert.equal(getBuildingActionCost('farm', 3, 'normal'), null);
  assert.equal(getCastleUpgradeCost(3, 'normal'), null);

  assert.ok(getWeaponDamage('sword', 3) > getWeaponDamage('sword', 1));
  const critHit = computeDamageWithCrit(40, 0.25, 0.1);
  assert.equal(critHit.isCrit, true);

  const emeraldBoss = generateWaveDefinition('emerald', 5, false, 'normal');
  assert.equal(emeraldBoss.isBossNight, true);
  assert.ok(emeraldBoss.groups.some((g) => g.type === 'boss_golem'));
  assert.ok(summarizeWave(emeraldBoss).length >= 4);
  assert.ok(getInfiniteEnemyScale(10, true) > 1.5);
});

test('sanitizeSaveData safely handles corrupted payloads and preserves difficulty', () => {
  const dirty = sanitizeSaveData({
    crowns: -50,
    settings: { muted: true, autoAttack: false, difficulty: 'hard' },
  });
  assert.equal(dirty.crowns, DEFAULT_SAVE_DATA.crowns);
  assert.equal(dirty.settings.difficulty, 'hard');
  assert.equal(dirty.settings.muted, true);
});

test('every-3-days chest respawn cycle escalates rewards and guardian scaling cleanly', () => {
  assert.equal(getChestRespawnCycle(1), 0);
  assert.equal(getChestRespawnCycle(3), 0);
  assert.equal(getChestRespawnCycle(4), 1);
  assert.equal(getChestRespawnCycle(7), 2);
  assert.equal(getDaysUntilNextChestRespawn(1), 3);
  assert.equal(getDaysUntilNextChestRespawn(3), 1);
  assert.equal(getDaysUntilNextChestRespawn(4), 3);

  const c0 = getChestCycleScaling(0);
  const c2 = getChestCycleScaling(2);
  assert.equal(c0.rewardMult, 1);
  assert.ok(c2.rewardMult > 1.5);
  assert.ok(c2.guardianScaleMult > 1.5);
});

test('army kennel evolves War Dogs (Lv.1) into War Bears (Lv.2-3) and remote islands include large caves & boss chests', () => {
  assert.equal(BUILDINGS.kennel.levels[0].unitType, 'war_dog');
  assert.equal(BUILDINGS.kennel.levels[1].unitType, 'war_bear');
  assert.equal(BUILDINGS.kennel.levels[2].unitType, 'war_bear');
  assert.equal(BUILDINGS.archery_camp.levels[0].unitType, 'archer');
  assert.equal(BUILDINGS.stables.levels[0].unitType, 'scout_rider');

  // Trazado compartido: la base de la que salen los campamentos y las islas de cada mapa.
  const layout = buildSharedIslandLayout('crater');
  assert.equal(layout.outerZones.length, 7, 'massive main island should have 7 outer zones');
  assert.equal(getBiomeMapLayout('emerald').outerZones.length, 10, 'Esmeralda tiene 10 campamentos (boceto v3)');
  assert.equal(layout.caves.length, 3, 'massive main island should have 3 enterable caves');
  assert.ok(layout.outerZones.some((z) => z.chestTier === 'boss'));
  assert.equal(layout.boatIslands.length, 2);
  assert.equal(MISSIONS.length, 8, 'should expose 8 progressive missions');
  for (const isl of layout.boatIslands) {
    assert.ok(isl.radius >= 100, `remote island ${isl.id} should be massive (>= 100m radius)`);
    assert.equal(isl.caves.length, 2, `remote island ${isl.id} should have 2 large caves`);
    assert.ok(isl.chests.some((c) => c.tier === 'boss'), `remote island ${isl.id} should have a boss chest`);
  }
});

test('distance-based Danger Zones escalate risk, enemy multiplier, and solo danger warning', () => {
  // Anillos del Cráter: seguro hasta 64 m, frontera hasta 160, salvajes hasta 420.
  const safe = getDangerZoneAt(10, 10, 'main', 1, 'crater');
  const frontier = getDangerZoneAt(100, 0, 'main', 1, 'crater');
  const wilds = getDangerZoneAt(0, -250, 'main', 1, 'crater');
  const darklands = getDangerZoneAt(0, -450, 'main', 1, 'crater');

  assert.equal(safe.tier, 0);
  assert.equal(frontier.tier, 1);
  assert.equal(wilds.tier, 2);
  assert.equal(darklands.tier, 3);

  const mult = (x: number, z: number) => getDistanceDangerMultiplier(x, z, 'main', 'crater');
  assert.ok(mult(10, 10) < mult(100, 0));
  assert.ok(mult(100, 0) < mult(0, -250));
  assert.ok(mult(0, -250) < mult(0, -450));

  assert.equal(shouldShowSoloDangerWarning(0, 0), false);
  assert.equal(shouldShowSoloDangerWarning(1, 0), false);
  assert.equal(shouldShowSoloDangerWarning(2, 0), true);
  assert.equal(shouldShowSoloDangerWarning(3, 0), true);
  assert.equal(shouldShowSoloDangerWarning(3, 2), false);
});

test('Phase 2: 6 new enemy combat roles and 3 distinct biome factions are properly configured', () => {
  assert.equal(ENEMIES.skirmisher.role, 'skirmisher');
  assert.equal(ENEMIES.skirmisher.projectileKind, 'javelin');
  assert.equal(ENEMIES.crossbowman.role, 'ranged');
  assert.equal(ENEMIES.crossbowman.projectileKind, 'arrow');
  assert.equal(ENEMIES.shieldbearer.role, 'vanguard');
  assert.equal(ENEMIES.shieldbearer.rangedResistance, 0.45);
  assert.equal(ENEMIES.berserker.role, 'assassin');
  assert.ok(ENEMIES.berserker.speed >= 8.0);
  assert.equal(ENEMIES.shaman.role, 'support');
  assert.ok((ENEMIES.shaman.healAmount ?? 0) >= 20);
  assert.equal(ENEMIES.pyromancer.role, 'ranged');
  assert.equal(ENEMIES.pyromancer.projectileKind, 'fireBomb');
  assert.ok((ENEMIES.pyromancer.splashRadius ?? 0) >= 3.0);

  assert.equal(BIOMES.emerald.factionId, 'fang_clans');
  assert.equal(BIOMES.fjord.factionId, 'iron_legion');
  assert.equal(BIOMES.crater.factionId, 'ash_cult');
  assert.match(FACTIONS.fang_clans.name, /Colmillo/i);
  assert.match(FACTIONS.iron_legion.name, /Hierro/i);
  assert.match(FACTIONS.ash_cult.name, /Ceniza/i);
});

test('Phase 2: Shieldbearer mitigates 45% of ranged damage while taking full melee/siege/magic damage', () => {
  const rangedHit = applyEnemyDamageMitigation(100, 'shieldbearer', 'ranged');
  assert.equal(rangedHit.mitigated, true);
  assert.equal(rangedHit.amount, 55);

  const meleeHit = applyEnemyDamageMitigation(100, 'shieldbearer', 'melee');
  assert.equal(meleeHit.mitigated, false);
  assert.equal(meleeHit.amount, 100);

  const siegeHit = applyEnemyDamageMitigation(100, 'shieldbearer', 'siege');
  assert.equal(siegeHit.mitigated, false);
  assert.equal(siegeHit.amount, 100);

  const magicHit = applyEnemyDamageMitigation(100, 'shieldbearer', 'magic');
  assert.equal(magicHit.mitigated, false);
  assert.equal(magicHit.amount, 100);

  const goblinRanged = applyEnemyDamageMitigation(100, 'goblin', 'ranged');
  assert.equal(goblinRanged.mitigated, false);
  assert.equal(goblinRanged.amount, 100);
});

test('Phase 2: 3-Phase Boss thresholds transition cleanly at 66% and 33% HP', () => {
  assert.equal(computeBossPhase(1000, 1000), 1);
  assert.equal(computeBossPhase(670, 1000), 1);
  assert.equal(computeBossPhase(660, 1000), 2);
  assert.equal(computeBossPhase(340, 1000), 2);
  assert.equal(computeBossPhase(330, 1000), 3);
  assert.equal(computeBossPhase(1, 1000), 3);
});

test('Phase 2: faction waves are biome-distinct and adapt (~30%) to repetitive player strategies from Night 2+', () => {
  const emeraldN1 = generateWaveDefinition('emerald', 1, false, 'normal', { archer: 3 });
  assert.equal(emeraldN1.factionId, 'fang_clans');
  assert.equal(emeraldN1.adaptation, null, 'Night 1 should not trigger adaptation yet');
  assert.ok(emeraldN1.groups.some((g) => g.type === 'skirmisher'));

  const fjordN1 = generateWaveDefinition('fjord', 1, false, 'normal');
  assert.equal(fjordN1.factionId, 'iron_legion');
  assert.ok(fjordN1.groups.some((g) => g.type === 'shieldbearer'));
  assert.ok(fjordN1.groups.some((g) => g.type === 'crossbowman'));

  const craterN1 = generateWaveDefinition('crater', 1, false, 'normal');
  assert.equal(craterN1.factionId, 'ash_cult');
  assert.ok(craterN1.groups.some((g) => g.type === 'pyromancer'));

  // Archer spam on Night 2 -> anti_archer adaptation spawns Shieldbearers!
  const antiArcher = computeFactionAdaptation('emerald', { archer: 2, archery_camp: 1 }, 2);
  assert.equal(antiArcher?.id, 'anti_archer');
  assert.ok(antiArcher?.bonusUnits.includes('shieldbearer'));

  const adaptedWave = generateWaveDefinition('emerald', 2, false, 'normal', { archer: 2, archery_camp: 1 });
  assert.equal(adaptedWave.adaptation?.id, 'anti_archer');
  assert.ok(adaptedWave.groups.some((g) => g.type === 'shieldbearer'));

  // Cannon spam -> anti_cannon adaptation spawns Wraiths & Berserkers!
  const antiCannon = computeFactionAdaptation('fjord', { cannon: 2 }, 3);
  assert.equal(antiCannon?.id, 'anti_cannon');
  assert.ok(antiCannon?.bonusUnits.includes('berserker'));

  // Wall spam -> anti_wall adaptation spawns Brutes & Pyromancers!
  const antiWall = computeFactionAdaptation('crater', { wall: 3 }, 3);
  assert.equal(antiWall?.id, 'anti_wall');
  assert.ok(antiWall?.bonusUnits.includes('pyromancer'));

  // Melee army spam -> anti_army adaptation spawns Skirmishers/Crossbowmen/Shamans!
  const antiArmy = computeFactionAdaptation('emerald', { barracks: 2, stables: 1 }, 3);
  assert.equal(antiArmy?.id, 'anti_army');
  assert.ok(antiArmy?.bonusUnits.includes('shaman'));
});

test('HUD Bugfix: wild guardian boss HP bar hides once hero leaves proximity range', () => {
  assert.equal(shouldShowWildBossBar(18, false), true);
  assert.equal(shouldShowWildBossBar(22, false), true);
  assert.equal(shouldShowWildBossBar(24, false), false);
  assert.equal(shouldShowWildBossBar(26, true), true);
  assert.equal(shouldShowWildBossBar(28, true), true);
  assert.equal(shouldShowWildBossBar(30, true), false);
  assert.equal(shouldShowWildBossBar(65, true), false);
  assert.equal(shouldShowWildBossBar(-1, true), false);
});

test('Phase 3: all 12 iconic Casa Vaelor troops and all 18 buildings are configured and mapped cleanly', () => {
  assert.equal(ALLY_UNIT_ORDER.length, 12);
  assert.equal(BUILDING_ORDER.length, 18);

  const armyBuildings = ['barracks', 'archery_camp', 'stables', 'kennel', 'sanctuary', 'siege_workshop'] as const;
  const producedUnits = new Set<string>();
  for (const bId of armyBuildings) {
    for (const lv of BUILDINGS[bId].levels) {
      if (lv.unitType) producedUnits.add(lv.unitType);
      if (lv.unitRoster) {
        for (const r of lv.unitRoster) producedUnits.add(r.unitType);
      }
    }
  }
  for (const uId of ALLY_UNIT_ORDER) {
    assert.ok(ALLY_UNITS[uId], `missing config for ${uId}`);
    assert.ok(producedUnits.has(uId), `troop ${uId} must be producible by one of the 6 army buildings`);
  }
});

test('Phase 3: Supplies capacity, 1★–3★ troop scaling, and Infirmary dawn repair bonus', () => {
  assert.equal(computeSuppliesCapacity(1, []), 6);
  assert.equal(
    computeSuppliesCapacity(1, [{ buildingType: 'farm', level: 1 }]),
    10,
  );
  assert.equal(
    computeSuppliesCapacity(2, [
      { buildingType: 'farm', level: 3 },
      { buildingType: 'farm', level: 1, destroyed: true },
    ]),
    20,
  );
  assert.equal(
    computeSuppliesUsed([
      { unitType: 'shield_infantry', alive: true },
      { unitType: 'mobile_ballista', alive: true },
      { unitType: 'war_dog', alive: false },
    ]),
    ALLY_UNITS.shield_infantry.supplyCost + ALLY_UNITS.mobile_ballista.supplyCost,
  );

  const s1 = getAllyUnitStatsForLevel('heavy_knight', 1);
  const s2 = getAllyUnitStatsForLevel('heavy_knight', 2);
  const s3 = getAllyUnitStatsForLevel('heavy_knight', 3);
  assert.ok(s1.maxHp < s2.maxHp && s2.maxHp < s3.maxHp);
  assert.ok(s1.damage < s2.damage && s2.damage < s3.damage);

  const baseRepair = computeSurvivingBuildingDawnHp(100, 300, false, 'normal', 0);
  const infirmaryRepair = computeSurvivingBuildingDawnHp(100, 300, false, 'normal', 0.3);
  assert.ok(infirmaryRepair > baseRepair);
});

test('Phase 3: Tactical Triangle counters, flanking (+20%), and Shield Infantry 40% ranged block', () => {
  const pikeVsBrute = computeTacticalDamageModifier('pikeman', 'brute', false);
  assert.equal(pikeVsBrute.counterBonus, true);
  assert.equal(pikeVsBrute.multiplier, 1.35);

  const xbowVsShieldFlank = computeTacticalDamageModifier('crossbowman', 'shieldbearer', true);
  assert.equal(xbowVsShieldFlank.counterBonus, true);
  assert.equal(xbowVsShieldFlank.flankingBonus, true);
  assert.equal(xbowVsShieldFlank.multiplier, 1.56);

  const knightVsShaman = computeTacticalDamageModifier('heavy_knight', 'shaman', false);
  assert.equal(knightVsShaman.counterBonus, true);
  assert.equal(knightVsShaman.multiplier, 1.35);

  const archerVsWraith = computeTacticalDamageModifier('archer', 'wraith', false);
  assert.equal(archerVsWraith.counterBonus, true);
  assert.equal(archerVsWraith.multiplier, 1.3);

  const shieldRanged = computeAllyIncomingDamage(100, 'shield_infantry', true);
  assert.equal(shieldRanged.blocked, true);
  assert.equal(shieldRanged.amount, 60);

  const shieldMelee = computeAllyIncomingDamage(100, 'shield_infantry', false);
  assert.equal(shieldMelee.blocked, false);
  assert.equal(shieldMelee.amount, 100);
});

test('Phase 4: 5 Commanders, 12 Relics (6 slots), 12 Lord Upgrades, 5 Weathers, and 6 Dawn Events exist', () => {
  assert.equal(COMMANDER_ORDER.length, 5);
  assert.equal(RELIC_ORDER.length, 12);
  assert.equal(MAX_RELIC_SLOTS, 6);
  assert.equal(LORD_UPGRADE_ORDER.length, 12);
  assert.equal(Object.keys(WEATHERS).length, 5);
  assert.equal(DAWN_EVENTS.length, 6);

  for (const id of COMMANDER_ORDER) {
    assert.ok(COMMANDERS[id].skillCooldown >= 15);
    assert.ok(COMMANDERS[id].passiveLabel.length > 0);
  }
  for (const rId of RELIC_ORDER) {
    assert.ok(RELICS[rId].shortEffect.length > 0);
  }
  for (const uId of LORD_UPGRADE_ORDER) {
    assert.ok(LORD_UPGRADES[uId].maxStacks >= 2);
  }
});

test('Phase 4: Lord XP scaling, 1-of-3 upgrade draft, Relic 6-slot cap, Dynamic Weather & Dawn Events', () => {
  assert.ok(getXpRequiredForLordLevel(1) < getXpRequiredForLordLevel(2));
  assert.ok(getXpRequiredForLordLevel(2) < getXpRequiredForLordLevel(3));

  const draft = rollLordUpgradeChoices({}, () => 0.15);
  assert.equal(draft.length, 3);
  assert.equal(new Set(draft).size, 3);

  // Maxed-out upgrades should be excluded from future drafts
  const maxed = {
    banner_of_valor: LORD_UPGRADES.banner_of_valor.maxStacks,
    granary_charter: LORD_UPGRADES.granary_charter.maxStacks,
  };
  const draft2 = rollLordUpgradeChoices(maxed, () => 0.0);
  assert.ok(!draft2.includes('banner_of_valor'));
  assert.ok(!draft2.includes('granary_charter'));

  // Relic drops: Boss prefers rare/legendary and stops at 6 active slots
  const bossDrop = rollRelicDrop([], 'boss', () => 0.2);
  assert.ok(bossDrop !== null);
  assert.notEqual(RELICS[bossDrop!].rarity, 'common');

  const fullSlots = RELIC_ORDER.slice(0, MAX_RELIC_SLOTS);
  assert.equal(rollRelicDrop(fullSlots, 'boss', () => 0.2), null);

  // Weather & Dawn Events
  assert.equal(rollDawnWeather(1, false, 'emerald'), 'clear');
  assert.equal(rollDawnWeather(5, true, 'emerald'), 'blood_moon');
  assert.equal(pickDawnEvent(1, []), null);
  const ev2 = pickDawnEvent(2, [], () => 0.0);
  assert.ok(ev2 !== null);
  const ev3 = pickDawnEvent(3, [ev2!.id], () => 0.0);
  assert.ok(ev3 !== null && ev3!.id !== ev2!.id);
});

test('Phase 4: computePhase4Modifiers stacks Commander, Relics, Lord Upgrades, Buffs, Weather & clamps bounds', () => {
  const zeroEvents = { supplies: 0, heroMaxHp: 0, allyDamage: 0, allyHp: 0, towerDamage: 0 };

  // Torvald + Master Mason + Siege Engineers + Active Forge Buff + Rain
  const torvaldMods = computePhase4Modifiers(
    'torvald',
    ['royal_supply_ring', 'dawn_crown'],
    { master_mason: 2, siege_engineers: 1 },
    'rain',
    { id: 'torvald', active: true },
    zeroEvents,
  );
  assert.ok(torvaldMods.buildingCostMult < 0.65 && torvaldMods.buildingCostMult >= 0.55);
  assert.ok(torvaldMods.towerDamageMult >= 2.0, `expected >= 2.0 towerDamageMult, got ${torvaldMods.towerDamageMult}`);
  assert.equal(torvaldMods.extraSupplies, 5); // 3 + 2
  assert.equal(torvaldMods.enemySpeedMult, 0.9); // Rain -10%

  // Verify building cost discount flows through getBuildingActionCost
  const normalCannon = getBuildingActionCost('cannon', 0, 'normal', 1)!;
  const discountedCannon = getBuildingActionCost('cannon', 0, 'normal', torvaldMods.buildingCostMult)!;
  assert.ok(discountedCannon < normalCannon);

  // Kaelen + Blood Moon + Active Call of the Pack
  const kaelenMods = computePhase4Modifiers(
    'kaelen',
    ['beast_king_fang'],
    { arcane_reflexes: 3 },
    'blood_moon',
    { id: 'kaelen', active: true },
    zeroEvents,
  );
  assert.equal(kaelenMods.extraSupplies, 2);
  assert.equal(kaelenMods.beastCavalryDamageMult, 1.25);
  assert.equal(kaelenMods.enemyDamageMult, 1.15);
  assert.ok(kaelenMods.goldRewardMult >= 1.35);
  assert.ok(kaelenMods.cooldownMult >= 0.45 && kaelenMods.cooldownMult <= 0.5);

  // sanitizeSaveData validates commanderId cleanly
  const validSave = sanitizeSaveData({ settings: { commanderId: 'valerius' } });
  assert.equal(validSave.settings.commanderId, 'valerius');
  const invalidSave = sanitizeSaveData({ settings: { commanderId: 'unknown_hero' } });
  assert.equal(invalidSave.settings.commanderId, 'aldric');
});

test('Phase 5 (trazado redondo del Cráter): sculpted 3D terrain regions distinguish village, mountains, sunken swamp, forest, and remote islands', () => {
  // Central village stays flat and clear for building
  assert.equal(getTerrainRegionAt(0, 0, 'main', 'crater').id, 'village');
  assert.equal(roundIslandGroundHeight(0, 0, 'crater'), 1.6);
  assert.equal(roundIslandGroundHeight(20, -20, 'crater'), 1.6);

  // North / NW Highland Mountain Ridges rise significantly above the 1.6m village plain
  const northRegion = roundIslandRegionAt(-25, -75, 'crater');
  assert.equal(northRegion.id, 'mountains');
  const mountainY = roundIslandGroundHeight(-25, -75, 'crater');
  assert.ok(mountainY > 2.4, `expected elevated northern mountain terrain > 2.4m, got ${mountainY}`);

  // Southwest Sunken Swamp Basin dips cleanly below the plain and applies slight wading slow
  const swampRegion = roundIslandRegionAt(-60, 60, 'crater');
  assert.equal(swampRegion.id, 'swamp');
  assert.ok(swampRegion.moveSpeedMult < 0.95);
  const swampY = roundIslandGroundHeight(-60, 60, 'crater');
  assert.ok(swampY < 1.15, `expected sunken swamp basin < 1.15m, got ${swampY}`);

  // East / SE Ancient Forest hills & Cave/Remote Island region tags
  assert.equal(roundIslandRegionAt(75, 25, 'crater').id, 'forest');
  assert.equal(getTerrainRegionAt(0, 0, 'cave', 'crater').id, 'cave');
  assert.equal(getTerrainRegionAt(0, 0, 'island', 'crater').id, 'remote_island');

  // Remote islands have northern highland ridge > southern cove elevation
  const islandNorth = remoteIslandGroundHeight(0, -55, 108);
  const islandSouth = remoteIslandGroundHeight(0, 55, 108);
  assert.ok(
    islandNorth > islandSouth + 0.8,
    `expected remote island north ridge (${islandNorth}) higher than south cove (${islandSouth})`,
  );
});

test('Anti-cheese combat: weapon range clamping, provoked guardian pursuit, and guardian-sealed chests', () => {
  // 1. Manual click 50m away with Bow (range 19.5m) clamps cleanly to 19.5m
  const clamped = clampPointToRange(0, 0, 50, 0, 19.5);
  assert.ok(Math.abs(clamped.x - 19.5) < 0.001);
  assert.equal(clamped.z, 0);
  // Target already inside range stays exact
  const inRange = clampPointToRange(10, 10, 18, 16, 19.5);
  assert.deepEqual(inRange, { x: 18, z: 16 });

  // 2. Provoked guardians expand aggro > Bow max range (19.5m) and chase further before leashing
  const calm = getGuardianPursuitRanges(21, 2.2, 'main', false);
  const provoked = getGuardianPursuitRanges(21, 2.2, 'main', true);
  assert.ok(provoked.aggroRange > 19.5, `provoked aggro (${provoked.aggroRange}) must exceed bow range 19.5m`);
  assert.ok(provoked.leashRadius > calm.leashRadius);

  // 3. Chest stays sealed while any guardian assigned to it is alive (even if lured away from chest!)
  const chestPos = { x: 88, z: 82 };
  const enemies = [
    { alive: true, isWildGuardian: true, locationKey: 'main', homePos: { x: 84, z: 79 }, pos: { x: 65, z: 70 } }, // lured away, still seals!
    { alive: true, isWildGuardian: true, locationKey: 'main', homePos: { x: 90, z: 76 }, pos: { x: 90, z: 76 } },
    { alive: false, isWildGuardian: true, locationKey: 'main', homePos: { x: 86, z: 86 }, pos: { x: 86, z: 86 } }, // dead -> doesn't count
    { alive: true, isWildGuardian: true, locationKey: 'cave_north', homePos: { x: 88, z: 82 }, pos: { x: 88, z: 82 } }, // other location
    { alive: true, isWildGuardian: true, locationKey: 'main', homePos: { x: -60, z: -28 }, pos: { x: -60, z: -28 } }, // distant camp
  ];
  assert.equal(countRemainingChestGuardians(chestPos, 'boss', 'main', enemies), 2);

  // Defeating both guardians unlocks the chest cleanly
  enemies[0].alive = false;
  enemies[1].alive = false;
  assert.equal(countRemainingChestGuardians(chestPos, 'boss', 'main', enemies), 0);
});

test('Walkable Northern Mountain Plateau (trazado redondo), solid tree/rock collisions, and Swamp Lake Ambush', () => {
  // 1. Real climbable Northern Mountain Plateau rises high (y > 5.5m) where cave, ravine & dark citadel sit
  const cavePlateauY = roundIslandGroundHeight(-46, -76, 'crater');
  const ravinePlateauY = roundIslandGroundHeight(38, -90, 'crater');
  const citadelPlateauY = roundIslandGroundHeight(-92, -84, 'crater');
  assert.ok(cavePlateauY > 5.5, `expected northern cave plateau > 5.5m, got ${cavePlateauY}`);
  assert.ok(ravinePlateauY > 5.5, `expected ravine camp plateau > 5.5m, got ${ravinePlateauY}`);
  assert.ok(citadelPlateauY > 5.5, `expected dark citadel plateau > 5.5m, got ${citadelPlateauY}`);

  // Smooth ramp connects village (1.6m) to plateau without sudden vertical jump
  const midSlopeY = roundIslandGroundHeight(-20, -45, 'crater');
  assert.ok(midSlopeY > 2.2 && midSlopeY < 6.0, `expected smooth climbable ramp at z=-45, got ${midSlopeY}`);

  // 2. Solid obstacle collisions block walking through trees, rocks & ruin pillars
  const solids = [
    { x: 40, z: 10, radius: 0.75 }, // tree trunk
    { x: 44, z: 10, radius: 1.2 },  // boulder
  ];
  const insideTree = resolveObstacleCollisions(40.2, 10.0, 0.75, solids);
  assert.ok(
    Math.hypot(insideTree.x - 40, insideTree.z - 10) >= 1.49,
    `expected hero pushed outside tree trunk + hero radius (1.5m), got dist=${Math.hypot(insideTree.x - 40, insideTree.z - 10)}`,
  );
  // Exact center overlap pushes cleanly out without NaN
  const exactCenter = resolveObstacleCollisions(44, 10, 0.75, solids);
  assert.ok(Number.isFinite(exactCenter.x) && Number.isFinite(exactCenter.z));
  assert.ok(Math.hypot(exactCenter.x - 44, exactCenter.z - 10) >= 1.94);

  // 3. Swamp Ambush Lake has sunken lakebed beneath water surface & triggers only in lake center on 'main'
  for (const biome of ['emerald', 'fjord', 'crater'] as const) {
    const lake = getAmbushLake(biome);
    const lakeBedY = groundHeightAt(lake.x, lake.z, biome);
    assert.ok(lakeBedY < lake.waterY - 0.35, `${biome}: expected sunken lakebed (${lakeBedY}) below waterY (${lake.waterY})`);
    assert.equal(isInsideSwampLakeAmbush(lake.x, lake.z, 'main', biome), true);
    assert.equal(isInsideSwampLakeAmbush(lake.x + 8, lake.z, 'main', biome), true);
    assert.equal(isInsideSwampLakeAmbush(lake.x + 15, lake.z, 'main', biome), false);
    assert.equal(isInsideSwampLakeAmbush(lake.x, lake.z, 'cave', biome), false);
    assert.equal(isInsideSwampLakeAmbush(lake.x, lake.z, 'island', biome), false);
  }
  // Los tres mapas tienen su propio lago; el de la isla redonda ya no lo usa nadie.
  for (const biome of ['emerald', 'fjord', 'crater'] as const) assert.notDeepEqual(getAmbushLake(biome), SWAMP_AMBUSH_LAKE);
});

test('Progression balance, provisional crown banking, campaign auto-save, and virtual joystick math', () => {
  // 1. Provisional crown banking on Dawn deposits pending + dawn bonus and resets pending to 0
  const banked = computeCrownBankingOnDawn(45, 25);
  assert.equal(banked.totalBanked, 70);
  assert.equal(banked.nextPending, 0);
  assert.equal(computeCrownBankingOnDawn(-10, 15).totalBanked, 15);

  // 2. Rebalanced Armory caps keep Day 1-2 engaging (variety > power creep)
  const maxedSave = structuredClone(DEFAULT_SAVE_DATA);
  maxedSave.upgrades.vitality = 5;
  maxedSave.upgrades.treasury = 5;
  assert.ok(getHeroMaxHp(maxedSave) <= 260, `max hero HP should stay <= 260, got ${getHeroMaxHp(maxedSave)}`);
  assert.ok(
    getStartingGold(maxedSave, 'emerald', 'normal') - getStartingGold(DEFAULT_SAVE_DATA, 'emerald', 'normal') <= 30,
  );
  assert.ok(getWeaponDamage('sword', 5) < 55, `max sword Lv.5 damage should stay < 55, got ${getWeaponDamage('sword', 5)}`);

  // 3. Active campaign auto-save sanitization & summary
  assert.equal(sanitizeSavedActiveRun(null), null);
  assert.equal(sanitizeSavedActiveRun({ biomeId: 'invalid_biome' }), null);
  const restored = sanitizeSavedActiveRun({
    savedAt: 1700000000000,
    biomeId: 'fjord',
    isInfinite: false,
    difficulty: 'hard',
    night: 3,
    gold: 180,
    pendingCrowns: 35,
    castleLevel: 2,
    castleHp: 620,
    foundations: [{ x: 14, z: 0, buildingType: 'archer', level: 2, hp: 180 }],
    openedChestIds: ['c1'],
    completedMissionIds: ['m1'],
    commanderId: 'torvald',
    equippedWeapon: 'bow',
    lordLevel: 2,
    lordXp: 40,
    lordUpgrades: { master_mason: 1 },
    pendingLordChoices: [],
    relics: ['dawn_crown'],
    weatherId: 'rain',
    lakeAmbushTriggeredCycle: -1,
  });
  assert.ok(restored !== null);
  assert.equal(restored!.biomeId, 'fjord');
  assert.equal(restored!.night, 3);
  assert.equal(restored!.pendingCrowns, 35);
  assert.equal(restored!.foundations.length, 1);

  const summary = summarizeSavedActiveRun(restored);
  assert.ok(summary !== null);
  assert.equal(summary!.night, 3);
  assert.equal(summary!.pendingCrowns, 35);
  assert.equal(summary!.gold, 180);

  // 4. Virtual mobile joystick deadzone & unit-circle clamping
  assert.deepEqual(computeJoystickVector(2, 2, 42), { x: 0, z: 0 });
  const diag = computeJoystickVector(100, 100, 42);
  assert.ok(Math.hypot(diag.x, diag.z) <= 1.0001 && Math.hypot(diag.x, diag.z) >= 0.99);
  const right = computeJoystickVector(42, 0, 42);
  assert.ok(right.x > 0.99 && Math.abs(right.z) < 0.001);
});

test('PC Control Profiles: WASD Modern default, Classic Arrows option, and save sanitization', () => {
  const wasd = getControlKeyLabels('wasd');
  assert.equal(wasd.dash, 'Esp');
  assert.equal(wasd.interact, 'E');
  assert.equal(wasd.special, 'Q');
  assert.equal(wasd.commander, 'R');
  assert.equal(wasd.foundation, 'B');
  assert.equal(wasd.army, 'Tab');
  assert.deepEqual(wasd.orders, { follow: 'Z', charge: 'X', hold: 'C', retreat: 'V', wall: 'U' });

  const classic = getControlKeyLabels('classic');
  assert.equal(classic.dash, 'D');
  assert.equal(classic.interact, 'C');
  assert.equal(classic.special, 'S/Esp');
  assert.equal(classic.commander, 'F');
  assert.equal(classic.foundation, 'Q');
  assert.equal(classic.army, 'Z');
  assert.deepEqual(classic.orders, { follow: 'E', charge: 'X', hold: 'H', retreat: 'J', wall: 'U' });

  // Sanitization defaults unknown/missing schemes to 'wasd' and preserves 'classic'
  assert.equal(sanitizeSaveData({}).settings.controlScheme, 'wasd');
  assert.equal(sanitizeSaveData({ settings: { controlScheme: 'classic' } }).settings.controlScheme, 'classic');
  assert.equal(sanitizeSaveData({ settings: { controlScheme: 'invalid' } }).settings.controlScheme, 'wasd');
});




