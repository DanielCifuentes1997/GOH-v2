import { Castle, Check, Coins, RotateCcw, X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { GameHUDProps } from './hudProps';

type WallPanelProps = Pick<GameHUDProps, 'hud' | 'touchMode' | 'onToggleWallMode' | 'onConfirmWall' | 'onResetWall'> & {
  onViewArea: GameHUDProps['onWallViewArea'];
};

// Panel del modo muralla: instrucciones, tramos usados contra el tope, saldo, costo y botones.
export function WallPanel({ hud, touchMode, onToggleWallMode, onConfirmWall, onResetWall, onViewArea }: WallPanelProps) {
  const draft = hud.wallDraft;
  const panelRef = useRef<HTMLDivElement | null>(null);
  const open = draft !== null;

  // La cámara centra la vista en lo que el panel deja libre.
  useLayoutEffect(() => {
    if (!open) return;
    const report = () => {
      const rect = panelRef.current?.getBoundingClientRect();
      if (!rect) return;
      const top = touchMode ? rect.bottom : 0;
      const bottom = touchMode ? window.innerHeight : rect.top;
      onViewArea({ left: 0, top, width: window.innerWidth, height: bottom - top });
    };
    report();
    window.addEventListener('resize', report);
    return () => window.removeEventListener('resize', report);
  }, [open, touchMode, onViewArea]);

  if (!draft) return null;

  const instructions =
    draft.stage === 'gate'
      ? 'Toca o haz clic donde irá la puerta.'
      : draft.closed
        ? 'Muralla cerrada. Revisa el costo y confirma.'
        : 'Arrastra o haz clic alrededor del castillo hasta volver a la puerta.';
  const showReason = draft.stage === 'path' && draft.segments > 2 && draft.reason && (draft.closed || draft.segments > draft.cap);
  const canConfirm = draft.valid && draft.canAfford;

  const button = `rounded-lg text-xs flex items-center gap-1.5 border cursor-pointer ${touchMode ? 'px-2.5 h-8' : 'px-3 py-1.5'}`;
  const stats = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span className="flex items-center gap-1">
        <Coins className="w-3.5 h-3.5 text-[#facc15]" aria-hidden="true" />
        <span className="font-mono-num font-bold text-[#fde047]">{hud.gold}g</span>
      </span>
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
  );
  const actions = (
    <div className={`flex items-center gap-2 ${touchMode ? 'ml-auto' : ''}`}>
      <button
        type="button"
        data-testid="wall-confirm-btn"
        disabled={!canConfirm}
        onClick={onConfirmWall}
        className={`${button} font-bold ${
          canConfirm
            ? 'bg-[#065f46] border-[#34d399] text-[#ecfdf5]'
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
        className={`${button} goh-btn-secondary font-semibold`}
      >
        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Rehacer</span>
      </button>
      <button
        type="button"
        data-testid="wall-cancel-btn"
        onClick={onToggleWallMode}
        className={`${button} ml-auto font-semibold border-[#f87171]/50 bg-[#3f1515]/80 text-[#fecaca]`}
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Cancelar</span>
      </button>
    </div>
  );

  // En el celular va en una franja delgada para dejar libre el terreno.
  if (touchMode) {
    return (
      <div
        ref={panelRef}
        data-testid="wall-panel"
        className="fixed left-1/2 -translate-x-1/2 top-2 z-30 pointer-events-auto w-[min(800px,96vw)]"
      >
        <div className="goh-panel rounded-xl px-3 py-1.5 text-[#f4eee1] flex flex-wrap items-center gap-x-3 gap-y-1">
          {stats}
          {actions}
          <span className={`w-full text-[11px] ${showReason ? 'text-[#fcd34d]' : 'text-[#b8ae9c]'}`}>
            {showReason ? draft.reason : `${instructions} Dos dedos para acercar.`}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={panelRef}
      data-testid="wall-panel"
      className="fixed left-1/2 -translate-x-1/2 bottom-4 z-30 pointer-events-auto w-[min(560px,94vw)]"
    >
      <div className="goh-panel rounded-xl px-3.5 py-2.5 text-[#f4eee1] flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Castle className="w-4 h-4 text-[#f0c76e] shrink-0" aria-hidden="true" />
          <span className="font-display text-sm font-bold">{draft.rebuilding ? 'Reorganizar muralla' : 'Construir muralla'}</span>
          <span className="ml-auto text-[11px] text-[#b8ae9c]">{instructions}</span>
        </div>
        {stats}
        {showReason && <div className="text-[11px] text-[#fcd34d]">{draft.reason}</div>}
        {actions}
        <div className="text-[11px] text-[#b8ae9c] text-center">
          Flechas: mover la vista · Rueda: acercar · Clic derecho: girar
        </div>
      </div>
    </div>
  );
}
