import {
  CheckCircle2,
  Flame,
  Lock,
  Minus,
  Plus,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { COMMANDERS, LORD_UPGRADES, MAX_RELIC_SLOTS, RELICS, WEATHERS } from '../../game/phase4Data';
import { getControlKeyLabels } from '../../game/rules';
import { SQUAD_ORDER_OPTIONS } from './hudConstants';
import type { GameHUDProps } from './hudProps';

type ArmyMissionsModalProps = Pick<
  GameHUDProps,
  | 'hud'
  | 'onToggleMissions'
  | 'onSetUnitSquadCount'
  | 'onSetAllSquad'
  | 'onSetSquadOrder'
>;

// Ventana de ejército y misiones: comandante, reliquias, escuadrón de expedición, órdenes y misiones.
export function ArmyMissionsModal({
  hud,
  onToggleMissions,
  onSetUnitSquadCount,
  onSetAllSquad,
  onSetSquadOrder,
}: ArmyMissionsModalProps) {
  const kl = getControlKeyLabels(hud.controlScheme);
  const activeCommander = COMMANDERS[hud.commanderId] ?? COMMANDERS.aldric;
  const activeWeather = WEATHERS[hud.weatherId] ?? WEATHERS.clear;

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Misiones y Ejército"
    >
      <div className="goh-panel w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">
              Misiones y Ejército [{kl.army}]
            </h2>
            <p className="text-[11px] text-[#b8ae9c] truncate">
              Cofres rellenan en <span className="text-[#fde047] font-bold">{hud.chestRespawnInDays} día(s)</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleMissions}
            aria-label="Cerrar misiones"
            className="goh-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
        {/* Phase 4: Active Commander, Lord Upgrades & 6-Slot Relics Tray */}
        <div
          data-testid="relics-tray-panel"
          className="rounded-lg bg-[#161421] border border-[#c084fc]/30 p-3 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: activeCommander.accentColor }}>
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {activeCommander.name} — {activeCommander.passiveLabel}
                </span>
              </div>
              <div className="text-[11px] text-[#cbd5e1] mt-0.5">
                Señor Nv.{hud.lordLevel} ({hud.lordXp}/{hud.lordXpToNext} XP) · Clima:{' '}
                <span style={{ color: activeWeather.accentColor }} className="font-semibold">
                  {hud.weatherName}
                </span>{' '}
                ({hud.weatherSummary})
              </div>
            </div>
            <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded bg-[#0e1019] border border-[#c084fc]/35 text-[#e9d5ff]">
              Reliquias {hud.relics.length}/{MAX_RELIC_SLOTS}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {Array.from({ length: MAX_RELIC_SLOTS }).map((_, slotIdx) => {
              const relicId = hud.relics[slotIdx];
              if (!relicId) {
                return (
                  <div
                    key={`empty-${slotIdx}`}
                    className="rounded-md border border-dashed border-white/12 bg-[#0d1017] px-2.5 py-2 text-[10px] text-[#64748b]"
                  >
                    Ranura {slotIdx + 1} · Vacía (Jefes / Cofres)
                  </div>
                );
              }
              const rel = RELICS[relicId];
              const rarityBorder =
                rel.rarity === 'legendary'
                  ? 'border-[#f59e0b]/60 bg-[#231a0d]'
                  : rel.rarity === 'rare'
                    ? 'border-[#60a5fa]/50 bg-[#111b2a]'
                    : 'border-[#d6b370]/30 bg-[#151822]';
              const rarityText =
                rel.rarity === 'legendary'
                  ? 'text-[#fde047]'
                  : rel.rarity === 'rare'
                    ? 'text-[#93c5fd]'
                    : 'text-[#e2d8c5]';
              return (
                <div
                  key={relicId}
                  data-relic-slot={relicId}
                  title={rel.description}
                  className={`rounded-md border px-2.5 py-1.5 ${rarityBorder}`}
                >
                  <div className={`text-[11px] font-bold truncate ${rarityText}`}>{rel.name}</div>
                  <div className="text-[10px] text-[#cbd5e1] truncate">{rel.shortEffect}</div>
                </div>
              );
            })}
          </div>

          {Object.keys(hud.lordUpgrades).length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
              <span className="text-[10px] font-bold uppercase text-[#facc15]">Mejoras del Señor:</span>
              {(Object.entries(hud.lordUpgrades) as Array<[keyof typeof LORD_UPGRADES, number]>).map(
                ([upId, stacks]) => (
                  <span
                    key={upId}
                    className="rounded bg-[#1f1c12] border border-[#facc15]/35 px-2 py-0.5 text-[10px] font-semibold text-[#fef08a]"
                  >
                    {LORD_UPGRADES[upId].name} ×{stacks}
                  </span>
                ),
              )}
            </div>
          )}
        </div>

        {/* Combined-Arms Expedition Army Selector */}
        <div className="mt-3.5 rounded-lg bg-[#131924] border border-[#60a5fa]/30 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-[#e0f2fe] flex items-center gap-2 flex-wrap">
                <Users className="w-4 h-4 text-[#60a5fa]" aria-hidden="true" />
                <span>
                  Ejército de Casa Vaelor ({hud.squadCount}/{hud.totalSoldiersAvailable})
                </span>
                <span className="text-[11px] font-mono-num px-2 py-0.5 rounded bg-[#0e131c] border border-white/12 text-[#fde047]">
                  Suministros {hud.suppliesUsed}/{hud.suppliesMax}
                </span>
              </div>
              <p className="text-xs text-[#b8ae9c] mt-0.5">
                12 tropas icónicas (1★–3★). Elige quién te escolta en mapa, cuevas e islas; el resto defiende tu pueblo.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={hud.totalSoldiersAvailable <= 0}
                onClick={() => onSetAllSquad(true)}
                className="goh-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40"
              >
                Todos
              </button>
              <button
                type="button"
                disabled={hud.squadCount <= 0}
                onClick={() => onSetAllSquad(false)}
                className="goh-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40"
              >
                Ninguno
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {hud.armySquad.map((row) => (
              <div
                key={row.type}
                data-testid={`army-row-${row.type}`}
                className={`rounded-md border px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                  row.available > 0
                    ? 'bg-[#0e131c] border-[#60a5fa]/25'
                    : 'bg-[#0b0f16] border-white/8 opacity-65'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#fbf5e8] truncate flex items-center gap-1.5">
                    <span className="truncate">{row.label}</span>
                    {row.starLevel > 0 && (
                      <span className="text-[10px] font-bold text-[#facc15] shrink-0">
                        {'★'.repeat(row.starLevel)}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-[#94a3b8] truncate">
                    {row.roleTag}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={row.selected <= 0}
                    onClick={() => onSetUnitSquadCount(row.type, row.selected - 1)}
                    aria-label={`Reducir ${row.label}`}
                    className="goh-btn-secondary h-6 w-6 rounded flex items-center justify-center cursor-pointer disabled:opacity-35"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="font-mono-num text-[11px] font-bold text-[#fbf5e8] min-w-[34px] text-center">
                    {row.selected}/{row.available}
                  </span>
                  <button
                    type="button"
                    disabled={row.selected >= row.available}
                    onClick={() => onSetUnitSquadCount(row.type, row.selected + 1)}
                    aria-label={`Aumentar ${row.label}`}
                    className="goh-btn-secondary h-6 w-6 rounded flex items-center justify-center cursor-pointer disabled:opacity-35"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Quick Tactical Orders inside Army Modal */}
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#cbd5e1]">
              Orden táctica activa para la escolta:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {SQUAD_ORDER_OPTIONS.map((opt) => {
                const active = hud.squadOrder === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSetSquadOrder(opt.id)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                      active
                        ? opt.activeClass
                        : 'bg-[#0e131c] border-white/15 text-[#cbd5e1] hover:bg-[#1a2232]'
                    }`}
                  >
                    [{opt.keyHint}] {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Progressive Missions List */}
        <div className="mt-4 space-y-2.5">
          {hud.missions.map((m) => (
            <div
              key={m.id}
              className={`rounded-lg border p-3.5 ${
                m.completed
                  ? 'bg-[#112018] border-[#4ade80]/35'
                  : m.unlocked
                    ? 'bg-[#12161d] border-[#d6b370]/28'
                    : 'bg-[#0f1319] border-white/10 opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {m.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" aria-hidden="true" />
                    ) : !m.unlocked ? (
                      <Lock className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" aria-hidden="true" />
                    ) : (
                      <Flame className="w-4 h-4 text-[#f59e0b] shrink-0" aria-hidden="true" />
                    )}
                    <h3 className="text-sm font-bold text-[#fbf5e8]">{m.title}</h3>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#1d2430] text-[#f0c76e]">
                      {m.locationLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#b8ae9c] mt-1">{m.description}</p>
                  <div className="text-[11px] font-semibold text-[#93c5fd] mt-1.5">{m.progressText}</div>
                </div>

                <div className="text-right shrink-0 space-y-1">
                  <div className="font-mono-num text-xs font-bold text-[#fde047]">+{m.rewardGold} Oro</div>
                  <div className="font-mono-num text-xs font-bold text-[#f59e0b]">+{m.rewardCrowns} Coronas</div>
                </div>
              </div>
            </div>
          ))}
        </div>
        </div>
      </div>
    </div>
  );
}
