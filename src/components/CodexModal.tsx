import { useState } from 'react';
import {
  BookOpen,
  Compass,
  Crown,
  Mountain,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { ALLY_UNIT_ORDER, ALLY_UNITS, ENEMIES, FACTIONS } from '../game/config';
import {
  COMMANDER_ORDER,
  COMMANDERS,
  MAX_RELIC_SLOTS,
  RELIC_ORDER,
  RELICS,
  WEATHERS,
} from '../game/phase4Data';
import { getControlKeyLabels } from '../game/rules';
import type { CommanderId, ControlKeyLabels, ControlScheme, EnemyType, FactionId, RelicId, WeatherId } from '../game/types';

type CodexTabId = 'tactics' | 'army' | 'enemies' | 'world';

interface CodexModalProps {
  ownedRelics: RelicId[];
  activeCommanderId: CommanderId;
  controlScheme: ControlScheme;
  onClose: () => void;
}

const TABS: Array<{ id: CodexTabId; label: string }> = [
  { id: 'tactics', label: 'Táctica y Controles' },
  { id: 'army', label: 'Tropas y Comandantes' },
  { id: 'enemies', label: 'Facciones y Enemigos' },
  { id: 'world', label: 'Reliquias y Terreno' },
];

const COUNTER_CARDS = [
  {
    title: 'Lanceros / Piqueros → Brutos y Jefes',
    bonus: '+35% Daño',
    accent: '#60a5fa',
    detail: 'Frenan enemigos pesados, arietes y jefes de 3 fases en primera línea.',
  },
  {
    title: 'Ballesteros / Balistas → Escuderos Blindados',
    bonus: '+30% · Perfora Escudos',
    accent: '#38bdf8',
    detail: 'Los Escuderos bloquean 45% de flechas normales; el daño de Asedio y Magia los atraviesa.',
  },
  {
    title: 'Caballería y Perros → Distancia y Chamanes',
    bonus: '+35% Daño',
    accent: '#fb923c',
    detail: 'Usa [X] Cargar para cazar rápido a Ballesteros, Pirómanos y Chamanes curadores.',
  },
  {
    title: 'Arqueros → Espectros Voladores y Ligeros',
    bonus: '+30% Daño',
    accent: '#4ade80',
    detail: 'Derriban Espectros aéreos, Goblins saqueadores y Berserkers antes de que lleguen.',
  },
  {
    title: 'Flanqueo Táctico (Espalda / Costado)',
    bonus: '+20% Daño',
    accent: '#facc15',
    detail: 'Mientras tus Escuderos u Osos fijan al rival, atacar por los flancos suma daño extra.',
  },
  {
    title: 'Telegrafiado Rojo en el Suelo',
    bonus: '¡Esquiva con [D]!',
    accent: '#f87171',
    detail: 'Los anillos rojos pulsantes avisan pisadas de Jefes y bombas ígneas antes del impacto.',
  },
];

function quickKeys(kl: ControlKeyLabels): Array<[string, string]> {
  const o = kl.orders;
  return [
    [kl.move, 'Mover al héroe, o el cimiento mientras lo colocas'],
    [kl.attack, 'Atacar o picar vetas de oro'],
    [kl.special, 'Habilidad especial del arma equipada'],
    [kl.dash, 'Dash rápido con invulnerabilidad'],
    [kl.commander, 'Habilidad única de tu comandante'],
    [kl.interact, 'Construir, mejorar el castillo, cofres, cuevas o barco'],
    [kl.view, 'Cambiar entre la vista de arriba y la cercana'],
    ['Alt', 'En la vista cercana, mantener para tocar los botones con el ratón'],
    [kl.dismiss, 'Mandar la escolta a la base'],
    [kl.foundation, `Colocar un cimiento; se confirma con ${kl.confirmFoundation}`],
    [
      `${o.follow} · ${o.charge} · ${o.hold} · ${o.retreat} · ${o.wall}`,
      'Escolta: seguir, cargar, mantener, retirada y a la muralla',
    ],
    [`${kl.missions} · ${kl.army} · ${kl.smithy}`, `Misiones [${kl.missions}] · Ejército [${kl.army}] · Herrería [${kl.smithy}]`],
    [`${kl.night} · L · ${kl.codex} · ${kl.mute}`, `Batalla [${kl.night}] · Nivel del Señor [L] · Guía [${kl.codex}] · Sonido [${kl.mute}]`],
  ];
}

const ENEMY_HIGHLIGHT_TYPES: EnemyType[] = [
  'skirmisher',
  'crossbowman',
  'shieldbearer',
  'berserker',
  'lancer',
  'shaman',
  'pyromancer',
  'brute',
  'wraith',
];

const TERRAIN_REGIONS = [
  {
    name: 'Montañas del Norte',
    accent: '#cbd5e1',
    desc: 'Riscos escarpados, picos nevados y senderos altos. Ideal para emboscadas hacia la Gruta del Eco.',
  },
  {
    name: 'Pantano Sombrío (Suroeste)',
    accent: '#5eead4',
    desc: 'Cuenca hundida con pozas turbias, pasarelas de madera y hongos brillantes (-12% velocidad al vadear).',
  },
  {
    name: 'Bosque Antiguo (Este / Sureste)',
    accent: '#4ade80',
    desc: 'Colinas boscosas densas con árboles altos, troncos caídos y campamentos mixtos.',
  },
  {
    name: 'Tierras de Ruinas y Cavernas',
    accent: '#f0c76e',
    desc: 'Arcos de piedra, fogatas de campamento, 3 grandes cavernas subterráneas y 2 islas lejanas por barco.',
  },
];

export function CodexModal({ ownedRelics, activeCommanderId, controlScheme, onClose }: CodexModalProps) {
  const [activeTab, setActiveTab] = useState<CodexTabId>('tactics');

  return (
    <div
      data-modal-open="true"
      data-testid="codex-modal"
      className="fixed inset-0 z-50 pointer-events-auto flex items-center justify-center bg-black/75 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Guía Rápida y Códice de GOH — Guardians of the Hold"
    >
      <div className="goh-panel w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-xl text-[#f4eee1] overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/28 bg-[#121720]">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-[#f0c76e] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">
                Guía Rápida y Códice [G]
              </h2>
              <p className="hidden sm:block text-[11px] text-[#b8ae9c] truncate">
                Referencia táctica al instante: triángulo de combate, 12 tropas, 5 comandantes, facciones, reliquias y terreno.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía rápida"
            className="goh-btn-secondary h-8 w-8 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Clean Tabs (single scrollable strip on mobile so tabs never eat vertical space) */}
        <div
          role="tablist"
          aria-label="Secciones de la guía rápida"
          className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 sm:px-5 sm:py-2.5 border-b border-white/10 bg-[#0e131b] overflow-x-auto"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-codex-tab={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 sm:flex-1 rounded-lg px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap border ${
                  active
                    ? 'bg-[#c88d2c] text-[#161108] border-[#facc15]'
                    : 'bg-[#171e29] text-[#d6cbb8] border-white/10 hover:bg-[#222c3c] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
          {activeTab === 'tactics' && (
            <>
              <section>
                <div className="flex items-center gap-2 mb-2.5">
                  <Swords className="w-4 h-4 text-[#f0c76e]" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#f3d286]">
                    Triángulo Táctico y Combate
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {COUNTER_CARDS.map((card) => (
                    <div
                      key={card.title}
                      className="rounded-lg bg-[#121721] border border-white/10 p-3 flex flex-col justify-between gap-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-[#fbf5e8] leading-snug">{card.title}</span>
                      </div>
                      <div
                        className="text-[11px] font-mono-num font-extrabold"
                        style={{ color: card.accent }}
                      >
                        {card.bonus}
                      </div>
                      <p className="text-[11px] text-[#b8ae9c] leading-relaxed">{card.detail}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <div className="flex items-center gap-2 mb-2.5">
                  <Shield className="w-4 h-4 text-[#93c5fd]" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#93c5fd]">
                    Controles Esenciales
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {quickKeys(getControlKeyLabels(controlScheme)).map(([keys, desc]) => (
                    <div
                      key={keys}
                      className="rounded-lg bg-[#11161f] border border-white/8 px-3 py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="font-mono-num font-bold text-[#f0c76e] whitespace-nowrap">{keys}</span>
                      <span className="text-[#d6cbb8] text-right">{desc}</span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {activeTab === 'army' && (
            <>
              <section>
                <div className="flex items-center gap-2 mb-2.5">
                  <Sparkles className="w-4 h-4 text-[#c084fc]" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#e9d5ff]">
                    5 Comandantes de Casa Vaelor (Habilidad Única [F])
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {COMMANDER_ORDER.map((id) => {
                    const cmd = COMMANDERS[id];
                    const isActive = id === activeCommanderId;
                    return (
                      <div
                        key={id}
                        className={`rounded-lg border p-3 space-y-1 ${
                          isActive
                            ? 'bg-[#1d192c] border-[#facc15]/65'
                            : 'bg-[#121721] border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#fbf5e8] truncate">{cmd.name}</span>
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded bg-[#a16207] text-[#fef9c3] text-[10px] font-bold shrink-0">
                              Activo
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-semibold" style={{ color: cmd.accentColor }}>
                          {cmd.roleTag} · Pasiva: {cmd.passiveLabel}
                        </div>
                        <p className="text-[11px] text-[#b8ae9c] leading-snug">{cmd.passiveDesc}</p>
                        <div className="text-[11px] text-[#e0f2fe] pt-1 border-t border-white/8">
                          <span className="font-bold text-[#f0c76e]">[F] {cmd.skillName}:</span> {cmd.skillDesc}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section>
                <div className="flex items-center gap-2 mb-2.5">
                  <Users className="w-4 h-4 text-[#86efac]" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#86efac]">
                    12 Tropas Icónicas (Evolución Visual 1★ → 3★)
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {ALLY_UNIT_ORDER.map((uId) => {
                    const u = ALLY_UNITS[uId];
                    return (
                      <div
                        key={uId}
                        className="rounded-lg bg-[#11161f] border border-white/10 px-3 py-2 flex flex-col justify-between gap-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#fbf5e8] truncate">{u.label}</span>
                          <span className="font-mono-num text-[10px] font-bold text-[#fde047] shrink-0">
                            {u.supplyCost} Sum.
                          </span>
                        </div>
                        <div className="text-[11px] text-[#93c5fd]">{u.roleTag}</div>
                        <div className="text-[10px] font-mono-num text-[#94a3b8]">
                          HP {u.maxHp} · Daño {u.damage} · Alcance {u.attackRange}m
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {activeTab === 'enemies' && (
            <>
              <section>
                <div className="flex items-center gap-2 mb-2.5">
                  <Skull className="w-4 h-4 text-[#fca5a5]" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#fca5a5]">
                    3 Facciones Enemigas y Adaptación (~30%)
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {(['fang_clans', 'iron_legion', 'ash_cult'] as FactionId[]).map((fId) => {
                    const f = FACTIONS[fId];
                    return (
                      <div
                        key={fId}
                        className="rounded-lg bg-[#131720] border border-white/10 p-3 space-y-1.5"
                      >
                        <div className="text-sm font-bold" style={{ color: f.accentColor }}>
                          {f.name}
                        </div>
                        <p className="text-[11px] text-[#d6cbb8] leading-relaxed">{f.tagline}</p>
                        <div className="text-[11px] pt-1 border-t border-white/8 text-[#fca5a5]">
                          <span className="font-bold">Jefe 3 Fases:</span> {f.bossName}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2.5 rounded-lg bg-[#2b1512] border border-[#f59e0b]/40 px-3.5 py-2 text-xs text-[#fde68a]">
                  <span className="font-bold">Adaptación Enemiga (desde el Día 2):</span> Si dependes de una sola tropa o de una sola defensa, la facción suma cerca de un 30 % de enemigos que le ganan a eso y te avisa al amanecer. Un ejército variado no le da por dónde atacar.
                </div>
              </section>

              <section>
                <div className="flex items-center gap-2 mb-2.5">
                  <Swords className="w-4 h-4 text-[#fb923c]" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#fdba74]">
                    Roles Enemigos Clave
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {ENEMY_HIGHLIGHT_TYPES.map((eType) => {
                    const e = ENEMIES[eType];
                    const tip =
                      eType === 'shieldbearer'
                        ? '-45% daño flechas · Usa Ballesteros o Magia'
                        : eType === 'shaman'
                          ? 'Cura aliados · Cázalo con Caballería/Perros'
                          : eType === 'pyromancer'
                            ? 'Bomba ígnea en área · Esquiva anillo rojo'
                            : eType === 'berserker'
                              ? 'Asesino veloz · Destruye economía'
                              : eType === 'lancer'
                                ? 'Busca tu caballería · Frénalo con Arqueros o Espadachines'
                              : eType === 'skirmisher'
                                ? 'Jabalinas a media distancia · Flanquea'
                                : eType === 'crossbowman'
                                  ? 'Largo alcance preciso · Carga con Caballería'
                                  : eType === 'brute'
                                    ? 'Ariete antimurallas · Usa Piqueros/Balistas'
                                    : 'Volador sobre murallas · Usa Arqueros';
                    return (
                      <div
                        key={eType}
                        className="rounded-lg bg-[#11161f] border border-white/10 p-2.5 space-y-1"
                      >
                        <div className="text-xs font-bold text-[#fbf5e8]">{e.name}</div>
                        <div className="text-[10px] font-mono-num text-[#94a3b8]">
                          HP {e.maxHp} · Daño {e.damage} · Vel. {e.speed}
                        </div>
                        <div className="text-[11px] text-[#cbd5e1] leading-snug">{tip}</div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {activeTab === 'world' && (
            <>
              <section>
                <div className="flex items-center gap-2 mb-2.5">
                  <Mountain className="w-4 h-4 text-[#5eead4]" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#5eead4]">
                    Regiones 3D del Territorio y Exploración
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {TERRAIN_REGIONS.map((reg) => (
                    <div
                      key={reg.name}
                      className="rounded-lg bg-[#111722] border border-white/10 p-3 space-y-1"
                    >
                      <div className="text-xs font-bold" style={{ color: reg.accent }}>
                        {reg.name}
                      </div>
                      <p className="text-[11px] text-[#cbd5e1] leading-relaxed">{reg.desc}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <div className="flex items-center gap-2 mb-2.5">
                  <Compass className="w-4 h-4 text-[#7dd3fc]" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#7dd3fc]">
                    5 Climas Dinámicos 3D
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {(Object.keys(WEATHERS) as WeatherId[]).map((wId) => {
                    const w = WEATHERS[wId];
                    return (
                      <div key={wId} className="rounded-lg bg-[#11161f] border border-white/10 p-2.5 space-y-1">
                        <div className="text-xs font-bold" style={{ color: w.accentColor }}>
                          {w.name}
                        </div>
                        <p className="text-[10px] text-[#cbd5e1] leading-snug">{w.effectSummary}</p>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[#fde047]" aria-hidden="true" />
                    <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#fde047]">
                      Catálogo de 12 Reliquias (Máx. {MAX_RELIC_SLOTS} activas)
                    </h3>
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-[#e9d5ff]">
                    En tu poder: {ownedRelics.length}/{MAX_RELIC_SLOTS}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {RELIC_ORDER.map((rId) => {
                    const rel = RELICS[rId];
                    const owned = ownedRelics.includes(rId);
                    const rarityLabel =
                      rel.rarity === 'legendary' ? 'Legendaria' : rel.rarity === 'rare' ? 'Rara' : 'Común';
                    return (
                      <div
                        key={rId}
                        className={`rounded-lg border p-2.5 space-y-0.5 ${
                          owned
                            ? 'bg-[#221a0f] border-[#facc15]/60'
                            : 'bg-[#11161f] border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold truncate" style={{ color: rel.accentColor }}>
                            {rel.name}
                          </span>
                          <span className="text-[10px] font-bold text-[#94a3b8] shrink-0">
                            {owned ? 'Equipada' : rarityLabel}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-[#fbf5e8]">{rel.shortEffect}</div>
                        <p className="text-[10px] text-[#b8ae9c] leading-snug">{rel.description}</p>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-3.5 py-2 sm:px-5 sm:py-3 border-t border-white/10 bg-[#0e131b] flex items-center justify-between gap-3 text-xs">
          <span className="hidden sm:inline text-[#94a3b8]">
            Pulsa <span className="font-mono-num font-bold text-[#f0c76e]">[G]</span> o{' '}
            <span className="font-mono-num font-bold text-[#f0c76e]">[Esc]</span> en cualquier momento para abrir o cerrar esta guía.
          </span>
          <span className="sm:hidden text-[11px] text-[#94a3b8]">Desliza para leer</span>
          <button
            type="button"
            onClick={onClose}
            className="goh-btn-primary rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer shrink-0"
          >
            Volver al Campo
          </button>
        </div>
      </div>
    </div>
  );
}
