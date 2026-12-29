import { useEffect, useRef } from 'react';
import type { MinimapSnapshot } from '../game/types';
import { drawMinimap } from './drawMinimap';

interface MinimapCanvasProps {
  data: MinimapSnapshot | null;
  compact?: boolean;
  onOpen: () => void;
}

export function MinimapCanvas({ data, compact = false, onOpen }: MinimapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !data) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    drawMinimap(ctx, data, canvas.width);
  }, [data]);

  const locKind = data?.locationKind ?? 'main';

  return (
    <button
      type="button"
      data-testid="open-map-btn"
      onClick={(e) => {
        e.currentTarget.blur();
        onOpen();
      }}
      title="Ver el mapa completo"
      aria-label="Ver el mapa completo"
      className="relative flex flex-col items-center pointer-events-auto cursor-pointer"
    >
      <canvas
        ref={canvasRef}
        width={156}
        height={156}
        data-testid="minimap-canvas"
        className={`rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.55)] bg-[#10151c] ${
          compact ? 'w-[84px] h-[84px]' : 'w-[156px] h-[156px]'
        }`}
      />
      {!compact && (
        <div className="mt-1.5 flex items-center gap-1.5 rounded-md bg-[#0e131b]/88 border border-[#d6b370]/24 px-2.5 py-0.5 text-[10px] text-[#e6dcc9] whitespace-nowrap">
        {locKind === 'cave' ? (
          <>
            <span className="text-[#34d399]">Salida</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#facc15]">Cofres</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f87171]">Jefe</span>
          </>
        ) : locKind === 'island' ? (
          <>
            <span className="text-[#2dd4bf]">Cuevas</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f59e0b]">{data?.biomeId === 'crater' ? 'Portal' : 'Barco'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f87171]">Cofre Jefe</span>
          </>
        ) : (
          <>
            <span className="text-[#2dd4bf]">Cuevas</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f59e0b]">{data?.biomeId === 'crater' ? 'Saliente' : 'Muelle'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f87171]">Cofre Jefe</span>
          </>
        )}
        </div>
      )}
    </button>
  );
}
