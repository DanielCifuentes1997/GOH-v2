import { Castle, Check, RotateCcw, X } from 'lucide-react';
import type { GameHUDProps } from './hudProps';

type WallPanelProps = Pick<GameHUDProps, 'hud' | 'touchMode' | 'onToggleWallMode' | 'onConfirmWall' | 'onResetWall'>;

// Panel del modo muralla: instrucciones, tramos usados contra el tope, saldo, costo y botones.
export function WallPanel({ hud, touchMode, onToggleWallMode, onConfirmWall, onResetWall }: WallPanelProps) {
  const draft = hud.wallDraft;
  if (!draft) return null;

  const instructions =
    draft.stage === 'gate'
      ? 'Toca o haz clic donde irá la puerta.'
      : draft.closed
        ? 'Muralla cerrada. Revisa el costo y confirma.'
        : 'Arrastra o haz clic alrededor del castillo hasta volver a la puerta.';
  const showReason = draft.stage === 'path' && draft.segments > 2 && draft.reason && (draft.closed || draft.segments > draft.cap);
  const canConfirm = draft.valid && draft.canAfford;

  return (
    <div
      data-testid="wall-panel"
      className={`fixed left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[min(520px,94vw)] ${touchMode ? 'top-16' : 'bottom-28'}`}
    >
      <div className="goh-panel rounded-xl px-3.5 py-2.5 text-[#f4eee1] flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Castle className="w-4 h-4 text-[#f0c76e] shrink-0" aria-hidden="true" />
          <span className="font-display text-sm font-bold">{draft.rebuilding ? 'Reorganizar muralla' : 'Construir muralla'}</span>
          <span className="ml-auto text-[11px] text-[#b8ae9c]">{instructions}</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span>
            Tramos:{' '}
            <span data-testid="wall-segments" className={`font-mono-num font-bold ${draft.segments > draft.cap ? 'text-[#fca5a5]' : 'text-[#fde68a]'}`}>
              {draft.segments}/{draft.cap}
            </span>
          </span>
          <span>
            Saldo: <span className="font-mono-num font-bold text-[#93c5fd]">{draft.ownedSegments}</span>
          </span>
          <span>
            Costo:{' '}
            <span data-testid="wall-cost" className={`font-mono-num font-bold ${draft.canAfford ? 'text-[#fde047]' : 'text-[#fca5a5]'}`}>
              {draft.cost}g
            </span>
          </span>
        </div>

        {showReason && <div className="text-[11px] text-[#fcd34d]">{draft.reason}</div>}

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="wall-confirm-btn"
            disabled={!canConfirm}
            onClick={onConfirmWall}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 border ${
              canConfirm
                ? 'bg-[#065f46] border-[#34d399] text-[#ecfdf5] cursor-pointer'
                : 'bg-[#11151b] border-white/10 text-[#64748b] cursor-not-allowed'
            }`}
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Confirmar</span>
          </button>
          <button
            type="button"
            data-testid="wall-reset-btn"
            onClick={onResetWall}
            className="goh-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Rehacer</span>
          </button>
          <button
            type="button"
            data-testid="wall-cancel-btn"
            onClick={onToggleWallMode}
            className="ml-auto rounded-lg px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 border border-[#f87171]/50 bg-[#3f1515]/80 text-[#fecaca] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cancelar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
