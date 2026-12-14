import { useState } from 'react';
import { ArrowUpCircle, Castle, Crosshair, Hammer, PencilRuler, Plus, X } from 'lucide-react';
import type { GameHUDProps } from './hudProps';

type WallMenuProps = Pick<
  GameHUDProps,
  | 'hud'
  | 'touchMode'
  | 'onRepairWall'
  | 'onUpgradeWall'
  | 'onReorganizeWall'
  | 'onCloseWallMenu'
  | 'onBuyTurret'
  | 'onToggleTurretPlacing'
  | 'onSetTurretWeapon'
  | 'onUpgradeTurret'
>;

// Menú de la muralla: reparar, subir de nivel y reorganizar se hacen desde aquí.
export function WallMenu({
  hud,
  touchMode,
  onRepairWall,
  onUpgradeWall,
  onReorganizeWall,
  onCloseWallMenu,
  onBuyTurret,
  onToggleTurretPlacing,
  onSetTurretWeapon,
  onUpgradeTurret,
}: WallMenuProps) {
  const [changingTurret, setChangingTurret] = useState<number | null>(null);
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

          <div data-testid="wall-turrets" className="mt-1 pt-2 border-t border-[#d6b370]/20 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#f0c76e]">
                Torreones {wall.turrets.length}/{wall.turretCap}
              </span>
              <button
                type="button"
                data-testid="turret-buy-btn"
                disabled={!isDay || wall.turrets.length >= wall.turretCap || hud.gold < wall.turretCost}
                onClick={onBuyTurret}
                className={buttonClass(isDay && wall.turrets.length < wall.turretCap && hud.gold >= wall.turretCost)}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Comprar torreón · {wall.turretCost} Oro
              </button>
              {wall.turrets.length > 0 && (
                <button
                  type="button"
                  data-testid="turret-place-btn"
                  disabled={!isDay}
                  onClick={onToggleTurretPlacing}
                  className={buttonClass(isDay, wall.turretPlacing)}
                >
                  <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                  {wall.turretPlacing ? 'Listo' : 'Colocar torreones'}
                </button>
              )}
            </div>

            {wall.turretPlacing && (
              <div className="text-[11px] text-[#93c5fd]">
                Toca un tramo de la muralla para poner o quitar un torreón · En inventario: {wall.turretsInInventory}
              </div>
            )}

            {wall.turrets.length > 0 && (
              <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto pr-1">
                {wall.turrets.map((turret, i) => {
                  const choosing = !turret.weapon || changingTurret === turret.id;
                  return (
                    <div key={turret.id} data-testid="turret-row" className="rounded-lg bg-[#121720] border border-white/8 px-2.5 py-1.5 flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-[#fbf5e8]">Torreón {i + 1}</span>
                        <span className="text-[#b8ae9c]">
                          {turret.placed ? (turret.active ? 'En la muralla' : turret.weapon ? 'Tramo caído: no dispara' : 'En la muralla') : 'En inventario'}
                        </span>
                        {turret.weapon && (
                          <span className="text-[#fde68a] font-semibold">
                            {turret.weaponName} Nv.{turret.level}
                          </span>
                        )}
                        {turret.weapon && !choosing && (
                          <span className="ml-auto flex items-center gap-1.5">
                            {turret.upgradeCost !== null ? (
                              <button
                                type="button"
                                disabled={!isDay || hud.gold < turret.upgradeCost}
                                onClick={() => onUpgradeTurret(turret.id)}
                                className={buttonClass(isDay && hud.gold >= turret.upgradeCost)}
                              >
                                Mejorar · {turret.upgradeCost}
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#86efac]">Nivel máximo</span>
                            )}
                            <button type="button" disabled={!isDay} onClick={() => setChangingTurret(turret.id)} className={buttonClass(isDay)}>
                              Cambiar arma
                            </button>
                          </span>
                        )}
                      </div>
                      {choosing && (
                        <div className="flex flex-wrap gap-1.5">
                          {wall.weaponOptions.map((opt) => (
                            <button
                              key={opt.type}
                              type="button"
                              data-testid={`turret-weapon-${opt.type}`}
                              disabled={!isDay || hud.gold < opt.cost}
                              onClick={() => {
                                onSetTurretWeapon(turret.id, opt.type);
                                setChangingTurret(null);
                              }}
                              className={buttonClass(isDay && hud.gold >= opt.cost)}
                            >
                              {opt.name} · {opt.cost}
                            </button>
                          ))}
                          {turret.weapon && (
                            <button type="button" onClick={() => setChangingTurret(null)} className={buttonClass(true)}>
                              Cancelar
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {isDay && wall.repairCost > 0 && (
            <div className="text-[11px] text-[#b8ae9c]">Repara la muralla para poder reorganizarla.</div>
          )}
        </div>
      </div>
    </div>
  );
}
