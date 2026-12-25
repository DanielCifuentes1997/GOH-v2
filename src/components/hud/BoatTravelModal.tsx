import {
  Anchor,
  Wind,
  X,
} from 'lucide-react';
import type { GameHUDProps } from './hudProps';

type BoatTravelModalProps = Pick<GameHUDProps, 'hud' | 'onSailTo' | 'onCloseBoatMenu'>;

// Ventana del barco (o del planeador y el portal en el Cráter): destinos disponibles y bloqueados por noche.
export function BoatTravelModal({ hud, onSailTo, onCloseBoatMenu }: BoatTravelModalProps) {
  const glide = hud.travelMode === 'glide';
  const title = !glide
    ? 'Puerto del Alba — Barco'
    : hud.locationKind === 'island'
      ? 'Portal del Culto'
      : 'Saliente del Planeador';
  const goLabel = !glide ? 'Zarpar' : hud.locationKind === 'island' ? 'Cruzar' : 'Planear';
  const Icon = glide ? Wind : Anchor;
  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={glide ? 'Viaje en Planeador' : 'Viaje en Barco'}
    >
      <div className="goh-panel w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="flex items-center gap-2 min-w-0">
            <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-[#f0c76e] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#fbf5e8] truncate">
                {title}
              </h2>
              <p className="text-[11px] text-[#b8ae9c] truncate">
                Viajan contigo: <span className="font-bold text-[#93c5fd]">{hud.squadCount} tropas</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseBoatMenu}
            aria-label={glide ? 'Cerrar menú del viaje' : 'Cerrar menú del barco'}
            className="goh-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4 space-y-2">
          {hud.boatOptions.map((opt) => {
            const isCurrent = opt.isHome
              ? hud.locationKind === 'main'
              : hud.locationKind === 'island' && hud.locationLabel === opt.name;
            return (
              <div
                key={opt.id}
                className="rounded-lg bg-[#12161d] border border-[#d6b370]/26 p-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-[#fbf5e8] flex items-center gap-2">
                    <span>{opt.name}</span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#1d2430] text-[#f0c76e]">
                      {opt.difficultyLabel}
                    </span>
                  </div>
                  <div className="text-xs text-[#b8ae9c] mt-0.5">
                    {!opt.unlocked ? `Se desbloquea en la Noche ${opt.unlockNight}` : opt.description}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!opt.unlocked || isCurrent}
                  onClick={() => onSailTo(opt.id)}
                  className={`rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
                    isCurrent
                      ? 'bg-[#1b222c] text-[#86efac] border border-[#4ade80]/30 cursor-default'
                      : opt.unlocked
                        ? 'goh-btn-primary'
                        : 'bg-[#1a1f28] text-[#64748b] cursor-not-allowed'
                  }`}
                >
                  {isCurrent ? 'Aquí' : opt.unlocked ? goLabel : `Noche ${opt.unlockNight}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
