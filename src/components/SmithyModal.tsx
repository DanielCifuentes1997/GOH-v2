import { Coins, Lock, Sparkles, Sword, Target, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { UPGRADES, UPGRADE_ORDER, WEAPONS, WEAPON_ORDER } from '../game/config';
import { upgradeCost, weaponCost } from '../game/Forge';
import { getControlKeyLabels, getHeroMaxHp, getHeroMoveSpeed, getSiegeDamageMultiplier, getWeaponDamage } from '../game/rules';
import type { ControlScheme, ForgeState, UpgradeId, WeaponId } from '../game/types';

interface SmithyModalProps {
  forge: ForgeState;
  gold: number;
  scheme: ControlScheme;
  touchMode: boolean;
  onBuyWeapon: (weaponId: WeaponId) => void;
  onBuyUpgrade: (upgradeId: UpgradeId) => void;
  onClose: () => void;
}

const WEAPON_ICONS: Record<WeaponId, ReactNode> = {
  sword: <Sword className="w-5 h-5 text-[#f0c76e]" aria-hidden="true" />,
  bow: <Target className="w-5 h-5 text-[#7dd3fc]" aria-hidden="true" />,
  staff: <Sparkles className="w-5 h-5 text-[#c084fc]" aria-hidden="true" />,
};

// Lo que cambia con cada mejora, en números que el jugador puede comparar.
const UPGRADE_STATS: Record<UpgradeId, { label: string; read: (forge: ForgeState) => string }> = {
  vitality: { label: 'Vida', read: (f) => String(getHeroMaxHp(f)) },
  boots: { label: 'Velocidad', read: (f) => getHeroMoveSpeed(f).toFixed(1) },
  siege: { label: 'Daño de torres', read: (f) => `${Math.round(getSiegeDamageMultiplier(f) * 100)}%` },
};

export function SmithyModal({ forge, gold, scheme, touchMode, onBuyWeapon, onBuyUpgrade, onClose }: SmithyModalProps) {
  const kl = getControlKeyLabels(scheme);
  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Herrería"
    >
      <div className="goh-panel w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-2 sm:gap-4 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">Herrería</h2>
            <p className="text-[11px] text-[#b8ae9c] truncate">
              Las armas quedan tuyas. Los niveles empiezan de nuevo en cada reino.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 rounded-lg bg-[#11151b] border border-[#d6b370]/35 px-2.5 py-1.5 sm:px-3.5">
              <Coins className="w-4 h-4 text-[#f5c84c]" aria-hidden="true" />
              <span className="font-mono-num text-sm sm:text-base font-bold text-[#f7e5b7]" data-testid="smithy-gold">
                {gold}
              </span>
              <span className="hidden sm:inline text-xs text-[#b8ae9c]">Oro</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar Herrería"
              className="goh-btn-secondary flex h-9 w-9 items-center justify-center rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
          <section>
            <h3 className="font-display text-sm font-bold tracking-wider text-[#f0c76e] mb-3">
              Armas{touchMode ? '' : ' (teclas 1, 2 y 3)'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {WEAPON_ORDER.map((id) => {
                const cfg = WEAPONS[id];
                const unlocked = forge.weaponsUnlocked[id];
                const level = forge.weaponLevels[id];
                const cost = weaponCost(forge, id);
                const damage = getWeaponDamage(id, level);
                return (
                  <div
                    key={id}
                    className="rounded-lg bg-[#12161d] border border-[#d6b370]/24 p-3 sm:p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {WEAPON_ICONS[id]}
                          <span className="font-display font-bold text-sm lg:text-base text-[#fbf5e8]">{cfg.name}</span>
                        </div>
                        <span className="font-mono-num text-xs text-[#d6cbb8] whitespace-nowrap">
                          {unlocked ? `Nv. ${level}/${cfg.maxLevel}` : 'Cerrada'}
                        </span>
                      </div>
                      <p className="text-xs text-[#b8ae9c] mt-1.5 leading-relaxed">{cfg.description}</p>
                      <div className="mt-2 pt-2 border-t border-white/8 text-xs text-[#d6cbb8] space-y-1">
                        <Change
                          label="Daño"
                          from={String(damage)}
                          to={unlocked && cost !== null ? String(getWeaponDamage(id, level + 1)) : null}
                        />
                        <div>
                          Especial{touchMode ? '' : ` [${kl.special}]`}:{' '}
                          <span className="text-[#f3d286]">{cfg.specialName}</span>
                        </div>
                      </div>
                    </div>
                    <BuyButton
                      testId={`smithy-buy-${id}`}
                      label={unlocked ? 'Mejorar' : 'Comprar'}
                      locked={!unlocked}
                      cost={cost}
                      gold={gold}
                      onBuy={() => onBuyWeapon(id)}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          <section className="mt-5">
            <h3 className="font-display text-sm font-bold tracking-wider text-[#f0c76e] mb-3">Héroe y torres</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {UPGRADE_ORDER.map((id) => {
                const cfg = UPGRADES[id];
                const level = forge.upgrades[id];
                const cost = upgradeCost(forge, id);
                const stat = UPGRADE_STATS[id];
                const next = { ...forge, upgrades: { ...forge.upgrades, [id]: level + 1 } };
                return (
                  <div
                    key={id}
                    className="rounded-lg bg-[#12161d] border border-[#d6b370]/22 p-3 flex flex-col justify-between gap-3"
                  >
                    <div className="min-w-0 text-xs text-[#d6cbb8] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[#fbf5e8]">{cfg.name}</span>
                        <span className="font-mono-num whitespace-nowrap">
                          Nv. {level}/{cfg.maxLevel}
                        </span>
                      </div>
                      <p className="text-[#b8ae9c]">{cfg.description}</p>
                      <Change label={stat.label} from={stat.read(forge)} to={cost !== null ? stat.read(next) : null} />
                    </div>
                    <BuyButton
                      testId={`smithy-buy-${id}`}
                      label="Mejorar"
                      cost={cost}
                      gold={gold}
                      onBuy={() => onBuyUpgrade(id)}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Change({ label, from, to }: { label: string; from: string; to: string | null }) {
  return (
    <div>
      {label}: <span className="font-mono-num font-bold text-white">{from}</span>
      {to !== null && (
        <>
          {' → '}
          <span className="font-mono-num font-bold text-[#86efac]">{to}</span>
        </>
      )}
    </div>
  );
}

interface BuyButtonProps {
  testId: string;
  label: string;
  locked?: boolean;
  cost: number | null;
  gold: number;
  onBuy: () => void;
}

function BuyButton({ testId, label, locked, cost, gold, onBuy }: BuyButtonProps) {
  const affordable = cost !== null && gold >= cost;
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={!affordable}
      onClick={onBuy}
      className={`w-full rounded-lg px-3 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap ${
        affordable
          ? 'goh-btn-primary cursor-pointer'
          : 'bg-[#1b2029] text-[#9aa3b0] border border-white/10 cursor-not-allowed'
      }`}
    >
      {cost === null ? (
        'Nivel máximo'
      ) : (
        <>
          {locked && <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
          {label} · <span className="font-mono-num">{cost} oro</span>
          {!affordable && <span className="font-mono-num">(faltan {cost - gold})</span>}
        </>
      )}
    </button>
  );
}
