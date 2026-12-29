import { BookOpen, Eye, FastForward, Moon, Mountain, Pause, Sun } from 'lucide-react';
import { getControlKeyLabels } from '../../game/rules';
import type { GameHUDProps } from './hudProps';

type HudPhasePanelProps = Pick<GameHUDProps, 'hud' | 'touchMode' | 'onToggleSpeed' | 'onToggleView' | 'onTogglePause' | 'onOpenCodex'>;

// Panel superior central: el día o la batalla, la barra del jefe o del asedio y un solo aviso a la vez.
export function HudPhasePanel({ hud, touchMode, onToggleSpeed, onToggleView, onTogglePause, onOpenCodex }: HudPhasePanelProps) {
  const fb = hud.finalBattle;
  const kl = getControlKeyLabels(hud.controlScheme);
  // Desde que se abre la fortaleza ya no hay límite de días.
  const dayLimit = hud.isInfinite || hud.assault?.open ? '' : ` de ${hud.totalNights}`;
  const buttonClass = `${touchMode ? 'h-7 min-w-7' : 'h-8 min-w-8'} rounded-md bg-[#1c232e] hover:bg-[#273040] text-[#e2d8c5] flex items-center justify-center gap-1 px-1.5 cursor-pointer`;
  // Con un jefe en pantalla solo se muestran los avisos sobre él.
  const banner = !hud.bossActive || fb || /FASE|JEFE/i.test(hud.bannerMessage ?? '') ? hud.bannerMessage : null;

  return (
    <div className="flex flex-col items-center gap-2 min-w-0 max-w-[460px]">
      <div className={`goh-panel-soft pointer-events-auto rounded-xl flex items-center gap-3 ${touchMode ? 'px-2 py-1' : 'pl-5 pr-2 py-1.5'}`}>
        <span
          data-testid="day-label"
          className={`font-display font-bold tracking-wide text-[#fbf5e8] whitespace-nowrap flex items-center gap-2 ${touchMode ? 'text-xs' : 'text-base'}`}
        >
          {hud.phase === 'night' && hud.battleAtNight ? (
            <Moon className="w-4 h-4 text-[#93c5fd] shrink-0" aria-hidden="true" />
          ) : (
            <Sun className="w-4 h-4 text-[#facc15] shrink-0" aria-hidden="true" />
          )}
          {hud.phase === 'day'
            ? `Día ${hud.night}${dayLimit}`
            : hud.phase === 'dawn'
              ? 'Amanece'
              : `${fb ? 'Batalla final' : `Batalla ${hud.night}${dayLimit}`} · quedan ${hud.enemiesRemaining}`}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            tabIndex={-1}
            data-testid="view-btn"
            data-close={hud.view.close ? 'true' : 'false'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleView();
            }}
            aria-label={hud.view.close ? 'Volver a la vista de arriba' : 'Ver de cerca, detrás del héroe o por sus ojos'}
            title={`${hud.view.close ? 'Volver a la vista de arriba' : 'Ver de cerca'} [${kl.view}]`}
            className={`${buttonClass} text-xs font-semibold whitespace-nowrap ${hud.view.close ? 'text-[#fde047]' : ''}`}
          >
            {hud.view.close ? <Mountain className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
            {touchMode ? null : `${hud.view.close ? 'Desde arriba' : 'De cerca'} [${kl.view}]`}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSpeed();
            }}
            aria-label={`Velocidad ${hud.gameSpeed}x`}
            title={`Velocidad del juego [${kl.speed}]`}
            className={`${buttonClass} font-mono-num text-xs font-bold ${hud.gameSpeed === 2 ? 'text-[#fde047]' : ''}`}
          >
            <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
            {hud.gameSpeed}x{!touchMode && hud.view.active ? ` [${kl.speed}]` : ''}
          </button>
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-codex-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCodex();
            }}
            aria-label="Abrir la guía (tecla G)"
            title="Guía [G]"
            className={buttonClass}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label="Pausar juego"
            title="Pausa, sonido y opciones [Esc]"
            className={buttonClass}
          >
            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!touchMode && hud.view.active && !hud.view.mouseReleased && (
        <p data-testid="alt-hint" className="goh-panel-soft rounded-md px-2.5 py-1 text-[11px] text-[#d6cbb8] whitespace-nowrap">
          Mantén <span className="font-mono-num font-bold text-[#f0c76e]">Alt</span> para tocar los botones con el ratón
        </p>
      )}

      {fb && fb.stage !== 'won' && (
        <div data-testid="final-battle-objective" data-stage={fb.stage} className="goh-panel w-full rounded-lg px-3.5 py-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#fde68a] truncate">{fb.objective}</span>
            {fb.stage !== 'field' && (
              <span className="font-mono-num font-bold text-white shrink-0">
                {fb.targetHp}/{fb.targetMaxHp}
              </span>
            )}
          </div>
          {fb.stage !== 'field' && <TargetBar label={fb.targetName} value={fb.targetHp} max={fb.targetMaxHp} color="bg-[#f59e0b]" />}
        </div>
      )}

      {hud.bossActive && (
        <div data-testid="boss-hp-bar" className="goh-panel w-full rounded-lg px-3.5 py-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-display font-bold text-[#fca5a5] truncate">{hud.bossName}</span>
            <span data-testid="boss-phase-badge" className="shrink-0 text-[11px] font-bold text-[#fde68a]">
              {hud.bossPhase === 3 ? 'Furia · ' : ''}Fase {hud.bossPhase} de 3
            </span>
          </div>
          <div className="relative">
            <TargetBar
              label={hud.bossName}
              value={hud.bossHp}
              max={hud.bossMaxHp}
              color={hud.bossPhase === 3 ? 'bg-[#ef4444]' : hud.bossPhase === 2 ? 'bg-[#ea580c]' : 'bg-[#dc2626]'}
            />
            <div className="absolute inset-y-0 left-[33.3%] w-px bg-black/75" />
            <div className="absolute inset-y-0 left-[66.6%] w-px bg-black/75" />
          </div>
        </div>
      )}

      {banner && (
        <div
          data-testid="hud-banner"
          role="status"
          className={`goh-panel-soft rounded-lg font-semibold text-[#f7e5b7] text-center text-balance leading-snug ${
            touchMode ? 'px-2.5 py-1 text-[10px] line-clamp-2' : 'px-3.5 py-1.5 text-xs'
          }`}
        >
          {banner}
        </div>
      )}
    </div>
  );
}

function TargetBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div
      className="mt-1 h-2 w-full rounded-sm bg-[#17120a] border border-white/15 overflow-hidden"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={`h-full transition-all duration-150 ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
