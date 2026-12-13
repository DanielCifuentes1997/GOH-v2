import { useState } from 'react';
import { Crown, Lock, RotateCcw, Sparkles, Sword, Target, X } from 'lucide-react';
import { PERMANENT_UPGRADES, UPGRADE_ORDER, WEAPONS, WEAPON_ORDER } from '../game/config';
import { getNextUpgradeCost, getWeaponDamage, getWeaponUpgradeCost } from '../game/rules';
import type { SaveData, UpgradeId, WeaponId } from '../game/types';

interface ArmoryModalProps {
  save: SaveData;
  onBuyWeapon: (weaponId: WeaponId) => void;
  onBuyUpgrade: (upgradeId: UpgradeId) => void;
  onResetStats: () => void;
  onClose: () => void;
}

export function ArmoryModal({
  save,
  onBuyWeapon,
  onBuyUpgrade,
  onResetStats,
  onClose,
}: ArmoryModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const renderWeaponIcon = (id: WeaponId) => {
    if (id === 'sword') return <Sword className="w-5 h-5 text-[#f0c76e]" aria-hidden="true" />;
    if (id === 'bow') return <Target className="w-5 h-5 text-[#7dd3fc]" aria-hidden="true" />;
    return <Sparkles className="w-5 h-5 text-[#c084fc]" aria-hidden="true" />;
  };

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Armería y Mejoras Permanentes"
    >
      <div className="bastion-panel w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        {/* Sticky Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 sm:gap-4 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">
              Armería del Bastión
            </h2>
            <p className="text-[11px] text-[#b8ae9c] truncate">
              Mejora armas y habilidades permanentes con Coronas.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 rounded-lg bg-[#11151b] border border-[#d6b370]/35 px-2.5 py-1.5 sm:px-3.5">
              <Crown className="w-4 h-4 text-[#f5c84c]" aria-hidden="true" />
              <span className="font-mono-num text-sm sm:text-base font-bold text-[#f7e5b7]" data-testid="armory-crowns">
                {save.crowns}
              </span>
              <span className="hidden sm:inline text-xs text-[#b8ae9c]">Coronas</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar Armería"
              className="bastion-btn-secondary flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
        {/* Weapons Section */}
        <section>
          <h3 className="font-display text-sm font-bold tracking-wider text-[#f0c76e] mb-3">
            Armas del Héroe (Teclas 1 · 2 · 3)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {WEAPON_ORDER.map((wId) => {
              const cfg = WEAPONS[wId];
              const unlocked = save.weaponsUnlocked[wId];
              const level = save.weaponLevels[wId];
              const isMax = unlocked && level >= cfg.maxLevel;
              const cost = unlocked ? getWeaponUpgradeCost(wId, level) : cfg.unlockCost;
              const canAfford = save.crowns >= cost;
              const dmg = getWeaponDamage(wId, level);

              return (
                <div
                  key={wId}
                  className="rounded-lg bg-[#12161d] border border-[#d6b370]/24 p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {renderWeaponIcon(wId)}
                        <span className="font-display font-bold text-base text-[#fbf5e8]">{cfg.name}</span>
                      </div>
                      <span className="font-mono-num text-xs text-[#d6cbb8]">
                        {unlocked ? `Nv. ${level}/${cfg.maxLevel}` : 'Bloqueada'}
                      </span>
                    </div>
                    <p className="text-xs text-[#f0c76e] mt-1">{cfg.role}</p>
                    <p className="text-xs text-[#b8ae9c] mt-1.5 leading-relaxed">{cfg.description}</p>
                    <div className="mt-2.5 pt-2 border-t border-white/8 text-xs text-[#d6cbb8] space-y-1">
                      <div>
                        Daño actual: <span className="font-mono-num font-bold text-white">{dmg}</span>
                      </div>
                      <div>
                        Especial [S / Espacio]: <span className="text-[#f3d286]">{cfg.specialName}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isMax || !canAfford}
                    onClick={() => onBuyWeapon(wId)}
                    className={`w-full rounded-lg px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isMax
                        ? 'bg-[#1e2530] text-[#8d96a3] border border-white/10 cursor-default'
                        : canAfford
                          ? 'bastion-btn-primary'
                          : 'bg-[#1b2029] text-[#7c8594] border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    {isMax ? (
                      <span>Nivel Máximo</span>
                    ) : (
                      <>
                        {!unlocked && <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{unlocked ? `Mejorar a Nv.${level + 1}` : 'Desbloquear'}</span>
                        <span>·</span>
                        <span className="font-mono-num">{cost} Coronas</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Permanent Upgrades Section */}
        <section className="mt-6">
          <h3 className="font-display text-sm font-bold tracking-wider text-[#f0c76e] mb-3">
            Mejoras Permanentes del Reino
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {UPGRADE_ORDER.map((uId) => {
              const cfg = PERMANENT_UPGRADES[uId];
              const lv = save.upgrades[uId];
              const cost = getNextUpgradeCost(uId, lv);
              const isMax = cost === null;
              const canAfford = cost !== null && save.crowns >= cost;

              return (
                <div
                  key={uId}
                  className="rounded-lg bg-[#12161d] border border-[#d6b370]/22 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#fbf5e8]">{cfg.name}</span>
                      <span className="font-mono-num text-xs text-[#f0c76e]">
                        Nv.{lv}/{cfg.maxLevel}
                      </span>
                    </div>
                    <p className="text-xs text-[#b8ae9c] mt-0.5">{cfg.description}</p>
                    <p className="text-xs text-[#86efac] font-mono-num mt-1">{cfg.effectLabel(lv)}</p>
                  </div>

                  <button
                    type="button"
                    disabled={isMax || !canAfford}
                    onClick={() => onBuyUpgrade(uId)}
                    className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
                      isMax
                        ? 'bg-[#1e2530] text-[#8d96a3] border border-white/10 cursor-default'
                        : canAfford
                          ? 'bastion-btn-primary'
                          : 'bg-[#1b2029] text-[#7c8594] border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    {isMax ? 'Máximo' : `${cost} Coronas`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Safe 2-click inline stats reset footer */}
        <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#9c9281]">
            Enemigos derrotados en total:{' '}
            <span className="font-mono-num font-bold text-[#e6dcc9]">{save.totalEnemiesDefeated}</span>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="rounded-lg bg-[#23181a] hover:bg-[#351f23] border border-[#f87171]/35 px-3 py-1.5 text-xs font-semibold text-[#fca5a5] flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reiniciar Estadísticas</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#fca5a5] font-semibold">¿Borrar todo el progreso?</span>
              <button
                type="button"
                onClick={() => {
                  onResetStats();
                  setConfirmReset(false);
                }}
                className="rounded-lg bg-[#b91c1c] hover:bg-[#dc2626] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Confirmar Reinicio
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="bastion-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
