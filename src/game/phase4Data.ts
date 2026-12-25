// ============================================================================
// BASTIÓN DEL ALBA — Phase 4 Content Catalog
// 5 Commanders, 12 Relics (6 Active Slots), 12 Lord Level-Up Choices,
// 5 Dynamic Weathers & 6 Tactical Dawn Events
// ============================================================================

import type {
  CommanderConfig,
  CommanderId,
  DawnEventConfig,
  LordUpgradeConfig,
  LordUpgradeId,
  RelicConfig,
  RelicId,
  WeatherConfig,
  WeatherId,
} from './types';

export const MAX_RELIC_SLOTS = 6;

// ----------------------------------------------------------------------------
// 1. 5 COMMANDERS (Hero Classes with Army Passive + Unique Active Skill [F])
// ----------------------------------------------------------------------------
export const COMMANDER_ORDER: CommanderId[] = [
  'aldric',
  'lyra',
  'torvald',
  'valerius',
  'kaelen',
];

export const COMMANDERS: Record<CommanderId, CommanderConfig> = {
  aldric: {
    id: 'aldric',
    name: 'Ser Aldric de Vaelor',
    title: 'Paladín del Alba',
    roleTag: 'Equilibrado · Defensa',
    passiveLabel: 'Muralla Viva',
    passiveDesc: '+18% Vida Máx. a todas tus tropas y +150 HP al Castillo.',
    skillName: 'Égida del Alba',
    skillDesc: 'Cura +35% al Héroe y +30% a tropas cercanas + onda protectora que empuja enemigos.',
    skillCooldown: 20,
    accentColor: '#60a5fa',
    capeColor: 0x1d4ed8,
    crestColor: 0xfacc15,
  },
  lyra: {
    id: 'lyra',
    name: 'Lady Lyra Sombraveloz',
    title: 'Cazadora de la Frontera',
    roleTag: 'Velocidad · Distancia',
    passiveLabel: 'Salva Certera',
    passiveDesc: '+20% daño a Arqueros, Ballesteros y Torres, y +10% Crítico del Héroe.',
    skillName: 'Lluvia de Flechas',
    skillDesc: 'Descarga una tormenta de flechas perforantes en área que daña y ralentiza enemigos.',
    skillCooldown: 18,
    accentColor: '#4ade80',
    capeColor: 0x15803d,
    crestColor: 0x86efac,
  },
  torvald: {
    id: 'torvald',
    name: 'Thane Torvald Martilloferro',
    title: 'Señor de la Forja',
    roleTag: 'Economía · Fortificación',
    passiveLabel: 'Maestría de la Forja',
    passiveDesc: '-15% costo en todos los edificios y +24% daño de Torres y Asedio.',
    skillName: 'Forja de Guerra',
    skillDesc: 'Repara +22% a estructuras vivas y potencia +40% el daño de torres durante 12s.',
    skillCooldown: 22,
    accentColor: '#fb923c',
    capeColor: 0x9a3412,
    crestColor: 0xfdba74,
  },
  valerius: {
    id: 'valerius',
    name: 'Archimago Valerius',
    title: 'Señor Arcano',
    roleTag: 'Magia · Control',
    passiveLabel: 'Flujo Astral',
    passiveDesc: '-22% enfriamiento de habilidades y +30% daño mágico (Mago, Brasero, Báculo).',
    skillName: 'Tormenta Estelar',
    skillDesc: 'Invoca 3 meteoros arcanos con daño mágico explosivo que congelan y empujan enemigos.',
    skillCooldown: 19,
    accentColor: '#c084fc',
    capeColor: 0x5b21b6,
    crestColor: 0x38bdf8,
  },
  kaelen: {
    id: 'kaelen',
    name: 'Kaelen el Domador',
    title: 'Señor de las Bestias',
    roleTag: 'Bestias · Caballería',
    passiveLabel: 'Instinto de Manada',
    passiveDesc: '+25% daño a Perros, Osos y Caballería, +12% velocidad aliada y +2 Suministros.',
    skillName: 'Aullido de la Manada',
    skillDesc: 'Desata Furia de Manada durante 12s: +35% daño y +25% velocidad al Héroe y tropas.',
    skillCooldown: 20,
    accentColor: '#f87171',
    capeColor: 0x991b1b,
    crestColor: 0xe2e8f0,
  },
};

