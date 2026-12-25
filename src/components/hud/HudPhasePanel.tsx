import {
  BookOpen,
  CheckCircle2,
  FastForward,
  Flag,
  Moon,
  Music,
  Pause,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getControlKeyLabels } from '../../game/rules';
import type { GameHUDProps } from './hudProps';

type HudPhasePanelProps = Pick<
  GameHUDProps,
  | 'hud'
  | 'touchMode'
  | 'onToggleSpeed'
  | 'onToggleAutoAttack'
  | 'onTogglePause'
  | 'onToggleMute'
  | 'onToggleMusic'
  | 'onOpenCodex'
>;

// Panel superior central: día o noche, velocidad y sonido, oleada que viene, barra del jefe y avisos.
export function HudPhasePanel({
  hud,
  touchMode,
  onToggleSpeed,
  onToggleAutoAttack,
  onTogglePause,
  onToggleMute,
  onToggleMusic,
  onOpenCodex,
}: HudPhasePanelProps) {
  const kl = getControlKeyLabels(hud.controlScheme);
  const fb = hud.finalBattle;
  const targetPct = fb ? Math.max(0, Math.min(100, (fb.targetHp / Math.max(1, fb.targetMaxHp)) * 100)) : 0;
  // Desde que se abre la fortaleza ya no hay límite de días.
  const dayLimit = hud.isInfinite || hud.assault?.open ? '' : `/${hud.totalNights}`;
  const mission = hud.phase === 'day' ? hud.missionOfDay : null;
  const bossPct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));

  return (
    <div className="flex flex-col items-center gap-1.5 sm:gap-2 w-full sm:w-auto max-w-[560px] order-1 sm:order-2">
      <div className="goh-panel-soft pointer-events-auto rounded-xl px-2.5 py-1.5 sm:px-4 sm:py-2 w-full sm:w-auto flex items-center justify-between sm:justify-center gap-2 sm:gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {hud.phase === 'night' && hud.battleAtNight ? (
            <Moon className="w-4 h-4 text-[#93c5fd] shrink-0" aria-hidden="true" />
          ) : (
            <Sun className="w-4 h-4 text-[#facc15] shrink-0" aria-hidden="true" />
          )}
          <span className="font-display text-xs sm:text-base font-bold tracking-wide text-[#fbf5e8] whitespace-nowrap truncate">
            {hud.phase === 'day' ? (
              <>
                DÍA {hud.night}
                {dayLimit}
                {!touchMode && <span className="hidden sm:inline"> — Prepárate</span>}
              </>
            ) : hud.phase === 'dawn' ? (
              `AMANECER ${hud.night}`
            ) : (
              <>
                {fb ? 'BATALLA FINAL' : `BATALLA ${hud.night}${dayLimit}`} · {hud.enemiesRemaining}
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 pl-2 border-l border-white/12 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSpeed();
            }}
            aria-label={`Velocidad ${hud.gameSpeed}x`}
            className={`h-7 sm:h-8 px-1.5 sm:px-2 rounded-md text-xs font-mono-num font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              hud.gameSpeed === 2
                ? 'bg-[#c88d2c] text-[#161108]'
                : 'bg-[#1c232e] text-[#e2d8c5] hover:bg-[#273040]'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
            {hud.gameSpeed}x
          </button>

          {!touchMode && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleAutoAttack();
              }}
              aria-label={hud.autoAttack ? 'Desactivar auto-ataque' : 'Activar auto-ataque'}
              title="Auto-ataque inteligente"
              className={`hidden sm:inline-flex items-center h-8 px-2 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                hud.autoAttack
                  ? 'bg-[#1f4d36] text-[#86efac] border border-[#4ade80]/35'
                  : 'bg-[#1c232e] text-[#94a3b8]'
              }`}
            >
              Auto
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-codex-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCodex();
            }}
            aria-label="Abrir Guía Rápida y Códice (Tecla G)"
            title="Guía Rápida y Códice (Tecla G)"
            className={`rounded-md bg-[#231d14] hover:bg-[#32291c] border border-[#d6b370]/35 text-[#fde68a] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
              touchMode ? 'h-7 w-7' : 'h-7 sm:h-8 px-2'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-[#f0c76e]" aria-hidden="true" />
            {!touchMode && <span className="hidden sm:inline">[G] Guía</span>}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label="Pausar juego"
            className="h-7 w-7 sm:h-8 sm:w-8 rounded-md bg-[#1c232e] hover:bg-[#273040] text-[#e2d8c5] flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="toggle-music-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMusic();
            }}
            aria-label={hud.musicMuted ? 'Activar música' : 'Silenciar música'}
            title={hud.musicMuted ? 'Activar música adaptativa' : 'Silenciar música adaptativa'}
            className={`hidden sm:flex h-8 w-8 rounded-md items-center justify-center cursor-pointer ${
              hud.musicMuted
                ? 'bg-[#2a181b] text-[#f87171]'
                : 'bg-[#1c232e] hover:bg-[#273040] text-[#f0c76e]'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? `Activar sonido (Tecla ${kl.mute})` : `Silenciar sonido (Tecla ${kl.mute})`}
            className="h-7 w-7 sm:h-8 sm:w-8 rounded-md bg-[#1c232e] hover:bg-[#273040] text-[#e2d8c5] flex items-center justify-center cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-3.5 h-3.5 text-[#f87171]" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {mission && (
        <div
          data-testid="mission-of-day"
          data-completed={mission.completed ? 'true' : 'false'}
          className={`goh-panel-soft rounded-md flex items-center gap-1.5 font-semibold max-w-full ${
            touchMode ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-xs'
          } ${mission.completed ? 'text-[#86efac]' : 'text-[#fde68a]'}`}
        >
          {mission.completed ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">
            {mission.completed ? (
              'Misión de hoy cumplida · ya puedes iniciar la batalla'
            ) : (
              <>
                {touchMode ? 'Hoy' : 'Misión de hoy'}: {mission.title}
                {!touchMode && <span className="text-[#cbbfa8]"> · {mission.locationLabel}</span>}
              </>
            )}
          </span>
        </div>
      )}

      {/* Incoming Night Wave Preview — ONLY shown on desktop while in safe village (Tier 0) & no Boss active! */}
      {!touchMode &&
        hud.phase === 'day' &&
        hud.incomingSummary.length > 0 &&
        hud.locationKind === 'main' &&
        hud.dangerZone.tier === 0 &&
        !hud.bossActive && (
          <div className="hidden sm:flex flex-col items-center gap-1">
            <div className="rounded-md bg-[#0e131b]/88 border border-[#d6b370]/22 px-3 py-1 text-[11px] text-[#f3ead8] text-center flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
              <span>
                <span className="text-[#fca5a5] font-semibold">
                  Atacan {hud.battleAtNight ? 'de noche' : 'de día'}:{' '}
                </span>
                {hud.incomingSummary.map((item, idx) => (
                  <span key={item.type}>
                    {idx > 0 && <span aria-hidden="true"> · </span>}
                    <span>{item.name}</span>{' '}
                    <span className="font-mono-num font-bold text-[#fde047]">×{item.count}</span>
                  </span>
                ))}
              </span>
              <span className="text-[#93c5fd] font-semibold">· Cofres en {hud.chestRespawnInDays}d</span>
            </div>

            {hud.adaptationNotice && (
              <div
                data-testid="adaptation-notice"
                className="rounded-md bg-[#3b1510]/92 border border-[#f59e0b]/55 px-3 py-0.5 text-[11px] font-semibold text-[#fde68a] text-center"
              >
                Adaptación (~30%): {hud.adaptationNotice}
              </div>
            )}
          </div>
        )}

      {fb && fb.stage !== 'won' && (
        <div
          data-testid="final-battle-objective"
          data-stage={fb.stage}
          className="goh-panel w-full max-w-[420px] rounded-lg px-3.5 py-1.5"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs">
            <span className="font-bold text-[#fde68a] truncate">{fb.objective}</span>
            {fb.stage !== 'field' && (
              <span className="font-mono-num font-bold text-white shrink-0">
                {fb.targetHp}/{fb.targetMaxHp}
              </span>
            )}
          </div>
          {fb.stage !== 'field' && (
            <div
              className="mt-1 h-2 w-full rounded-sm bg-[#17120a] border border-[#f59e0b]/40 overflow-hidden"
              role="progressbar"
              aria-label={fb.targetName}
              aria-valuenow={Math.round(targetPct)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full bg-[#f59e0b] transition-all duration-150" style={{ width: `${targetPct}%` }} />
            </div>
          )}
        </div>
      )}

      {/* Slim 3-Phase Boss HP Bar (Only shows for Night Boss or Nearby Wild Boss <=28m!) */}
      {hud.bossActive && (
        <div data-testid="boss-hp-bar" className="goh-panel w-full max-w-[420px] rounded-lg px-3.5 py-2">
          <div className="flex items-center justify-between gap-2 text-xs mb-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-display font-bold tracking-wider text-[#fca5a5] truncate">
                {hud.bossName.toUpperCase()}
              </span>
              <span
                data-testid="boss-phase-badge"
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                  hud.bossPhase === 3
                    ? 'bg-[#991b1b] text-[#fef08a] border border-[#f87171]/60'
                    : hud.bossPhase === 2
                      ? 'bg-[#78350f] text-[#fde68a] border border-[#f59e0b]/50'
                      : 'bg-[#29171a] text-[#fca5a5] border border-[#ef4444]/35'
                }`}
              >
                F{hud.bossPhase}/3{hud.bossPhase === 3 ? ' · FURIA' : ''}
              </span>
            </div>
            <span className="font-mono-num font-bold text-white shrink-0">
              {hud.bossHp}/{hud.bossMaxHp}
            </span>
          </div>
          <div className="relative h-2.5 w-full rounded-sm bg-[#160b0d] border border-[#ef4444]/40 overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${
                hud.bossPhase === 3 ? 'bg-[#ef4444]' : hud.bossPhase === 2 ? 'bg-[#ea580c]' : 'bg-[#dc2626]'
              }`}
              style={{ width: `${bossPct}%` }}
            />
            <div className="absolute inset-y-0 left-[33.3%] w-px bg-black/75 pointer-events-none" />
            <div className="absolute inset-y-0 left-[66.6%] w-px bg-black/75 pointer-events-none" />
          </div>
        </div>
      )}

      {/* Compact Single-Line Transient Notification (suppressed during boss fights unless boss-phase!) */}
      {hud.bannerMessage &&
        (!hud.bossActive || fb || /FASE|JEFE/i.test(hud.bannerMessage)) && (
          <div
            className={`goh-panel-soft rounded-md font-semibold text-[#f7e5b7] tracking-wide text-center ${
              touchMode
                ? 'px-2.5 py-0.5 text-[10px] max-w-[300px] truncate'
                : 'px-3.5 py-1 text-[11px]'
            }`}
          >
            {hud.bannerMessage}
          </div>
        )}
    </div>
  );
}
