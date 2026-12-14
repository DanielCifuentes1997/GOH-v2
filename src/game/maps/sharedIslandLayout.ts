import type { BiomeId, BiomeMapLayout, EnemyType } from '../types';

// Trazado de la isla principal con anillos de peligro (pueblo, frontera, tierras salvajes y dominios oscuros),
// 3 cuevas grandes y 2 islas remotas. Se escala y cambia de enemigos según el bioma.
export function buildSharedIslandLayout(biomeId: BiomeId): BiomeMapLayout {
  const bScale = biomeId === 'emerald' ? 1.0 : biomeId === 'fjord' ? 1.15 : 1.3;
  const subBossA: EnemyType = biomeId === 'crater' ? 'boss_obsidian' : biomeId === 'fjord' ? 'boss_titan' : 'boss_golem';
  const subBossB: EnemyType = biomeId === 'emerald' ? 'boss_titan' : 'boss_obsidian';

  // Faction-authentic mixed-arms guardian roles per biome (mid-range, vanguard, assassin, support)
  const midRanged: EnemyType =
    biomeId === 'emerald' ? 'skirmisher' : biomeId === 'fjord' ? 'crossbowman' : 'pyromancer';
  const frontGuard: EnemyType =
    biomeId === 'fjord' ? 'shieldbearer' : biomeId === 'crater' ? 'berserker' : 'orc';
  const flanker: EnemyType =
    biomeId === 'emerald' ? 'berserker' : biomeId === 'fjord' ? 'crossbowman' : 'pyromancer';
  const healer: EnemyType = 'shaman';

  // 3 LARGE Underground Caverns on the Main Island (r = 38..46m!)
  const caves: BiomeMapLayout['caves'] = [
    {
      id: 'cave_north',
      name: 'Gran Gruta del Eco',
      parentLocation: 'main',
      unlockNight: 1,
      entrancePos: { x: -46, z: -76 }, // Ring 2: Tierras Salvajes Norte
      difficultyLabel: 'Caverna Peligrosa (Ejército 3+)',
      roomRadius: 38,
      chests: [
        { id: 'cave_north_c1', localPos: { x: -18, z: 5 }, gold: 34, crowns: 6, tier: 'hard', label: 'Cofre de la Galería Oeste' },
        { id: 'cave_north_c2', localPos: { x: 18, z: -5 }, gold: 48, crowns: 9, tier: 'epic', label: 'Cofre de Cristal' },
        { id: 'cave_north_boss', localPos: { x: 0, z: -26 }, gold: 105, crowns: 19, tier: 'boss', label: 'Cofre del Señor de la Gruta' },
      ],
      resourceNodes: [
        { localPos: { x: -22, z: 16 }, kind: 'crystal', hits: 3, goldPerHit: 5 },
        { localPos: { x: 22, z: 14 }, kind: 'gold', hits: 3, goldPerHit: 5 },
        { localPos: { x: -15, z: -16 }, kind: 'crystal', hits: 3, goldPerHit: 6 },
      ],
      monsters: [
        { type: frontGuard, localPos: { x: -15, z: 7 }, scaleMult: 1.18 * bScale, leashRadius: 16 },
        { type: midRanged, localPos: { x: -20, z: 2 }, scaleMult: 1.18 * bScale, leashRadius: 16 },
        { type: healer, localPos: { x: -13, z: 1 }, scaleMult: 1.2 * bScale, leashRadius: 16 },
        { type: 'shieldbearer', localPos: { x: 15, z: -2 }, scaleMult: 1.2 * bScale, leashRadius: 17 },
        { type: midRanged, localPos: { x: 20, z: -8 }, scaleMult: 1.22 * bScale, leashRadius: 17 },
        { type: flanker, localPos: { x: 13, z: -8 }, scaleMult: 1.22 * bScale, leashRadius: 17 },
        { type: subBossA, localPos: { x: 0, z: -22 }, scaleMult: 0.66 * bScale, leashRadius: 19, customName: 'Guardián de la Gruta' },
        { type: healer, localPos: { x: -5, z: -24 }, scaleMult: 1.25 * bScale, leashRadius: 19 },
        { type: midRanged, localPos: { x: 5, z: -24 }, scaleMult: 1.28 * bScale, leashRadius: 19 },
      ],
    },
    {
      id: 'cave_east',
      name: 'Fosa Profunda',
      parentLocation: 'main',
      unlockNight: 3,
      entrancePos: { x: 84, z: -48 }, // Ring 2-3: Tierras Salvajes Este
      difficultyLabel: 'Caverna Letal (Ejército 6+)',
      roomRadius: 42,
      chests: [
        { id: 'cave_east_c1', localPos: { x: -21, z: 3 }, gold: 56, crowns: 10, tier: 'epic', label: 'Arca de las Sombras' },
        { id: 'cave_east_c2', localPos: { x: 21, z: -4 }, gold: 68, crowns: 13, tier: 'epic', label: 'Tesoro del Abismo' },
        { id: 'cave_east_boss', localPos: { x: 0, z: -30 }, gold: 155, crowns: 28, tier: 'boss', label: 'Reliquia del Titán Subterráneo' },
      ],
      resourceNodes: [
        { localPos: { x: -24, z: 18 }, kind: 'crystal', hits: 4, goldPerHit: 6 },
        { localPos: { x: 24, z: 16 }, kind: 'gold', hits: 4, goldPerHit: 6 },
        { localPos: { x: 15, z: -19 }, kind: 'crystal', hits: 4, goldPerHit: 7 },
      ],
      monsters: [
        { type: 'shieldbearer', localPos: { x: -18, z: 5 }, scaleMult: 1.32 * bScale, leashRadius: 17 },
        { type: 'crossbowman', localPos: { x: -23, z: -1 }, scaleMult: 1.32 * bScale, leashRadius: 17 },
        { type: healer, localPos: { x: -16, z: -2 }, scaleMult: 1.28 * bScale, leashRadius: 17 },
        { type: 'brute', localPos: { x: 18, z: -2 }, scaleMult: 1.36 * bScale, leashRadius: 17 },
        { type: 'pyromancer', localPos: { x: 23, z: -8 }, scaleMult: 1.32 * bScale, leashRadius: 17 },
        { type: 'berserker', localPos: { x: 16, z: -9 }, scaleMult: 1.36 * bScale, leashRadius: 17 },
        { type: subBossB, localPos: { x: 0, z: -25 }, scaleMult: 0.82 * bScale, leashRadius: 20, customName: 'Señor de la Fosa' },
        { type: 'shieldbearer', localPos: { x: -7, z: -26 }, scaleMult: 1.34 * bScale, leashRadius: 20 },
        { type: healer, localPos: { x: 7, z: -26 }, scaleMult: 1.35 * bScale, leashRadius: 20 },
        { type: 'wraith', localPos: { x: 0, z: -20 }, scaleMult: 1.32 * bScale, leashRadius: 20 },
      ],
    },
    {
      id: 'cave_abyss',
      name: 'Cámara del Soberano Oscuro',
      parentLocation: 'main',
      unlockNight: 4,
      entrancePos: { x: -82, z: 76 }, // Ring 3: Dominios Oscuros Suroeste!
      difficultyLabel: 'Caverna Suprema (Ejército 8+)',
      roomRadius: 46,
      chests: [
        { id: 'cave_abyss_c1', localPos: { x: -24, z: 2 }, gold: 76, crowns: 14, tier: 'epic', label: 'Cofre de Guerra Antiguo' },
        { id: 'cave_abyss_c2', localPos: { x: 24, z: 2 }, gold: 76, crowns: 14, tier: 'epic', label: 'Arca del Centinela' },
        { id: 'cave_abyss_boss', localPos: { x: 0, z: -33 }, gold: 215, crowns: 40, tier: 'boss', label: 'Corona del Soberano Oscuro' },
      ],
      resourceNodes: [
        { localPos: { x: -24, z: 20 }, kind: 'crystal', hits: 5, goldPerHit: 8 },
        { localPos: { x: 24, z: 20 }, kind: 'gold', hits: 5, goldPerHit: 8 },
        { localPos: { x: -16, z: -22 }, kind: 'crystal', hits: 5, goldPerHit: 8 },
        { localPos: { x: 16, z: -22 }, kind: 'crystal', hits: 5, goldPerHit: 8 },
      ],
      monsters: [
        { type: 'shieldbearer', localPos: { x: -21, z: 5 }, scaleMult: 1.48 * bScale, leashRadius: 18 },
        { type: 'pyromancer', localPos: { x: -26, z: -2 }, scaleMult: 1.5 * bScale, leashRadius: 18 },
        { type: healer, localPos: { x: -19, z: -3 }, scaleMult: 1.45 * bScale, leashRadius: 18 },
        { type: 'brute', localPos: { x: 21, z: 5 }, scaleMult: 1.48 * bScale, leashRadius: 18 },
        { type: 'crossbowman', localPos: { x: 26, z: -2 }, scaleMult: 1.5 * bScale, leashRadius: 18 },
        { type: 'wraith', localPos: { x: 19, z: -3 }, scaleMult: 1.45 * bScale, leashRadius: 18 },
        { type: 'boss_obsidian', localPos: { x: 0, z: -28 }, scaleMult: 0.96 * bScale, leashRadius: 22, customName: 'Soberano Oscuro' },
        { type: 'shieldbearer', localPos: { x: -8, z: -29 }, scaleMult: 1.5 * bScale, leashRadius: 22 },
        { type: 'pyromancer', localPos: { x: 8, z: -29 }, scaleMult: 1.5 * bScale, leashRadius: 22 },
        { type: healer, localPos: { x: 0, z: -22 }, scaleMult: 1.52 * bScale, leashRadius: 22 },
      ],
    },
  ];

  // 2 MASSIVE REMOTE BOAT ISLANDS (r = 104..110m, no Castle, 5 Chests + Boss + 2 Huge Caves EACH!)
  const boatIslands: BiomeMapLayout['boatIslands'] = [
    {
      id: 'island_smuggler',
      name: 'Isla del Contrabandista',
      unlockNight: 2,
      difficultyLabel: 'Gran Isla · Riesgo Alto (Ejército 5+)',
      description: 'Inmensa isla corsaria con 5 campamentos de botín, Jefe Coloso y 2 cavernas subterráneas.',
      center: { x: 320, z: 210 },
      radius: 104,
      dockPos: { x: -82, z: -24 },
      chests: [
        { id: 'isl_smug_c1', localPos: { x: -42, z: 24 }, gold: 38, crowns: 7, tier: 'hard', label: 'Botín de la Cala' },
        { id: 'isl_smug_c2', localPos: { x: -10, z: -46 }, gold: 56, crowns: 10, tier: 'epic', label: 'Cofre del Vigía' },
        { id: 'isl_smug_c3', localPos: { x: 24, z: 42 }, gold: 72, crowns: 14, tier: 'epic', label: 'Arca del Polvorín' },
        { id: 'isl_smug_c4', localPos: { x: 54, z: 10 }, gold: 84, crowns: 16, tier: 'epic', label: 'Fortín de los Bucaneros' },
        { id: 'isl_smug_boss', localPos: { x: 60, z: -34 }, gold: 155, crowns: 28, tier: 'boss', label: 'Tesoro del Capitán Coloso' },
      ],
      resourceNodes: [
        { localPos: { x: -54, z: 2 }, kind: 'gold', hits: 4, goldPerHit: 6 },
        { localPos: { x: -16, z: 36 }, kind: 'crystal', hits: 4, goldPerHit: 6 },
        { localPos: { x: 26, z: -18 }, kind: 'gold', hits: 4, goldPerHit: 7 },
        { localPos: { x: 38, z: 54 }, kind: 'crystal', hits: 4, goldPerHit: 7 },
        { localPos: { x: 64, z: -6 }, kind: 'crystal', hits: 4, goldPerHit: 7 },
      ],
      guardians: [
        { type: frontGuard, localPos: { x: -39, z: 21 }, scaleMult: 1.24 * bScale, leashRadius: 19 },
        { type: midRanged, localPos: { x: -45, z: 27 }, scaleMult: 1.24 * bScale, leashRadius: 19 },
        { type: 'skirmisher', localPos: { x: -37, z: 26 }, scaleMult: 1.26 * bScale, leashRadius: 19 },
        { type: 'shieldbearer', localPos: { x: -8, z: -42 }, scaleMult: 1.25 * bScale, leashRadius: 20 },
        { type: 'crossbowman', localPos: { x: -14, z: -48 }, scaleMult: 1.28 * bScale, leashRadius: 20 },
        { type: healer, localPos: { x: -6, z: -50 }, scaleMult: 1.28 * bScale, leashRadius: 20 },
        { type: 'brute', localPos: { x: 21, z: 39 }, scaleMult: 1.3 * bScale, leashRadius: 20 },
        { type: 'pyromancer', localPos: { x: 28, z: 45 }, scaleMult: 1.3 * bScale, leashRadius: 20 },
        { type: 'berserker', localPos: { x: 24, z: 35 }, scaleMult: 1.25 * bScale, leashRadius: 20 },
        { type: 'shieldbearer', localPos: { x: 50, z: 12 }, scaleMult: 1.35 * bScale, leashRadius: 20 },
        { type: 'crossbowman', localPos: { x: 57, z: 14 }, scaleMult: 1.35 * bScale, leashRadius: 20 },
        { type: healer, localPos: { x: 54, z: 4 }, scaleMult: 1.3 * bScale, leashRadius: 20 },
        { type: subBossA, localPos: { x: 55, z: -32 }, scaleMult: 0.78 * bScale, leashRadius: 24, customName: 'Coloso Corsario' },
        { type: 'shieldbearer', localPos: { x: 63, z: -28 }, scaleMult: 1.32 * bScale, leashRadius: 24 },
        { type: 'pyromancer', localPos: { x: 64, z: -38 }, scaleMult: 1.36 * bScale, leashRadius: 24 },
      ],
      caves: [
        {
          id: 'cave_smug_1',
          name: 'Cueva del Naufragio',
          parentLocation: 'island_smuggler',
          unlockNight: 2,
          entrancePos: { x: -24, z: -64 },
          difficultyLabel: 'Caverna Insular · Alta',
          roomRadius: 40,
          chests: [
            { id: 'cave_smug1_c1', localPos: { x: -16, z: -6 }, gold: 52, crowns: 10, tier: 'epic', label: 'Cofre del Galeón' },
            { id: 'cave_smug1_boss', localPos: { x: 6, z: -26 }, gold: 135, crowns: 24, tier: 'boss', label: 'Cofre del Kráken de Piedra' },
          ],
          resourceNodes: [
            { localPos: { x: -20, z: 14 }, kind: 'gold', hits: 4, goldPerHit: 6 },
            { localPos: { x: 20, z: 12 }, kind: 'crystal', hits: 4, goldPerHit: 6 },
          ],
          monsters: [
            { type: 'shieldbearer', localPos: { x: -14, z: -3 }, scaleMult: 1.32 * bScale, leashRadius: 17 },
            { type: 'crossbowman', localPos: { x: -18, z: -9 }, scaleMult: 1.32 * bScale, leashRadius: 17 },
            { type: subBossA, localPos: { x: 4, z: -21 }, scaleMult: 0.78 * bScale, leashRadius: 20, customName: 'Guardián del Naufragio' },
            { type: healer, localPos: { x: 11, z: -23 }, scaleMult: 1.32 * bScale, leashRadius: 20 },
            { type: 'wraith', localPos: { x: 0, z: -24 }, scaleMult: 1.3 * bScale, leashRadius: 20 },
          ],
        },
        {
          id: 'cave_smug_2',
          name: 'Gruta de los Corsarios',
          parentLocation: 'island_smuggler',
          unlockNight: 3,
          entrancePos: { x: 38, z: 68 },
          difficultyLabel: 'Caverna Insular · Letal',
          roomRadius: 42,
          chests: [
            { id: 'cave_smug2_c1', localPos: { x: -18, z: -4 }, gold: 64, crowns: 12, tier: 'epic', label: 'Bóveda de Plata' },
            { id: 'cave_smug2_boss', localPos: { x: 0, z: -29 }, gold: 168, crowns: 30, tier: 'boss', label: 'Tesoro Perdido del Almirante' },
          ],
          resourceNodes: [
            { localPos: { x: -22, z: 14 }, kind: 'crystal', hits: 4, goldPerHit: 7 },
            { localPos: { x: 22, z: 10 }, kind: 'crystal', hits: 4, goldPerHit: 7 },
          ],
          monsters: [
            { type: 'brute', localPos: { x: -16, z: -1 }, scaleMult: 1.38 * bScale, leashRadius: 18 },
            { type: 'pyromancer', localPos: { x: -20, z: -8 }, scaleMult: 1.38 * bScale, leashRadius: 18 },
            { type: subBossB, localPos: { x: 0, z: -24 }, scaleMult: 0.86 * bScale, leashRadius: 21, customName: 'Almirante de Hierro' },
            { type: 'shieldbearer', localPos: { x: -7, z: -26 }, scaleMult: 1.38 * bScale, leashRadius: 21 },
            { type: healer, localPos: { x: 7, z: -26 }, scaleMult: 1.4 * bScale, leashRadius: 21 },
          ],
        },
      ],
    },
    {
      id: 'island_relic',
      name: 'Isla de la Reliquia',
      unlockNight: 4,
      difficultyLabel: 'Gran Isla · Riesgo Extremo (Ejército 8+)',
      description: 'Colosal fortaleza ancestral sin castillo. Repleta de jefes guardianes, 5 cofres épicos/legendarios y 2 cavernas abisales.',
      center: { x: -325, z: 220 },
      radius: 110,
      dockPos: { x: 86, z: -24 },
      chests: [
        { id: 'isl_rel_c1', localPos: { x: 38, z: 32 }, gold: 64, crowns: 13, tier: 'epic', label: 'Relicario del Alba' },
        { id: 'isl_rel_c2', localPos: { x: -12, z: -48 }, gold: 82, crowns: 17, tier: 'epic', label: 'Cámara del Centinela' },
        { id: 'isl_rel_c3', localPos: { x: -46, z: 42 }, gold: 98, crowns: 19, tier: 'epic', label: 'Altar de Guerra' },
        { id: 'isl_rel_c4', localPos: { x: 6, z: 58 }, gold: 108, crowns: 21, tier: 'epic', label: 'Pabellón del Guardián' },
        { id: 'isl_rel_boss', localPos: { x: -66, z: -24 }, gold: 215, crowns: 40, tier: 'boss', label: 'Cofre Supremo de la Reliquia' },
      ],
      resourceNodes: [
        { localPos: { x: 52, z: 2 }, kind: 'crystal', hits: 4, goldPerHit: 7 },
        { localPos: { x: 8, z: 42 }, kind: 'gold', hits: 4, goldPerHit: 7 },
        { localPos: { x: -34, z: -10 }, kind: 'crystal', hits: 4, goldPerHit: 8 },
        { localPos: { x: -24, z: 58 }, kind: 'crystal', hits: 4, goldPerHit: 8 },
        { localPos: { x: -58, z: 12 }, kind: 'crystal', hits: 5, goldPerHit: 8 },
      ],
      guardians: [
        { type: 'shieldbearer', localPos: { x: 35, z: 28 }, scaleMult: 1.44 * bScale, leashRadius: 20 },
        { type: 'crossbowman', localPos: { x: 42, z: 35 }, scaleMult: 1.44 * bScale, leashRadius: 20 },
        { type: healer, localPos: { x: 33, z: 35 }, scaleMult: 1.42 * bScale, leashRadius: 20 },
        { type: 'brute', localPos: { x: -10, z: -44 }, scaleMult: 1.48 * bScale, leashRadius: 21 },
        { type: 'pyromancer', localPos: { x: -16, z: -51 }, scaleMult: 1.44 * bScale, leashRadius: 21 },
        { type: 'berserker', localPos: { x: -8, z: -53 }, scaleMult: 1.48 * bScale, leashRadius: 21 },
        { type: 'shieldbearer', localPos: { x: -42, z: 39 }, scaleMult: 1.54 * bScale, leashRadius: 21 },
        { type: 'brute', localPos: { x: -49, z: 46 }, scaleMult: 1.5 * bScale, leashRadius: 21 },
        { type: 'wraith', localPos: { x: -44, z: 35 }, scaleMult: 1.48 * bScale, leashRadius: 21 },
        { type: 'shieldbearer', localPos: { x: 4, z: 54 }, scaleMult: 1.52 * bScale, leashRadius: 21 },
        { type: 'pyromancer', localPos: { x: 10, z: 61 }, scaleMult: 1.52 * bScale, leashRadius: 21 },
        { type: healer, localPos: { x: 1, z: 62 }, scaleMult: 1.48 * bScale, leashRadius: 21 },
        { type: 'boss_obsidian', localPos: { x: -60, z: -22 }, scaleMult: 0.92 * bScale, leashRadius: 25, customName: 'Emperador de la Reliquia' },
        { type: 'shieldbearer', localPos: { x: -68, z: -18 }, scaleMult: 1.5 * bScale, leashRadius: 25 },
        { type: 'pyromancer', localPos: { x: -68, z: -29 }, scaleMult: 1.54 * bScale, leashRadius: 25 },
        { type: healer, localPos: { x: -61, z: -30 }, scaleMult: 1.48 * bScale, leashRadius: 25 },
      ],
      caves: [
        {
          id: 'cave_rel_1',
          name: 'Catacumbas Antiguas',
          parentLocation: 'island_relic',
          unlockNight: 4,
          entrancePos: { x: 24, z: -72 },
          difficultyLabel: 'Caverna Abisal · Extrema',
          roomRadius: 42,
          chests: [
            { id: 'cave_rel1_c1', localPos: { x: -20, z: -4 }, gold: 78, crowns: 15, tier: 'epic', label: 'Urna de los Reyes' },
            { id: 'cave_rel1_boss', localPos: { x: 0, z: -29 }, gold: 185, crowns: 34, tier: 'boss', label: 'Trono de Obsidiana' },
          ],
          resourceNodes: [
            { localPos: { x: -22, z: 16 }, kind: 'crystal', hits: 4, goldPerHit: 8 },
            { localPos: { x: 22, z: 16 }, kind: 'crystal', hits: 4, goldPerHit: 8 },
          ],
          monsters: [
            { type: 'shieldbearer', localPos: { x: -18, z: 0 }, scaleMult: 1.48 * bScale, leashRadius: 18 },
            { type: 'pyromancer', localPos: { x: -22, z: -8 }, scaleMult: 1.48 * bScale, leashRadius: 18 },
            { type: 'boss_titan', localPos: { x: 0, z: -24 }, scaleMult: 0.92 * bScale, leashRadius: 21, customName: 'Titán de las Catacumbas' },
            { type: 'crossbowman', localPos: { x: -7, z: -26 }, scaleMult: 1.48 * bScale, leashRadius: 21 },
            { type: healer, localPos: { x: 7, z: -26 }, scaleMult: 1.46 * bScale, leashRadius: 21 },
          ],
        },
        {
          id: 'cave_rel_2',
          name: 'Santuario del Abismo',
          parentLocation: 'island_relic',
          unlockNight: 5,
          entrancePos: { x: -34, z: 74 },
          difficultyLabel: 'Caverna Suprema · Ejército 10+',
          roomRadius: 46,
          chests: [
            { id: 'cave_rel2_c1', localPos: { x: -22, z: -4 }, gold: 94, crowns: 17, tier: 'epic', label: 'Cámara del Dragón' },
            { id: 'cave_rel2_c2', localPos: { x: 22, z: -4 }, gold: 94, crowns: 17, tier: 'epic', label: 'Altar de Estrellas' },
            { id: 'cave_rel2_boss', localPos: { x: 0, z: -33 }, gold: 240, crowns: 46, tier: 'boss', label: 'Tesoro Mítico del Abismo' },
          ],
          resourceNodes: [
            { localPos: { x: -24, z: 18 }, kind: 'crystal', hits: 5, goldPerHit: 8 },
            { localPos: { x: 24, z: 18 }, kind: 'crystal', hits: 5, goldPerHit: 8 },
          ],
          monsters: [
            { type: 'shieldbearer', localPos: { x: -20, z: -1 }, scaleMult: 1.58 * bScale, leashRadius: 19 },
            { type: 'pyromancer', localPos: { x: -24, z: -8 }, scaleMult: 1.58 * bScale, leashRadius: 19 },
            { type: 'brute', localPos: { x: 20, z: -1 }, scaleMult: 1.58 * bScale, leashRadius: 19 },
            { type: 'wraith', localPos: { x: 24, z: -8 }, scaleMult: 1.58 * bScale, leashRadius: 19 },
            { type: 'boss_obsidian', localPos: { x: 0, z: -28 }, scaleMult: 1.05 * bScale, leashRadius: 22, customName: 'Señor Supremo del Abismo' },
            { type: 'crossbowman', localPos: { x: -8, z: -30 }, scaleMult: 1.54 * bScale, leashRadius: 22 },
            { type: healer, localPos: { x: 8, z: -30 }, scaleMult: 1.56 * bScale, leashRadius: 22 },
          ],
        },
      ],
    },
  ];

  // 7 Progressive Outer Exploration Zones across Concentric Danger Rings!
  // Ring 1 (Frontera 42-76m): zones 0, 1
  // Ring 2 (Tierras Salvajes 76-106m): zones 2, 3, 4
  // Ring 3 (Dominios Oscuros 106m+): zones 5, 6 (Boss Bastions!)
  const outerZones: BiomeMapLayout['outerZones'] = [
    // --- RING 1: FRONTERA (r ~ 56-64m) ---
    {
      id: 'zone_forest',
      name: 'Claro de la Frontera',
      tier: 'low',
      center: { x: -54, z: -24 },
      chestPos: { x: -60, z: -28 },
      chestGold: 18,
      chestCrowns: 3,
      chestTier: 'normal',
      resourceNodes: [
        { pos: { x: -48, z: -18 }, kind: 'gold', hits: 3, goldPerHit: 3 },
        { pos: { x: -56, z: -16 }, kind: 'gold', hits: 3, goldPerHit: 3 },
      ],
      guardians: [
        { type: 'goblin', pos: { x: -56, z: -25 }, scaleMult: 1.02 * bScale },
        { type: midRanged, pos: { x: -61, z: -22 }, scaleMult: 1.02 * bScale },
        { type: frontGuard, pos: { x: -58, z: -30 }, scaleMult: 1.05 * bScale },
      ],
    },
    {
      id: 'zone_quarry',
      name: 'Cantera Fronteriza',
      tier: 'mid',
      center: { x: 58, z: -18 },
      chestPos: { x: 64, z: -22 },
      chestGold: 28,
      chestCrowns: 5,
      chestTier: 'hard',
      resourceNodes: [
        { pos: { x: 50, z: -14 }, kind: 'crystal', hits: 3, goldPerHit: 4 },
        { pos: { x: 60, z: -10 }, kind: 'gold', hits: 3, goldPerHit: 4 },
      ],
      guardians: [
        { type: frontGuard, pos: { x: 60, z: -20 }, scaleMult: 1.15 * bScale },
        { type: midRanged, pos: { x: 65, z: -17 }, scaleMult: 1.15 * bScale },
        { type: healer, pos: { x: 67, z: -24 }, scaleMult: 1.12 * bScale },
        { type: flanker, pos: { x: 59, z: -25 }, scaleMult: 1.12 * bScale },
      ],
    },

    // --- RING 2: TIERRAS SALVAJES (r ~ 84-96m — Requires Army!) ---
    {
      id: 'zone_ravine',
      name: 'Campamento del Barranco',
      tier: 'high',
      center: { x: 34, z: -84 },
      chestPos: { x: 38, z: -90 },
      chestGold: 48,
      chestCrowns: 8,
      chestTier: 'epic',
      resourceNodes: [
        { pos: { x: 28, z: -78 }, kind: 'gold', hits: 4, goldPerHit: 5 },
        { pos: { x: 44, z: -80 }, kind: 'crystal', hits: 4, goldPerHit: 5 },
      ],
      guardians: [
        { type: 'shieldbearer', pos: { x: 36, z: -86 }, scaleMult: 1.24 * bScale },
        { type: flanker, pos: { x: 42, z: -88 }, scaleMult: 1.25 * bScale },
        { type: midRanged, pos: { x: 33, z: -92 }, scaleMult: 1.25 * bScale },
        { type: healer, pos: { x: 40, z: -94 }, scaleMult: 1.25 * bScale },
      ],
    },
    {
      id: 'zone_ruins',
      name: 'Ruinas Malditas',
      tier: 'high',
      center: { x: -46, z: 76 },
      chestPos: { x: -50, z: 82 },
      chestGold: 56,
      chestCrowns: 10,
      chestTier: 'epic',
      resourceNodes: [
        { pos: { x: -38, z: 72 }, kind: 'crystal', hits: 4, goldPerHit: 5 },
        { pos: { x: -54, z: 74 }, kind: 'gold', hits: 4, goldPerHit: 5 },
      ],
      guardians: [
        { type: 'brute', pos: { x: -48, z: 78 }, scaleMult: 1.28 * bScale },
        { type: 'berserker', pos: { x: -53, z: 79 }, scaleMult: 1.3 * bScale },
        { type: 'pyromancer', pos: { x: -50, z: 86 }, scaleMult: 1.32 * bScale },
        { type: 'wraith', pos: { x: -44, z: 83 }, scaleMult: 1.26 * bScale },
        { type: healer, pos: { x: -54, z: 84 }, scaleMult: 1.25 * bScale },
      ],
    },
    {
      id: 'zone_shadow_woods',
      name: 'Bosque de Sombras',
      tier: 'high',
      center: { x: -88, z: -18 },
      chestPos: { x: -94, z: -20 },
      chestGold: 64,
      chestCrowns: 12,
      chestTier: 'epic',
      resourceNodes: [
        { pos: { x: -82, z: -12 }, kind: 'crystal', hits: 4, goldPerHit: 6 },
        { pos: { x: -86, z: -28 }, kind: 'gold', hits: 4, goldPerHit: 6 },
      ],
      guardians: [
        { type: 'shieldbearer', pos: { x: -90, z: -18 }, scaleMult: 1.34 * bScale },
        { type: 'crossbowman', pos: { x: -95, z: -24 }, scaleMult: 1.32 * bScale },
        { type: 'mage', pos: { x: -96, z: -16 }, scaleMult: 1.35 * bScale },
        { type: healer, pos: { x: -88, z: -24 }, scaleMult: 1.32 * bScale },
      ],
    },

    // --- RING 3: DOMINIOS OSCUROS (r ~ 110-118m — Lethal Boss Bastions!) ---
    {
      id: 'zone_colossus',
      name: 'Bastión del Coloso',
      tier: 'boss',
      center: { x: 82, z: 76 },
      chestPos: { x: 88, z: 82 },
      chestGold: 135,
      chestCrowns: 24,
      chestTier: 'boss',
      resourceNodes: [
        { pos: { x: 74, z: 70 }, kind: 'crystal', hits: 4, goldPerHit: 7 },
        { pos: { x: 92, z: 72 }, kind: 'gold', hits: 4, goldPerHit: 7 },
      ],
      guardians: [
        { type: subBossA, pos: { x: 84, z: 79 }, scaleMult: 0.72 * bScale, customName: 'Coloso Guardián' },
        { type: 'shieldbearer', pos: { x: 90, z: 76 }, scaleMult: 1.36 * bScale },
        { type: 'pyromancer', pos: { x: 86, z: 86 }, scaleMult: 1.38 * bScale },
        { type: healer, pos: { x: 80, z: 84 }, scaleMult: 1.32 * bScale },
      ],
    },
    {
      id: 'zone_dark_citadel',
      name: 'Ciudadela del Abismo',
      tier: 'boss',
      center: { x: -86, z: -78 },
      chestPos: { x: -92, z: -84 },
      chestGold: 175,
      chestCrowns: 32,
      chestTier: 'boss',
      resourceNodes: [
        { pos: { x: -78, z: -72 }, kind: 'crystal', hits: 5, goldPerHit: 8 },
        { pos: { x: -96, z: -72 }, kind: 'crystal', hits: 5, goldPerHit: 8 },
      ],
      guardians: [
        { type: subBossB, pos: { x: -88, z: -80 }, scaleMult: 0.85 * bScale, customName: 'Señor de Guerra del Abismo' },
        { type: 'shieldbearer', pos: { x: -94, z: -77 }, scaleMult: 1.45 * bScale },
        { type: 'crossbowman', pos: { x: -84, z: -86 }, scaleMult: 1.45 * bScale },
        { type: 'pyromancer', pos: { x: -95, z: -88 }, scaleMult: 1.48 * bScale },
        { type: healer, pos: { x: -88, z: -74 }, scaleMult: 1.42 * bScale },
      ],
    },
  ];

  // Night Invasion Portals positioned in the Outer Wilds (r ~ 96-102m) with scenic roads into the Bastion
  const portals: BiomeMapLayout['portals'] =
    biomeId === 'emerald'
      ? [
          {
            id: 'p_north',
            index: 0,
            pos: { x: 4, z: -98 },
            waypoints: [
              { x: 4, z: -98 },
              { x: 2, z: -72 },
              { x: 1, z: -48 },
              { x: 0, z: -24 },
              { x: 0, z: -10 },
              { x: 0, z: 0 },
            ],
          },
          {
            id: 'p_east',
            index: 1,
            pos: { x: 98, z: 18 },
            waypoints: [
              { x: 98, z: 18 },
              { x: 72, z: 13 },
              { x: 46, z: 8 },
              { x: 24, z: 4 },
              { x: 11, z: 1 },
              { x: 0, z: 0 },
            ],
          },
          {
            id: 'p_west',
            index: 2,
            pos: { x: -98, z: 22 },
            waypoints: [
              { x: -98, z: 22 },
              { x: -72, z: 15 },
              { x: -46, z: 9 },
              { x: -24, z: 4 },
              { x: -11, z: 1 },
              { x: 0, z: 0 },
            ],
          },
        ]
      : [
          {
            id: 'p_north',
            index: 0,
            pos: { x: 6, z: -102 },
            waypoints: [
              { x: 6, z: -102 },
              { x: 4, z: -74 },
              { x: 2, z: -48 },
              { x: 0, z: -24 },
              { x: 0, z: -10 },
              { x: 0, z: 0 },
            ],
          },
          {
            id: 'p_east',
            index: 1,
            pos: { x: 102, z: 14 },
            waypoints: [
              { x: 102, z: 14 },
              { x: 74, z: 10 },
              { x: 46, z: 6 },
              { x: 24, z: 2 },
              { x: 11, z: 0 },
              { x: 0, z: 0 },
            ],
          },
          {
            id: 'p_west',
            index: 2,
            pos: { x: -102, z: 18 },
            waypoints: [
              { x: -102, z: 18 },
              { x: -74, z: 12 },
              { x: -46, z: 7 },
              { x: -24, z: 2 },
              { x: -11, z: 0 },
              { x: 0, z: 0 },
            ],
          },
          {
            id: 'p_south',
            index: 3,
            pos: { x: -16, z: 98 },
            waypoints: [
              { x: -16, z: 98 },
              { x: -12, z: 70 },
              { x: -8, z: 44 },
              { x: -3, z: 24 },
              { x: 0, z: 11 },
              { x: 0, z: 0 },
            ],
          },
        ];

  return {
    dockPos: { x: 24, z: 118 }, // Southern Harbor Dock on expanded coastline
    outerZones,
    caves,
    boatIslands,
    portals,
  };
}