// ----------------------------------------------------------------------------
// 2. 12 RELICS (6 Active Slots — Dropped by Bosses & High/Boss Chests)
// ----------------------------------------------------------------------------
export const RELIC_ORDER: RelicId[] = [
  'royal_supply_ring',
  'vaelor_whetstone',
  'tempered_brooch',
  'merchant_satchel',
  'arcane_hourglass',
  'flank_pennant',
  'vitality_amulet',
  'gunpowder_grimoire',
  'beast_king_fang',
  'tribune_shield',
  'ash_ember',
  'dawn_crown',
];

export const RELICS: Record<RelicId, RelicConfig> = {
  royal_supply_ring: {
    id: 'royal_supply_ring',
    name: 'Anillo de Suministro Real',
    rarity: 'common',
    shortEffect: '+3 Suministros',
    description: 'Amplía la capacidad máxima del ejército en +3 Suministros.',
    accentColor: '#4ade80',
  },
  vaelor_whetstone: {
    id: 'vaelor_whetstone',
    name: 'Piedra de Afilar de Vaelor',
    rarity: 'common',
    shortEffect: '+14% Daño Héroe/Tropas',
    description: 'Aumenta +14% el daño de combate del Héroe y de todas tus tropas.',
    accentColor: '#f59e0b',
  },
  tempered_brooch: {
    id: 'tempered_brooch',
    name: 'Broche de Acero Templado',
    rarity: 'common',
    shortEffect: '+18% Vida Tropas',
    description: 'Refuerza la armadura aliada otorgando +18% Vida Máx. a las tropas.',
    accentColor: '#60a5fa',
  },
  merchant_satchel: {
    id: 'merchant_satchel',
    name: 'Bolsa del Mercader Errante',
    rarity: 'common',
    shortEffect: '+25% Oro ganado',
    description: 'Aumenta +25% el oro obtenido al matar enemigos, abrir cofres y cobrar granjas.',
    accentColor: '#fde047',
  },
  arcane_hourglass: {
    id: 'arcane_hourglass',
    name: 'Reloj de Arena Arcano',
    rarity: 'rare',
    shortEffect: '-18% Enfriamientos',
    description: 'Reduce 18% el tiempo de recarga de Dash, Especial y Habilidad de Comandante.',
    accentColor: '#c084fc',
  },
  flank_pennant: {
    id: 'flank_pennant',
    name: 'Estandarte del Flanqueo',
    rarity: 'rare',
    shortEffect: '+20% Flanqueo · +12% Crítico',
    description: 'Tus tropas infligen +20% daño adicional al flanquear y el Héroe gana +12% Crítico.',
    accentColor: '#38bdf8',
  },
  vitality_amulet: {
    id: 'vitality_amulet',
    name: 'Amuleto de Vitalidad',
    rarity: 'rare',
    shortEffect: '+45 HP Héroe · +3 HP/s',
    description: 'Incrementa la vida máxima del Héroe en +45 y su regeneración en +3 HP/s.',
    accentColor: '#34d399',
  },
  gunpowder_grimoire: {
    id: 'gunpowder_grimoire',
    name: 'Grimorio de Pólvora',
    rarity: 'rare',
    shortEffect: '+22% Daño Torres/Asedio',
    description: 'Potencia en +22% el daño de todas las torres defensivas y Balistas Móviles.',
    accentColor: '#fb923c',
  },
  beast_king_fang: {
    id: 'beast_king_fang',
    name: 'Colmillo del Rey Bestia',
    rarity: 'legendary',
    shortEffect: 'Robo de vida +12 HP al matar',
    description: 'Cada enemigo abatido por el Héroe restaura 12 HP y otorga +12% velocidad aliada.',
    accentColor: '#f87171',
  },
  tribune_shield: {
    id: 'tribune_shield',
    name: 'Escudo del Tribuno',
    rarity: 'legendary',
    shortEffect: '-20% daño flechas · +250 HP Castillo',
    description: 'Todas las tropas bloquean 20% extra de proyectiles y el Castillo gana +250 HP.',
    accentColor: '#93c5fd',
  },
  ash_ember: {
    id: 'ash_ember',
    name: 'Brasa de la Ceniza',
    rarity: 'legendary',
    shortEffect: '+18 daño ígneo en área',
    description: 'Los golpes del Héroe desatan una chispa ígnea (+18 daño mágico en 3.2m).',
    accentColor: '#fb7185',
  },
  dawn_crown: {
    id: 'dawn_crown',
    name: 'Corona del Alba Antigua',
    rarity: 'legendary',
    shortEffect: '+15% Todo · +2 Suministros',
    description: 'Reliquia suprema: +15% daño, vida aliada, torres y oro + 2 Suministros.',
    accentColor: '#facc15',
  },
};

