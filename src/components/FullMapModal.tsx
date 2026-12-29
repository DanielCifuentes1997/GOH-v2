import { Map as MapIcon, X } from 'lucide-react';
import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ViewArea } from '../game/CameraRig';
import type { MinimapSnapshot, Vec2 } from '../game/types';
import { drawMinimap, minimapToWorld } from './drawMinimap';

interface FullMapModalProps {
  data: MinimapSnapshot;
  touchMode: boolean;
  onLook: (point: Vec2 | null, area: ViewArea) => void;
  onClose: () => void;
}

interface MapLayout {
  size: number;
  landscape: boolean;
  area: ViewArea;
}

// El mapa ocupa un lado de la pantalla y el otro queda libre para ver el lugar que se está mirando.
function computeLayout(w: number, h: number): MapLayout {
  const landscape = w >= h;
  const compact = h < 520;
  const chrome = compact ? 62 : 104;
  const size = Math.round(landscape ? Math.min(h - chrome, w * 0.52) : Math.min(w - 24, h * 0.5));
  const area = landscape
    ? { left: 0, top: 0, width: w - size - 40, height: h }
    : { left: 0, top: 0, width: w, height: h - size - chrome };
  return { size, landscape, area };
}

export function FullMapModal({ data, touchMode, onLook, onClose }: FullMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [layout, setLayout] = useState(() => computeLayout(window.innerWidth, window.innerHeight));
  const [target, setTarget] = useState<{ x: number; y: number } | null>(null);
  const { size, landscape, area } = layout;

  useEffect(() => {
    const onResize = () => setLayout(computeLayout(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const release = useCallback(() => {
    setTarget(null);
    onLook(null, area);
  }, [onLook, area]);

  useEffect(() => {
    release();
    window.addEventListener('blur', release);
    return () => window.removeEventListener('blur', release);
  }, [release]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * ratio);
    canvas.height = Math.round(size * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawMinimap(ctx, data, size, true);
  }, [data, size]);

  const look = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(size, e.clientX - rect.left));
    const y = Math.max(0, Math.min(size, e.clientY - rect.top));
    setTarget({ x, y });
    onLook(minimapToWorld(data, size, x, y), area);
  };

  return (
    <div
      data-modal-open="true"
      data-testid="full-map"
      role="dialog"
      aria-label="Mapa completo"
      className={`fixed inset-0 z-40 flex select-none ${landscape ? 'justify-end items-center pr-3' : 'justify-center items-end pb-3'}`}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="goh-panel rounded-xl p-2 text-[#f4eee1] flex flex-col gap-1.5">
        <div className="flex items-center gap-2 px-1">
          <MapIcon className="w-4 h-4 text-[#f0c76e] shrink-0" aria-hidden="true" />
          <span className="font-display text-sm font-bold truncate">{data.locationLabel}</span>
          <button
            type="button"
            data-testid="close-map-btn"
            onClick={onClose}
            aria-label="Cerrar el mapa"
            className="ml-auto goh-btn-secondary rounded-md w-8 h-8 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="relative" style={{ width: size, height: size }}>
          <canvas
            ref={canvasRef}
            data-testid="full-map-canvas"
            className="rounded-lg cursor-crosshair touch-none block"
            style={{ width: size, height: size }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              look(e);
            }}
            onPointerMove={(e) => e.isPrimary && target && look(e)}
            onPointerUp={(e) => e.isPrimary && release()}
            onPointerCancel={(e) => e.isPrimary && release()}
          />
          {target && (
            <div
              className="absolute pointer-events-none rounded-full border-2 border-white shadow-[0_0_0_2px_rgba(11,15,22,0.8)]"
              style={{ width: 26, height: 26, left: target.x - 13, top: target.y - 13 }}
            />
          )}
        </div>
        {(size > 380 || !landscape) && (
          <div className="text-center text-xs text-[#d8cfbd] pb-0.5">
            {target
              ? 'Suelta para volver a tu héroe'
              : `Mantén ${touchMode ? 'el dedo' : 'el clic'} sobre un lugar para verlo`}
          </div>
        )}
      </div>
    </div>
  );
}
