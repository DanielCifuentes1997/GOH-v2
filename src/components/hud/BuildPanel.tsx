import {
  Lock,
  X,
} from 'lucide-react';
import { BUILDINGS, BUILD_MENU_ORDER, CASTLE_LEVELS } from '../../game/config';
import { getBuildingActionCost, getCastleUpgradeCost, isBuildingUnlocked } from '../../game/rules';
import type { BuildingCategory } from '../../game/types';
import type { GameHUDProps } from './hudProps';

const BUILDING_GROUPS: Array<{ key: BuildingCategory; label: string; colorClass: string }> = [
  { key: 'economy', label: 'Economía', colorClass: 'text-[#fde047]' },
  { key: 'defense', label: 'Defensa', colorClass: 'text-[#93c5fd]' },
  { key: 'army', label: 'Ejército (Expediciones y Defensa)', colorClass: 'text-[#86efac]' },
];

type BuildPanelProps = Pick<
  GameHUDProps,
  | 'hud'
  | 'save'
  | 'touchMode'
  | 'onBuildOnFoundation'
  | 'onUpgradeFoundation'
  | 'onCloseFoundation'
  | 'onUpgradeWall'
  | 'onRepairWall'
>;

// Panel de construcción: mejorar el castillo, elegir edificio para un cimiento o mejorar uno existente.
export function BuildPanel({
  hud,
  save,
  touchMode,
  onBuildOnFoundation,
  onUpgradeFoundation,
  onCloseFoundation,
  onUpgradeWall,
  onRepairWall,
}: BuildPanelProps) {
  const selected = hud.selectedFoundation;
  if (!selected) return null;

  return (
    <div
      data-testid="build-menu-panel"
      className={
        touchMode
          ? 'fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/68 p-2 sm:p-4'
          : 'fixed bottom-24 left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[min(760px,95vw)]'
      }
    >
      <div className="goh-panel w-full max-w-3xl max-h-[90dvh] sm:max-h-[76dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#fbf5e8] truncate">
              {selected.isCastle
                ? `Castillo Central (Nivel ${selected.level}/3)`
                : selected.buildingType
                  ? `${BUILDINGS[selected.buildingType].name} (Nivel ${selected.level}/3)`
                  : `Cimiento de Construcción (${BUILD_MENU_ORDER.length} Edificios)`}
            </h3>
            <p className="text-[11px] text-[#b8ae9c] truncate">
              {selected.isCastle
                ? 'Mejorarlo aumenta vida, oro por amanecer, suministros y torreta.'
                : selected.buildingType
                  ? `Vida: ${selected.hp}/${selected.maxHp} · Si cae en la noche se pierde.`
                  : `Suministros: ${hud.suppliesUsed}/${hud.suppliesMax} · Oro disponible: ${hud.gold}g`}
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseFoundation}
            aria-label="Cerrar menú de construcción"
            className="goh-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-2.5 sm:px-4 sm:py-3">

        {/* Case A: Castle Upgrade */}
        {selected.isCastle && (
          <div className="mt-3 flex items-center justify-between gap-4">
            {(() => {
              const cost = getCastleUpgradeCost(
                selected.level,
                hud.difficulty,
                hud.buildingCostMult,
              );
              const nextStats = cost !== null ? CASTLE_LEVELS[selected.level] : null;
              if (cost === null || !nextStats) {
                return <div className="text-xs text-[#86efac] font-semibold">Castillo en Nivel Máximo (Nv.3)</div>;
              }
              const canAfford = hud.gold >= cost;
              return (
                <>
                  <div className="text-xs text-[#d6cbb8] space-y-0.5">
                    <div>
                      Siguiente Nivel ({selected.level + 1}): Vida{' '}
                      <span className="font-mono-num font-bold text-white">{nextStats.maxHp}</span> · Oro/Amanecer{' '}
                      <span className="font-mono-num font-bold text-[#fde047]">+{nextStats.passiveIncome}</span> · Sum.{' '}
                      <span className="font-mono-num font-bold text-[#86efac]">{nextStats.supplyProvided}</span>
                    </div>
                    <div className="text-[#93c5fd]">
                      Torreta integrada: {nextStats.turretDamage} daño · Alcance {nextStats.turretRange}m
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={onUpgradeFoundation}
                    className={`rounded-lg px-4 py-2.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                      canAfford
                        ? 'goh-btn-primary'
                        : 'bg-[#1c222b] text-[#7c8594] border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    Mejorar · {cost} Oro
                  </button>
                </>
              );
            })()}
          </div>
        )}

        {selected.isCastle && (
          <div data-testid="castle-wall-section" className="mt-3 pt-3 border-t border-[#d6b370]/20 flex flex-col gap-2">
            <div className="text-xs font-bold text-[#f0c76e]">Muralla</div>
            {!hud.wall.exists ? (
              <div className="text-xs text-[#b8ae9c]">Aún no tienes muralla. Constrúyela con el botón Muralla.</div>
            ) : (
              <>
                <div className="text-xs text-[#d6cbb8]">
                  Nivel <span className="font-mono-num font-bold text-white">{hud.wall.level}/3</span> ·{' '}
                  <span className="font-mono-num font-bold text-white">{hud.wall.segments}</span> tramos · Vida por tramo{' '}
                  <span className="font-mono-num font-bold text-white">{hud.wall.segmentMaxHp}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {hud.wall.level >= 3 ? (
                    <span className="text-xs text-[#86efac] font-semibold">Muralla en nivel máximo</span>
                  ) : (
                    <button
                      type="button"
                      data-testid="wall-upgrade-btn"
                      disabled={hud.wall.upgradeCost === null || hud.gold < hud.wall.upgradeCost}
                      onClick={onUpgradeWall}
                      className={`rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap ${
                        hud.wall.upgradeCost !== null && hud.gold >= hud.wall.upgradeCost
                          ? 'goh-btn-primary cursor-pointer'
                          : 'bg-[#1c222b] text-[#7c8594] border border-white/10 cursor-not-allowed'
                      }`}
                    >
                      {hud.wall.upgradeCost === null
                        ? `Subir muralla: requiere castillo nivel ${hud.wall.nextLevelCastleRequired}`
                        : `Subir nivel de muralla · ${hud.wall.upgradeCost} Oro`}
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="wall-repair-btn"
                    disabled={hud.wall.repairCost === 0}
                    onClick={onRepairWall}
                    className={`rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap ${
                      hud.wall.repairCost > 0
                        ? 'goh-btn-secondary cursor-pointer'
                        : 'bg-[#1c222b] text-[#7c8594] border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    {hud.wall.repairCost > 0 ? `Reparar muralla · ${hud.wall.repairCost} Oro` : 'Muralla sin daños'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Case B: Empty Foundation -> 11 Buildings grouped by Economía / Defensa / Ejército */}
        {!selected.isCastle && !selected.buildingType && (
          <div className="mt-3 space-y-3">
            {BUILDING_GROUPS.map((grp) => {
              const groupItems = BUILD_MENU_ORDER.filter((b) => BUILDINGS[b].category === grp.key);
              return (
                <div key={grp.key}>
                  <div className={`text-[11px] font-bold uppercase tracking-wider mb-1.5 ${grp.colorClass}`}>
                    {grp.label}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {groupItems.map((bType) => {
                      const cfg = BUILDINGS[bType];
                      const unlocked = isBuildingUnlocked(bType, save);
                      const cost =
                        getBuildingActionCost(bType, 0, hud.difficulty, hud.buildingCostMult) ??
                        cfg.levels[0].cost;
                      const canAfford = unlocked && hud.gold >= cost;

                      return (
                        <button
                          key={bType}
                          type="button"
                          data-building-btn={bType}
                          disabled={!canAfford}
                          onClick={() => onBuildOnFoundation(bType)}
                          className={`rounded-lg p-2.5 text-left border transition-colors cursor-pointer ${
                            canAfford
                              ? 'bg-[#151b23] border-[#d6b370]/35 hover:border-[#f0c76e] hover:bg-[#1e2632]'
                              : 'bg-[#11151b] border-white/8 opacity-55 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-[#fbf5e8] truncate">{cfg.name}</span>
                            {!unlocked && <Lock className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" />}
                          </div>
                          <div className="text-[11px] text-[#b8ae9c] mt-0.5 truncate">{cfg.shortRole}</div>
                          <div className="mt-1.5 flex items-center justify-between text-[11px]">
                            <span className={grp.colorClass}>
                              {bType === 'farm'
                                ? `+${cfg.levels[0].supplyProvided} Sum.`
                                : grp.key === 'army'
                                  ? `${cfg.levels[0].soldierCount ?? 1} ${(cfg.levels[0].soldierCount ?? 1) === 1 ? 'Tropa' : 'Tropas'}`
                                  : grp.label}
                            </span>
                            <span className="font-mono-num font-bold text-[#f5c84c]">
                              {unlocked ? `${cost}g` : 'Armería'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Case C: Existing Building -> Upgrade to Level 2 or 3 */}
        {!selected.isCastle && selected.buildingType && (
          <div className="mt-3 flex items-center justify-between gap-4">
            {(() => {
              const bType = selected.buildingType!;
              const cost = getBuildingActionCost(
                bType,
                selected.level,
                hud.difficulty,
                hud.buildingCostMult,
              );
              if (cost === null) {
                return <div className="text-xs text-[#86efac] font-semibold">Edificio en Nivel Máximo (Nv.3)</div>;
              }
              const nextStats = BUILDINGS[bType].levels[selected.level];
              const canAfford = hud.gold >= cost;
              const nextStar = '★'.repeat(selected.level + 1);
              const unitUpgradeLabel = nextStats.unitRoster
                ? ` · ${nextStar} ${nextStats.soldierCount ?? 0} Tropas`
                : '';
              return (
                <>
                  <div className="text-xs text-[#d6cbb8]">
                    Nivel {selected.level + 1}: Vida{' '}
                    <span className="font-mono-num font-bold text-white">{nextStats.maxHp}</span>
                    {nextStats.income ? ` · +${nextStats.income} Oro` : ''}
                    {nextStats.supplyProvided ? ` · +${nextStats.supplyProvided} Suministros` : ''}
                    {nextStats.healAuraPerSec ? ` · +${nextStats.healAuraPerSec} HP/s` : ''}
                    {nextStats.damageAuraBonus ? ` · +${Math.round(nextStats.damageAuraBonus * 100)}% Daño` : ''}
                    {nextStats.damage ? ` · ${nextStats.damage} Daño` : ''}
                    {unitUpgradeLabel}
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={onUpgradeFoundation}
                    className={`rounded-lg px-4 py-2.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                      canAfford
                        ? 'goh-btn-primary'
                        : 'bg-[#1c222b] text-[#7c8594] border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    Mejorar a Nv.{selected.level + 1} · {cost} Oro
                  </button>
                </>
              );
            })()}
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