// ----------------------------------------------------------------------------
// 3. 12 LORD LEVEL-UP UPGRADES (Choose 1 of 3 on Level Up)
// ----------------------------------------------------------------------------
export const LORD_UPGRADE_ORDER: LordUpgradeId[] = [
  'banner_of_valor',
  'granary_charter',
  'steel_garrison',
  'swift_march',
  'master_mason',
  'siege_engineers',
  'royal_treasury',
  'watchtower_optics',
  'champion_vigor',
  'keen_edge',
  'arcane_reflexes',
  'warlord_wrath',
];

export const LORD_UPGRADES: Record<LordUpgradeId, LordUpgradeConfig> = {
  banner_of_valor: {
    id: 'banner_of_valor',
    name: 'Estandarte de Valor',
    branch: 'command',
    maxStacks: 3,
    shortEffect: '+18% Daño de Tropas',
    description: 'Todas las tropas de Casa Vaelor infligen +18% más daño en combate.',
  },
  granary_charter: {
    id: 'granary_charter',
    name: 'Carta de Graneros',
    branch: 'command',
    maxStacks: 3,
    shortEffect: '+3 Suministros y +16 Oro',
    description: 'Aumenta +3 tu capacidad máxima de Suministros y otorga +16 Oro al instante.',
  },
  steel_garrison: {
    id: 'steel_garrison',
    name: 'Guarnición de Acero',
    branch: 'command',
    maxStacks: 3,
    shortEffect: '+22% Vida de Tropas',
    description: 'Todas tus unidades aliadas reciben +22% Vida Máx. y mayor aguante.',
  },
  swift_march: {
    id: 'swift_march',
    name: 'Marcha Forzada',
    branch: 'command',
    maxStacks: 2,
    shortEffect: '+16% Velocidad Aliada · +15% Flanqueo',
    description: 'Tus tropas marchan 16% más rápido e infligen +15% daño extra al flanquear.',
  },
  master_mason: {
    id: 'master_mason',
    name: 'Maestro Albañil',
    branch: 'fortress',
    maxStacks: 2,
    shortEffect: '-14% Costo Edificios · +160 HP Castillo',
    description: 'Reduce 14% el costo de construir/mejorar y fortalece el Castillo (+160 HP).',
  },
  siege_engineers: {
    id: 'siege_engineers',
    name: 'Ingenieros de Asedio',
    branch: 'fortress',
    maxStacks: 3,
    shortEffect: '+22% Daño de Torres',
    description: 'Arqueros, Balistas, Cañones, Braseros y Torres de Hielo causan +22% más daño.',
  },
  royal_treasury: {
    id: 'royal_treasury',
    name: 'Tesorería Real',
    branch: 'fortress',
    maxStacks: 3,
    shortEffect: '+20% Oro · +28 Oro inmediato',
    description: 'Aumenta +20% todo el oro ganado y entrega +28 Oro de inmediato.',
  },
  watchtower_optics: {
    id: 'watchtower_optics',
    name: 'Óptica de Atalaya',
    branch: 'fortress',
    maxStacks: 2,
    shortEffect: '+15% Alcance de Torres',
    description: 'Todas tus torres y la torreta del Castillo disparan 15% más lejos.',
  },
  champion_vigor: {
    id: 'champion_vigor',
    name: 'Vigor del Campeón',
    branch: 'hero',
    maxStacks: 3,
    shortEffect: '+55 HP Máx. Héroe y Curación',
    description: 'Aumenta +55 la vida máxima del Héroe, +2.5 HP/s regeneración y cura por completo.',
  },
  keen_edge: {
    id: 'keen_edge',
    name: 'Filo Implacable',
    branch: 'hero',
    maxStacks: 3,
    shortEffect: '+20% Daño Héroe · +12% Crítico',
    description: 'Aumenta +20% el daño de todas tus armas y +12% probabilidad de golpe crítico.',
  },
  arcane_reflexes: {
    id: 'arcane_reflexes',
    name: 'Reflejos Arcanos',
    branch: 'hero',
    maxStacks: 2,
    shortEffect: '-18% Enfriamiento Habilidades',
    description: 'Dash [D], Especial [S/Espacio] y Habilidad de Comandante [F] recargan 18% más rápido.',
  },
  warlord_wrath: {
    id: 'warlord_wrath',
    name: 'Furia del Caudillo',
    branch: 'hero',
    maxStacks: 2,
    shortEffect: '+15% Daño Héroe/Tropas · +8 HP al matar',
    description: 'Combate ofensivo total: +15% daño general y el Héroe recupera 8 HP por baja.',
  },
};

