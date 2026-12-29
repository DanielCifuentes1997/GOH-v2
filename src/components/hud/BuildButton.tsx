import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Castle, Hammer, SquareDashed } from 'lucide-react';
import { getControlKeyLabels } from '../../game/rules';
import type { GameHUDProps } from './hudProps';

type BuildButtonProps = Pick<GameHUDProps, 'hud' | 'touchMode' | 'onTogglePlacementMode' | 'onWallButton'>;

// Un solo botón para construir: abre las opciones de cimiento y muralla. Mientras se coloca algo, sirve para cancelar.
export function BuildButton({ hud, touchMode, onTogglePlacementMode, onWallButton }: BuildButtonProps) {
  const kl = getControlKeyLabels(hud.controlScheme);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // Alt solo muestra el cursor en la vista cercana, no cierra el menú.
    const onKey = (e: KeyboardEvent) => {
      if (!e.code.startsWith('Alt')) setOpen(false);
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (hud.phase !== 'day' || hud.locationKind !== 'main') return null;

  const choose = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <div ref={rootRef} className="relative pointer-events-auto">
      {open && !hud.placingFoundation && (
        <div
          data-testid="build-options"
          data-modal-open="true"
          role="menu"
          aria-label="Construir"
          style={{ backgroundColor: '#12161c' }}
          className="goh-panel absolute z-10 bottom-full left-1/2 -translate-x-1/2 mb-2 w-[230px] rounded-xl p-1.5 space-y-1"
        >
          <BuildOption
            testId="place-foundation-btn"
            icon={<SquareDashed className="w-4 h-4 text-[#f0c76e]" aria-hidden="true" />}
            title="Cimiento"
            detail="Base para granjas, torres y cuarteles"
            extra={`${hud.foundationCost} oro`}
            keyHint={touchMode ? undefined : kl.foundation}
            onClick={() => choose(onTogglePlacementMode)}
          />
          <BuildOption
            testId="wall-mode-btn"
            icon={<Castle className="w-4 h-4 text-[#f0c76e]" aria-hidden="true" />}
            title="Muralla"
            detail={hud.wall.exists ? 'Reparar, mejorar y poner torreones' : 'Dibújala alrededor del castillo'}
            extra={hud.wall.repairCost > 0 ? 'Dañada' : undefined}
            keyHint={touchMode ? undefined : kl.wallButton}
            onClick={() => choose(onWallButton)}
          />
        </div>
      )}
      <button
        type="button"
        tabIndex={-1}
        data-testid="build-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.currentTarget.blur();
          if (hud.placingFoundation) onTogglePlacementMode();
          else setOpen((prev) => !prev);
        }}
        className={`rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap border text-[#f3e6cc] ${
          touchMode ? 'h-9 px-2.5 text-[11px] bg-[#151c26]/92' : 'px-2.5 py-2 text-xs bg-[#1a212b] hover:bg-[#242e3d]'
        } ${open || hud.placingFoundation ? 'border-[#f0c76e]' : 'border-[#d6b370]/30'}`}
      >
        <Hammer className="w-3.5 h-3.5 text-[#f0c76e]" aria-hidden="true" />
        <span>{hud.placingFoundation ? 'Cancelar' : 'Construir'}</span>
        {!hud.placingFoundation && hud.wall.repairCost > 0 && (
          <span className="w-1.5 h-1.5 rounded-full bg-[#fbbf24]" title="La muralla está dañada" />
        )}
      </button>
    </div>
  );
}

interface BuildOptionProps {
  testId: string;
  icon: ReactNode;
  title: string;
  detail: string;
  extra?: string;
  keyHint?: string;
  onClick: () => void;
}

function BuildOption({ testId, icon, title, detail, extra, keyHint, onClick }: BuildOptionProps) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      data-testid={testId}
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      className="w-full rounded-lg px-2.5 py-2 flex items-start gap-2 text-left hover:bg-[#273040] cursor-pointer"
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2 text-xs font-bold text-[#fbf5e8]">
          <span>
            {title}
            {keyHint && <span className="font-mono-num text-[10px] text-[#f0c76e]"> [{keyHint}]</span>}
          </span>
          {extra && <span className="font-mono-num text-[11px] text-[#fde047]">{extra}</span>}
        </span>
        <span className="block text-[11px] leading-snug text-[#b8ae9c]">{detail}</span>
      </span>
    </button>
  );
}
