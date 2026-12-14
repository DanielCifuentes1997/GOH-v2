import { ArrowUpCircle, Castle, Hammer, PencilRuler, X } from 'lucide-react';
import type { GameHUDProps } from './hudProps';

type WallMenuProps = Pick<
  GameHUDProps,
  'hud' | 'touchMode' | 'onRepairWall' | 'onUpgradeWall' | 'onReorganizeWall' | 'onCloseWallMenu'
>;

// Menú de la muralla: reparar, subir de nivel y reorganizar se hacen desde aquí.
export function WallMenu({ hud, touchMode, onRepairWall, onUpgradeWall, onReorganizeWall, onCloseWallMenu }: WallMenuProps) {
  const wall = hud.wall;
  if (!wall.menuOpen) return null;

  const isDay = hud.phase === 'day';
  const canRepair = isDay && wall.repairCost > 0 && hud.gold > 0;
  const canUpgrade = isDay && wall.upgradeCost !== null && hud.gold >= wall.upgradeCost;
  const canReorganize = isDay && wall.repairCost === 0;
  const status =
    wall.destroyedSegments + wall.damagedSegments === 0
      ? 'Sin daños'
      : [
          wall.destroyedSegments > 0 ? `${wall.destroyedSegments} caídos` : null,
          wall.damagedSegments > 0 ? `${wall.damagedSegments} dañados` : null,
        ]
          .filter(Boolean)
          .join(' · ');

  const buttonClass = (enabled: boolean, primary = false) =>
    `rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap flex items-center gap-1.5 border ${
      enabled
        ? primary
          ? 'goh-btn-primary cursor-pointer'
          : 'goh-btn-secondary cursor-pointer'
        : 'bg-[#1c222b] text-[#7c8594] border-white/10 cursor-not-allowed'
    }`;

  return (
    <div
      data-testid="wall-menu"
      className={`fixed left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[min(560px,94vw)] ${touchMode ? 'top-16' : 'bottom-24'}`}
    >
      <div className="goh-panel rounded-xl text-[#f4eee1] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#fbf5e8] flex items-center gap-2">
              <Castle className="w-4 h-4 text-[#f0c76e]" aria-hidden="true" />
              Muralla (Nivel {wall.level}/3)
            </h3>
            <p className="text-[11px] text-[#b8ae9c]">
              {wall.segments} tramos · Vida por tramo {wall.segmentMaxHp} · {status}
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseWallMenu}
            aria-label="Cerrar menú de la muralla"
            className="goh-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3.5 py-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="wall-repair-btn"
              disabled={!canRepair}
              onClick={onRepairWall}
              className={buttonClass(canRepair, true)}
            >
              <Hammer className="w-3.5 h-3.5" aria-hidden="true" />
              {wall.repairCost > 0 ? `Reparar · ${wall.repairCost} Oro` : 'Sin daños'}
            </button>

            {wall.level >= 3 ? (
              <span className="text-xs text-[#86efac] font-semibold">Nivel máximo</span>
            ) : (
              <button
                type="button"
                data-testid="wall-upgrade-btn"
                disabled={!canUpgrade}
                onClick={onUpgradeWall}
                className={buttonClass(canUpgrade)}
              >
                <ArrowUpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                {wall.upgradeCost === null
                  ? `Subir nivel: requiere castillo nivel ${wall.nextLevelCastleRequired}`
                  : `Subir a nivel ${wall.level + 1} · ${wall.upgradeCost} Oro`}
              </button>
            )}

            <button
              type="button"
              data-testid="wall-reorganize-btn"
              disabled={!canReorganize}
              onClick={onReorganizeWall}
              className={buttonClass(canReorganize)}
            >
              <PencilRuler className="w-3.5 h-3.5" aria-hidden="true" />
              Reorganizar
            </button>
          </div>

          {!isDay && <div className="text-[11px] text-[#fcd34d]">De noche no se puede reparar, mejorar ni reorganizar.</div>}
          {isDay && wall.repairCost > 0 && (
            <div className="text-[11px] text-[#b8ae9c]">Repara la muralla para poder reorganizarla.</div>
          )}
        </div>
      </div>
    </div>
  );
}
