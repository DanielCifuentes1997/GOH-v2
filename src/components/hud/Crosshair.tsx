import type { HudSnapshot } from '../../game/types';

// Mira de la vista cercana y aviso cuando el ratón quedó suelto.
export function Crosshair({ hud }: { hud: HudSnapshot }) {
  if (!hud.view.active || hud.screen !== 'playing' || hud.selectedFoundation) return null;
  return (
    <>
      <div
        data-testid="crosshair"
        aria-hidden="true"
        className="fixed left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/70 bg-white"
      />
      {hud.view.mouseReleased && (
        <p
          data-testid="mouse-released"
          role="status"
          className="goh-panel-soft fixed left-1/2 top-[56%] -translate-x-1/2 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-[#fbf5e8] whitespace-nowrap"
        >
          Haz clic en el juego para mirar con el ratón
        </p>
      )}
    </>
  );
}
