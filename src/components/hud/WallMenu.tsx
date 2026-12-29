import { type ReactNode, useState } from 'react';
import { ArrowUpCircle, Castle, Check, Crosshair, Hammer, PencilRuler, Plus, X } from 'lucide-react';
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

const buttonClass = (enabled: boolean, primary = false) =>
  `rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap flex items-center gap-1.5 border ${
    enabled
      ? primary
        ? 'goh-btn-primary cursor-pointer'
        : 'goh-btn-secondary cursor-pointer'
      : 'bg-[#1c222b] text-[#7c8594] border-white/10 cursor-not-allowed'
  }`;

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 pt-2.5 first:pt-0 border-t first:border-t-0 border-[#d6b370]/20">
      <div>
        <h4 className="text-xs font-bold text-[#f0c76e]">{title}</h4>
        <p className="text-[11px] text-[#b8ae9c]">{hint}</p>
      </div>
      {children}
    </section>
  );
}

// Menú de la muralla: mantenimiento, forma y torreones. Mientras se colocan torreones se reduce a una barra
// arriba para no tapar la muralla.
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

  if (wall.turretPlacing) {
    return (
      <div data-testid="turret-placing-bar" className="fixed top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[min(520px,94vw)]">
        <div className="goh-panel rounded-xl px-3.5 py-2 text-[#f4eee1] flex items-center gap-3">
          <Crosshair className="w-4 h-4 text-[#93c5fd] shrink-0" aria-hidden="true" />
          <div className="min-w-0 text-xs">
            <div className="font-bold">Colocando torreones</div>
            <div className="text-[#b8ae9c]">
              Toca un tramo de la muralla para poner un torreón; tócalo otra vez para quitarlo. En inventario:{' '}
              <span className="font-mono-num font-bold text-[#fde68a]">{wall.turretsInInventory}</span>
            </div>
          </div>
          <button
            type="button"
            data-testid="turret-placing-done"
            onClick={onToggleTurretPlacing}
            className={`${buttonClass(true, true)} ml-auto`}
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            Listo
          </button>
        </div>
      </div>
    );
  }

  const isDay = hud.phase === 'day';
  const canRepair = isDay && wall.repairCost > 0 && hud.gold > 0;
  const canUpgrade = isDay && wall.upgradeCost !== null && hud.gold >= wall.upgradeCost;
  const canReorganize = isDay && wall.repairCost === 0;
  const canBuyTurret = isDay && wall.turrets.length < wall.turretCap && hud.gold >= wall.turretCost;
  const status =
    wall.destroyedSegments + wall.damagedSegments === 0
      ? 'sin daños'
      : [
          wall.destroyedSegments > 0 ? `${wall.destroyedSegments} caídos` : null,
          wall.damagedSegments > 0 ? `${wall.damagedSegments} dañados` : null,
        ]
          .filter(Boolean)
          .join(' · ');

  const upgradeHint =
    wall.level >= 3
      ? 'La muralla está en el nivel máximo.'
      : wall.upgradeCost === null
        ? `Para subir al nivel ${wall.level + 1} necesitas el castillo en nivel ${wall.nextLevelCastleRequired}.`
        : `Al nivel ${wall.level + 1} cada tramo pasa de ${wall.segmentMaxHp} a ${wall.nextLevelSegmentHp} de vida.`;

  return (
    <div
      data-testid="wall-menu"
      className={`fixed left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[min(580px,94vw)] ${touchMode ? 'top-16' : 'bottom-24'}`}
    >
      <div className="goh-panel rounded-xl text-[#f4eee1] overflow-hidden max-h-[72dvh] flex flex-col">
        <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#fbf5e8] flex items-center gap-2">
              <Castle className="w-4 h-4 text-[#f0c76e]" aria-hidden="true" />
              Muralla · Nivel {wall.level}/3
            </h3>
            <p className="text-[11px] text-[#b8ae9c]">
              {wall.segments} tramos · {wall.segmentMaxHp} de vida por tramo · {status}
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

        <div className="overflow-y-auto px-3.5 py-3 flex flex-col gap-2.5">
          {!isDay && (
            <div className="text-[11px] text-[#fcd34d]">En plena batalla no se puede reparar, mejorar, reorganizar ni mover torreones.</div>
          )}

          <Section title="Mantenimiento" hint={`Reparar cobra solo los tramos dañados. ${upgradeHint}`}>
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
              {wall.level < 3 && (
                <button
                  type="button"
                  data-testid="wall-upgrade-btn"
                  disabled={!canUpgrade}
                  onClick={onUpgradeWall}
                  className={buttonClass(canUpgrade)}
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  {wall.upgradeCost === null
                    ? `Nivel ${wall.level + 1}: requiere castillo ${wall.nextLevelCastleRequired}`
                    : `Subir a nivel ${wall.level + 1} · ${wall.upgradeCost} Oro`}
                </button>
              )}
            </div>
          </Section>

          <Section
            title="Forma"
            hint={
              wall.repairCost > 0
                ? 'Repara la muralla para poder reorganizarla.'
                : `Dibuja la muralla de nuevo. Tienes ${wall.ownedSegments} tramos comprados: solo pagas los que pases de ahí.`
            }
          >
            <div>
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
          </Section>

          <div data-testid="wall-turrets" className="pt-2.5 border-t border-[#d6b370]/20">
            <Section
              title={`Torreones · ${wall.turrets.length}/${wall.turretCap}`}
              hint="Compra un torreón, elige qué torre lleva y colócalo en un tramo. Disparan con +15% de alcance por la altura."
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="turret-buy-btn"
                  disabled={!canBuyTurret}
                  onClick={onBuyTurret}
                  className={buttonClass(canBuyTurret)}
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
                    className={buttonClass(isDay, wall.turretsInInventory > 0)}
                  >
                    <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                    Colocar en la muralla{wall.turretsInInventory > 0 ? ` (${wall.turretsInInventory})` : ''}
                  </button>
                )}
              </div>

              {wall.turrets.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  {wall.turrets.map((turret, i) => {
                    const choosing = !turret.weapon || changingTurret === turret.id;
                    const where = turret.placed ? 'En la muralla' : 'En inventario';
                    return (
                      <div
                        key={turret.id}
                        data-testid="turret-row"
                        className="rounded-lg bg-[#121720] border border-white/8 px-2.5 py-1.5 flex flex-col gap-1.5"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-[#fbf5e8]">Torreón {i + 1}</span>
                          <span className={turret.placed ? 'text-[#86efac]' : 'text-[#93c5fd]'}>{where}</span>
                          <span className="text-[#fde68a] font-semibold">
                            {turret.weapon ? `${turret.weaponName} · Nv.${turret.level}` : 'Sin torre: elige una'}
                          </span>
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
                              <button
                                type="button"
                                disabled={!isDay}
                                onClick={() => setChangingTurret(turret.id)}
                                className={buttonClass(isDay)}
                              >
                                Cambiar torre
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
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