// ----------------------------------------------------------------------------
// 4. 5 DYNAMIC WEATHERS (3D Visuals + Real Gameplay Modifiers)
// ----------------------------------------------------------------------------
export const WEATHERS: Record<WeatherId, WeatherConfig> = {
  clear: {
    id: 'clear',
    name: 'Cielo Despejado',
    effectSummary: 'Condiciones ideales · Sin modificadores climáticos',
    accentColor: '#7dd3fc',
  },
  rain: {
    id: 'rain',
    name: 'Lluvia Torrencial',
    effectSummary: 'Enemigos -10% vel. · Torres de Hielo y defensa potenciadas',
    accentColor: '#38bdf8',
  },
  fog: {
    id: 'fog',
    name: 'Niebla Espesa',
    effectSummary: '+18% daño de flanqueo · -10% alcance de proyectiles',
    accentColor: '#cbd5e1',
  },
  blood_moon: {
    id: 'blood_moon',
    name: 'Eclipse Carmesí',
    effectSummary: '+15% daño para ambos bandos · +35% Oro ganado',
    accentColor: '#f87171',
  },
  golden_dawn: {
    id: 'golden_dawn',
    name: 'Alba Dorada',
    effectSummary: '+25% Oro ganado · +3 HP/s regeneración del Héroe',
    accentColor: '#facc15',
  },
};

