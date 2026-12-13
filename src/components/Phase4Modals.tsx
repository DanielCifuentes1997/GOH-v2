import { Cloud, CloudRain, Crown, Flame, Shield, Sparkles, Sun, Swords, X } from 'lucide-react';
import { COMMANDERS, COMMANDER_ORDER, LORD_UPGRADES, WEATHERS } from '../game/phase4Data';
import type { CommanderId, DawnEventConfig, LordUpgradeId, WeatherId } from '../game/types';

// ============================================================================
// 1. COMMANDER SELECTOR MODAL (5 Hero Classes)
// ============================================================================

interface CommanderModalProps {
  selectedId: CommanderId;
  onSelect: (id: CommanderId) => void;
  onClose: () => void;
}

export function CommanderModal({ selectedId, onSelect, onClose }: CommanderModalProps) {
  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Selector de Comandantes"
    >
      <div className="bastion-panel w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">
              Elegir Comandante del Bastión (5 Clases)
            </h2>
            <p className="text-[11px] text-[#b8ae9c] truncate">
              Cada comandante aporta una pasiva permanente y una Habilidad Única de batalla.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Selector de Comandantes"
            className="bastion-btn-secondary flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
          {COMMANDER_ORDER.map((id) => {
            const cmd = COMMANDERS[id];
            const active = selectedId === id;
            return (
              <button
                key={id}
                type="button"
                data-commander-card={id}
                onClick={() => {
                  onSelect(id);
                  onClose();
                }}
                className={`text-left rounded-xl p-4 border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                  active
                    ? 'bg-[#1a2230] border-[#f0c76e] ring-1 ring-[#f0c76e]/50'
                    : 'bg-[#12161d] border-[#d6b370]/22 hover:border-[#f0c76e]/70 hover:bg-[#171d28]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: cmd.accentColor }}>
                        {cmd.roleTag}
                      </div>
                      <h3 className="font-display text-base font-bold text-[#fbf5e8] mt-0.5">{cmd.name}</h3>
                      <div className="text-xs text-[#c7bca7]">{cmd.title}</div>
                    </div>
                    {active && (
                      <span className="rounded bg-[#c88d2c] px-2 py-0.5 text-[10px] font-bold uppercase text-[#161108] shrink-0">
                        Activo
                      </span>
                    )}
                  </div>

                  <div className="mt-3 rounded-lg bg-[#0d1117] border border-white/8 p-2.5">
                    <div className="text-[11px] font-bold text-[#f3d286] flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Pasiva: {cmd.passiveLabel}</span>
                    </div>
                    <p className="text-[11px] text-[#cbd5e1] mt-1 leading-snug">{cmd.passiveDesc}</p>
                  </div>

                  <div className="mt-2 rounded-lg bg-[#0d1117] border border-white/8 p-2.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: cmd.accentColor }}>
                        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>[F] {cmd.skillName}</span>
                      </span>
                      <span className="font-mono-num text-[10px] text-[#94a3b8]">{cmd.skillCooldown}s</span>
                    </div>
                    <p className="text-[11px] text-[#cbd5e1] mt-1 leading-snug">{cmd.skillDesc}</p>
                  </div>
                </div>

                <div
                  className={`w-full rounded-lg py-2 text-center text-xs font-bold uppercase tracking-wider ${
                    active ? 'bg-[#c88d2c] text-[#161108]' : 'bg-[#1c2330] text-[#f3e6cc]'
                  }`}
                >
                  {active ? 'Comandante Seleccionado' : 'Elegir Comandante'}
                </div>
              </button>
            );
          })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. LORD LEVEL-UP MODAL (Choose 1 of 3 Upgrades)
// ============================================================================

interface LordLevelUpModalProps {
  lordLevel: number;
  choices: LordUpgradeId[];
  ownedUpgrades: Partial<Record<LordUpgradeId, number>>;
  onChoose: (id: LordUpgradeId) => void;
  onClose: () => void;
}

export function LordLevelUpModal({
  lordLevel,
  choices,
  ownedUpgrades,
  onChoose,
  onClose,
}: LordLevelUpModalProps) {
  const branchMeta = (branch: 'command' | 'fortress' | 'hero') => {
    if (branch === 'command') return { label: 'Comandancia', color: '#4ade80' };
    if (branch === 'fortress') return { label: 'Fortaleza', color: '#fb923c' };
    return { label: 'Héroe', color: '#60a5fa' };
  };

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/76 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Nivel del Señor — Elegir Mejora"
    >
      <div className="bastion-panel w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#facc15] flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ascenso del Señor · Nivel {lordLevel}</span>
            </div>
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">
              Elige 1 de 3 Mejoras de Campaña
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Elegir más tarde"
            className="bastion-btn-secondary flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
          {choices.map((id) => {
            const cfg = LORD_UPGRADES[id];
            const meta = branchMeta(cfg.branch);
            const currentStacks = ownedUpgrades[id] ?? 0;
            return (
              <button
                key={id}
                type="button"
                data-lord-choice={id}
                onClick={() => onChoose(id)}
                className="text-left rounded-xl p-4 bg-[#121720] border border-[#d6b370]/32 hover:border-[#facc15] hover:bg-[#19212e] transition-colors cursor-pointer flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: meta.color }}>
                      {meta.label}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#94a3b8]">
                      Nv.{currentStacks}/{cfg.maxStacks}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#fbf5e8] mt-1.5">{cfg.name}</h3>
                  <div className="mt-2 rounded bg-[#0d1117] px-2.5 py-1.5 text-xs font-bold text-[#fde047] border border-[#d6b370]/20">
                    {cfg.shortEffect}
                  </div>
                  <p className="mt-2 text-xs text-[#cbd5e1] leading-relaxed">{cfg.description}</p>
                </div>

                <div className="bastion-btn-primary w-full rounded-lg py-2 text-center text-xs font-bold uppercase tracking-wider">
                  Elegir Mejora
                </div>
              </button>
            );
          })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. DAWN TACTICAL EVENT MODAL (Day 2+ Decision + Dynamic Weather Report)
// ============================================================================

interface DawnEventModalProps {
  night: number;
  gold: number;
  weatherId: WeatherId;
  event: DawnEventConfig;
  onChooseOption: (optionId: string) => void;
}

export function DawnEventModal({ night, gold, weatherId, event, onChooseOption }: DawnEventModalProps) {
  const weather = WEATHERS[weatherId];
  const WeatherIcon =
    weatherId === 'rain'
      ? CloudRain
      : weatherId === 'fog'
        ? Cloud
        : weatherId === 'blood_moon'
          ? Flame
          : Sun;

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Evento al Amanecer: ${event.title}`}
    >
      <div className="bastion-panel w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#f0c76e]">
              Amanecer del Día {night} · {event.tag}
            </div>
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">{event.title}</h2>
          </div>

          <div className="rounded-lg bg-[#0e131b] border border-[#d6b370]/25 px-2.5 py-1 text-right shrink-0">
            <div className="text-[11px] font-bold flex items-center justify-end gap-1" style={{ color: weather.accentColor }}>
              <WeatherIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{weather.name}</span>
            </div>
            <div className="text-[10px] text-[#b8ae9c]">{weather.effectSummary}</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-2.5 sm:px-5 sm:py-4 space-y-2.5">
          <p className="text-xs sm:text-sm text-[#e6dcc8] leading-snug">{event.flavor}</p>

          <div className="space-y-2">
          {event.options.map((opt) => {
            const cantAfford = Boolean(opt.goldCost && gold < opt.goldCost);
            return (
              <button
                key={opt.id}
                type="button"
                data-dawn-option={opt.id}
                disabled={cantAfford}
                onClick={() => onChooseOption(opt.id)}
                className={`w-full text-left rounded-xl p-3.5 border transition-colors flex items-center justify-between gap-3 ${
                  cantAfford
                    ? 'bg-[#11151b] border-white/8 opacity-50 cursor-not-allowed'
                    : 'bg-[#141a24] border-[#d6b370]/35 hover:border-[#facc15] hover:bg-[#1c2432] cursor-pointer'
                }`}
              >
                <div>
                  <div className="text-sm font-bold text-[#fbf5e8] flex items-center gap-2">
                    <Swords className="w-4 h-4 text-[#f0c76e] shrink-0" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </div>
                  <div className="text-xs text-[#fde047] mt-1 font-medium">{opt.effectSummary}</div>
                </div>
                <span className="bastion-btn-primary rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0">
                  {cantAfford ? `Falta Oro (${gold}/${opt.goldCost})` : 'Decidir'}
                </span>
              </button>
            );
          })}
          </div>
        </div>
      </div>
    </div>
  );
}
