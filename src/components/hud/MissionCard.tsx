import { CheckCircle2, Circle, Flag } from 'lucide-react';
import { getControlKeyLabels } from '../../game/rules';
import type { MissionStep } from '../../game/types';
import type { GameHUDProps } from './hudProps';

type MissionCardProps = Pick<GameHUDProps, 'hud' | 'touchMode' | 'onOpenMissions'>;

export function MissionSteps({ steps, muted }: { steps: MissionStep[]; muted?: boolean }) {
  return (
    <ul className="space-y-1">
      {steps.map((step) => (
        <li
          key={step.text}
          data-step-done={step.done ? 'true' : 'false'}
          className={`flex items-start gap-1.5 text-xs leading-snug ${
            step.done ? 'text-[#86efac]' : muted ? 'text-[#94a3b8]' : 'text-[#f3ead8]'
          }`}
        >
          {step.done ? (
            <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <Circle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#94a3b8]" aria-hidden="true" />
          )}
          <span>{step.text}</span>
        </li>
      ))}
    </ul>
  );
}

// Tarjeta de la misión de hoy con sus pasos. En táctil queda en una línea que abre la ventana de misiones.
export function MissionCard({ hud, touchMode, onOpenMissions }: MissionCardProps) {
  const kl = getControlKeyLabels(hud.controlScheme);
  if (hud.phase !== 'day') return null;
  const mission = hud.missionOfDay;
  const assaultOpen = !!hud.assault?.open;
  const done = mission?.completed ?? false;
  const next = mission?.steps.find((s) => !s.done);

  if (touchMode) {
    return (
      <button
        type="button"
        data-testid="mission-of-day"
        data-completed={done ? 'true' : 'false'}
        onClick={onOpenMissions}
        aria-label="Ver misiones"
        className="goh-panel-soft pointer-events-auto rounded-lg px-2.5 py-1.5 max-w-full flex items-center gap-1.5 text-[11px] font-semibold text-[#f3ead8] cursor-pointer"
      >
        {done ? (
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#4ade80]" aria-hidden="true" />
        ) : (
          <Flag className="w-3.5 h-3.5 shrink-0 text-[#f0c76e]" aria-hidden="true" />
        )}
        <span className="truncate">{next?.text ?? (done ? 'Misión cumplida' : assaultOpen ? 'Ataca la fortaleza' : 'Misiones')}</span>
      </button>
    );
  }

  return (
    <div
      data-testid="mission-of-day"
      data-completed={done ? 'true' : 'false'}
      className="goh-panel-soft pointer-events-auto rounded-xl w-[256px] px-4 py-3 space-y-2"
    >
      {mission ? (
        <>
          <div>
            <div className="text-[11px] text-[#cbbfa8]">{done ? 'Misión cumplida' : 'Misión de hoy'}</div>
            <h2 className="font-display text-sm font-bold leading-snug text-[#fbf5e8]">{mission.title}</h2>
          </div>
          {done ? (
            <p className="text-xs text-[#86efac]">Ya puedes iniciar la batalla.</p>
          ) : (
            <MissionSteps steps={mission.steps} />
          )}
        </>
      ) : assaultOpen ? (
        <div>
          <div className="text-[11px] text-[#cbbfa8]">Objetivo</div>
          <h2 className="font-display text-sm font-bold leading-snug text-[#fbf5e8]">Ataca la {hud.assault?.fortressName}</h2>
        </div>
      ) : null}
      <button
        type="button"
        tabIndex={-1}
        data-testid="missions-btn"
        onClick={(e) => {
          e.currentTarget.blur();
          onOpenMissions();
        }}
        className="flex items-center gap-1.5 text-xs font-semibold text-[#d6cbb8] hover:text-white cursor-pointer"
      >
        <kbd className="rounded border border-[#d6b370]/50 px-1.5 py-0.5 font-sans text-[11px] font-bold text-[#f0c76e]">
          {kl.missions}
        </kbd>
        <span>Ver misiones</span>
      </button>
    </div>
  );
}