// ----------------------------------------------------------------------------
// 5. 6 TACTICAL DAWN EVENTS (Day 2+ Decisions with Real Immediate Outcomes)
// ----------------------------------------------------------------------------
export const DAWN_EVENTS: DawnEventConfig[] = [
  {
    id: 'merchant_caravan',
    title: 'Caravana de Mercaderes Refugiados',
    tag: 'Evento de Economía',
    flavor:
      'Una caravana sobrevivió a la noche junto a los caminos exteriores y pide refugio en las puertas de tu bastión.',
    options: [
      {
        id: 'welcome_refugees',
        label: 'Acogerlos en la villa',
        effectSummary: '+28 Oro · +2 Suministros permanentes',
        goldDelta: 28,
        suppliesDelta: 2,
      },
      {
        id: 'buy_relic_crate',
        label: 'Comprar cofre de reliquia',
        effectSummary: '-20 Oro · Obtienes 1 Reliquia aleatoria',
        goldCost: 20,
        grantRelic: true,
      },
      {
        id: 'drill_guards',
        label: 'Entrenar juntos a la escolta',
        effectSummary: '+55 XP del Señor · +12% Daño de Tropas',
        xpDelta: 55,
        allyDamageBonus: 0.12,
      },
    ],
  },
  {
    id: 'citadel_blacksmith',
    title: 'Herrero Maestro de la Ciudadela',
    tag: 'Evento de Forja',
    flavor:
      'Un maestro armero itinerante ofrece dedicar toda la jornada a reforzar tus defensas o templar el acero de tu ejército.',
    options: [
      {
        id: 'reinforce_structures',
        label: 'Reforzar murallas y torres',
        effectSummary: 'Repara al 100% edificios vivos · +16% Daño de Torres',
        healAllBuildings: true,
        towerDamageBonus: 0.16,
      },
      {
        id: 'forge_weapons',
        label: 'Templar acero de Casa Vaelor',
        effectSummary: '+15% Daño de Tropas · +12% Vida de Tropas',
        allyDamageBonus: 0.15,
        allyHpBonus: 0.12,
      },
    ],
  },
  {
    id: 'sky_omen',
    title: 'Presagio en el Horizonte',
    tag: 'Evento Climático',
    flavor:
      'Los vigías anuncian un cambio brusco en los cielos del reino. Puedes preparar tus tácticas y rituales antes de la batalla.',
    options: [
      {
        id: 'invoke_dawn',
        label: 'Invocar el Alba Dorada',
        effectSummary: 'Clima: Alba Dorada (+25% Oro) · +22 Oro',
        setWeather: 'golden_dawn',
        goldDelta: 22,
      },
      {
        id: 'embrace_storm',
        label: 'Aprovechar la Lluvia Torrencial',
        effectSummary: 'Clima: Lluvia (-10% vel. enemiga) · +45 XP del Señor',
        setWeather: 'rain',
        xpDelta: 45,
      },
      {
        id: 'blood_pact',
        label: 'Aceptar el Eclipse Carmesí',
        effectSummary: 'Clima: Eclipse (+35% Oro / alto riesgo) · +1 Reliquia',
        setWeather: 'blood_moon',
        grantRelic: true,
      },
    ],
  },
  {
    id: 'wilds_scouts',
    title: 'Exploradores de las Tierras Salvajes',
    tag: 'Evento Táctico',
    flavor:
      'Tus batidores regresan del perímetro con mapas de campamentos enemigos y noticias sobre la próxima oleada.',
    options: [
      {
        id: 'claim_treasure_map',
        label: 'Confiscar alijo enemigo',
        effectSummary: '+34 Oro · +4 Coronas',
        goldDelta: 34,
        crownsDelta: 4,
      },
      {
        id: 'ambush_vanguard',
        label: 'Emboscar su vanguardia',
        effectSummary: 'Próxima horda con -15% vida · +50 XP del Señor',
        weakenNextWavePct: 0.15,
        xpDelta: 50,
      },
    ],
  },
  {
    id: 'healers_order',
    title: 'Orden de los Sanadores del Alba',
    tag: 'Evento de Apoyo',
    flavor:
      'Clérigos aliados llegan con provisiones de campaña y tónicos revitalizantes para el Señor del Bastión.',
    options: [
      {
        id: 'hero_blessing',
        label: 'Bendición del Campeón',
        effectSummary: '+45 HP Máx. Héroe · Curación total · +30 XP',
        heroMaxHpDelta: 45,
        xpDelta: 30,
      },
      {
        id: 'campaign_rations',
        label: 'Raciones de Campaña',
        effectSummary: '+3 Suministros permanentes · +14% Vida de Tropas',
        suppliesDelta: 3,
        allyHpBonus: 0.14,
      },
    ],
  },
  {
    id: 'village_tribute',
    title: 'Tributo de las Aldeas Libres',
    tag: 'Evento del Reino',
    flavor:
      'Las aldeas protegidas por tu estandarte envían carros con tributo o voluntarios listos para marchar.',
    options: [
      {
        id: 'take_gold_tribute',
        label: 'Recaudar tributo real',
        effectSummary: '+44 Oro inmediato',
        goldDelta: 44,
      },
      {
        id: 'muster_volunteers',
        label: 'Alistar voluntarios',
        effectSummary: '+2 Suministros · +14% Daño de Tropas · +3 Coronas',
        suppliesDelta: 2,
        allyDamageBonus: 0.14,
        crownsDelta: 3,
      },
    ],
  },
];
