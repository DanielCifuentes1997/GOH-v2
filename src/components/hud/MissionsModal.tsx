import { CheckCircle2, Flag, Lock, X } from 'lucide-react';
import { BUILDINGS } from '../../game/config';
import { getControlKeyLabels } from '../../game/rules';
import type { MissionProgressItem } from '../../game/types';
import type { GameHUDProps } from './hudProps';
import { MissionSteps } from './MissionCard';

type MissionsModalProps = Pick<GameHUDProps, 'hud'> & { onClose: () => void };

// Ventana de misiones: la de hoy primero, con sus pasos y premio, y debajo las demás del reino.
export function MissionsModal({ hud, onClose }: MissionsModalProps) {
  const kl = getControlKeyLabels(hud.controlScheme);
  const today = hud.missionOfDay;
  const others = hud.missions.filter((m) => m.id !== today?.id);
  const completed = hud.missions.filter((m) => m.completed).length;

  return (
    <div
      data-modal-open="true"
      data-testid="missions-modal"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Misiones"
    >
      <div className="goh-panel w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">Misiones [{kl.missions}]</h2>
            <p className="text-[11px] text-[#b8ae9c] truncate">
              {hud.biomeName} · {completed} de {hud.missions.length} cumplidas · Cofres nuevos en {hud.chestRespawnInDays} día(s)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar misiones"
            className="goh-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4 space-y-4">
          {today && (
            <section className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-[#f0c76e]">{today.completed ? 'Misión de hoy, cumplida' : 'Misión de hoy'}</div>
                  <h3 className="font-display text-lg font-bold text-[#fbf5e8]">{today.title}</h3>
                </div>
                <MissionReward mission={today} />
              </div>
              <p className="text-sm text-[#d6cbb8] leading-relaxed">{today.description}</p>
              <MissionSteps steps={today.steps} />
              <p className="text-xs text-[#b8ae9c]">
                {today.completed
                  ? `Prepara la defensa y pulsa Batalla [${kl.night}] cuando estés listo.`
                  : 'La batalla de hoy empieza cuando la cumplas. El mapa marca el lugar. Si algo sale mal, puedes repetir el día desde la pausa.'}
              </p>
            </section>
          )}

          <section>
            {today && <h3 className="text-xs font-bold text-[#cbbfa8] mb-1">Todas las del reino</h3>}
            <ul className="divide-y divide-white/10">
              {others.map((m) => (
                <li key={m.id} data-mission-id={m.id} className="py-2.5 flex items-start gap-2.5">
                  {m.completed ? (
                    <CheckCircle2 className="w-4 h-4 mt-0.5 text-[#4ade80] shrink-0" aria-hidden="true" />
                  ) : m.unlocked ? (
                    <Flag className="w-4 h-4 mt-0.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4 mt-0.5 text-[#94a3b8] shrink-0" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className={`text-sm font-semibold ${m.unlocked || m.completed ? 'text-[#fbf5e8]' : 'text-[#b8ae9c]'}`}>
                        {m.title}
                      </span>
                      <span className="text-xs text-[#b8ae9c] shrink-0">
                        {m.completed ? 'Cumplida' : hud.isInfinite && m.unlocked ? 'Abierta' : `Día ${m.unlockNight}`}
                      </span>
                    </div>
                    {m.unlocked && !m.completed && (
                      <>
                        <MissionSteps steps={m.steps} muted />
                        <MissionReward mission={m} />
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function MissionReward({ mission }: { mission: MissionProgressItem }) {
  return (
    <div className="shrink-0 font-mono-num text-xs font-bold text-[#fde047]">
      +{mission.rewardGold} oro
      {mission.rewardBuilding && (
        <span className="text-[#93c5fd]"> · {BUILDINGS[mission.rewardBuilding].name}</span>
      )}
    </div>
  );
}
