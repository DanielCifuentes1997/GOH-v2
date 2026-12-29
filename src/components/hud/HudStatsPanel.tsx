import { AlertTriangle, Coins, Users } from 'lucide-react';
import { armyUpkeepCost, getControlKeyLabels } from '../../game/rules';
import type { GameHUDProps } from './hudProps';

type HudStatsPanelProps = Pick<GameHUDProps, 'hud' | 'touchMode' | 'onToggleArmy' | 'onOpenLordLevelUp'>;

// Panel superior izquierdo: héroe, castillo, oro y suministros. Lo demás está en la ventana de Ejército.
export function HudStatsPanel({ hud, touchMode, onToggleArmy, onOpenLordLevelUp }: HudStatsPanelProps) {
  const kl = getControlKeyLabels(hud.controlScheme);
  const overSupplied = hud.suppliesUsed > hud.suppliesMax;
  const pendingUpgrades = hud.pendingLordChoices.length > 0;

  return (
    <div
      className={`goh-panel-soft pointer-events-auto rounded-xl ${
        touchMode ? 'px-2.5 py-1.5 w-[200px] space-y-1' : 'px-4 py-3 w-[256px] space-y-2'
      }`}
    >
      <div className={touchMode ? 'grid grid-cols-2 gap-2.5' : 'space-y-2'}>
        <Vitality
          label="Héroe"
          value={hud.heroRespawnTimer > 0 ? `Vuelve en ${hud.heroRespawnTimer.toFixed(0)} s` : `${hud.heroHp}`}
          pct={(hud.heroHp / Math.max(1, hud.heroMaxHp)) * 100}
          color="bg-[#22c55e]"
          compact={touchMode}
        />
        <Vitality
          label="Castillo"
          value={`${hud.castleHp}`}
          pct={(hud.castleHp / Math.max(1, hud.castleMaxHp)) * 100}
          color="bg-[#3b82f6]"
          compact={touchMode}
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-1.5 font-bold text-[#fde047]" aria-label={`Oro: ${hud.gold}`}>
          <Coins className="w-4 h-4 text-[#facc15]" aria-hidden="true" />
          <span className="font-mono-num" data-testid="gold-count">
            {hud.gold}
          </span>
          {!touchMode && <span className="text-xs">oro</span>}
        </span>
        <button
          type="button"
          tabIndex={-1}
          data-testid="supplies-badge"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleArmy();
          }}
          title={`Suministros que usan tus tropas. Las granjas y el castillo los amplían. Ver ejército [${kl.army}]`}
          className={`flex items-center gap-1.5 font-semibold cursor-pointer hover:underline underline-offset-2 ${
            overSupplied ? 'text-[#f87171]' : 'text-[#e6dcc9]'
          }`}
        >
          <Users className="w-4 h-4 text-[#93c5fd]" aria-hidden="true" />
          {!touchMode && <span className="text-xs">Suministros</span>}
          <span className="font-mono-num">
            {hud.suppliesUsed}/{hud.suppliesMax}
          </span>
        </button>
      </div>

      {overSupplied && !touchMode && (
        <p className="text-[11px] text-[#fca5a5]">
          Te faltan suministros: pierdes {armyUpkeepCost(hud.suppliesUsed, hud.suppliesMax)} de oro al amanecer
        </p>
      )}

      {hud.soloDangerWarning && (
        <p
          data-testid="solo-danger-warning"
          className={`flex items-center gap-1.5 font-semibold text-[#fdba74] ${touchMode ? 'text-[10px]' : 'text-[11px]'}`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{touchMode ? 'Zona peligrosa sin escolta' : `Zona peligrosa y vas sin escolta [${kl.army}]`}</span>
        </p>
      )}

      {pendingUpgrades && (
        <button
          type="button"
          tabIndex={-1}
          data-testid="lord-levelup-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenLordLevelUp();
          }}
          className="w-full rounded-md bg-[#a16207] hover:bg-[#b7740c] border border-[#fde047] px-2 py-1 text-[11px] font-bold text-[#fef9c3] cursor-pointer"
        >
          {!touchMode && '[L] '}Elegir {hud.pendingLordUpgrades > 1 ? `${hud.pendingLordUpgrades} mejoras` : 'una mejora'}
        </button>
      )}
    </div>
  );
}

interface VitalityProps {
  label: string;
  value: string;
  pct: number;
  color: string;
  compact?: boolean;
}

function Vitality({ label, value, pct, color, compact }: VitalityProps) {
  return (
    <div className="min-w-0">
      <div className={`flex items-baseline justify-between gap-1 mb-1 ${compact ? 'text-[10px]' : 'text-xs'}`}>
        <span className="font-semibold text-[#e6dcc9]">{label}</span>
        <span className="font-mono-num font-bold text-[#fbf5e8] truncate">{value}</span>
      </div>
      <div className="h-2 w-full rounded-sm bg-[#0c1016] border border-white/10 overflow-hidden">
        <div className={`h-full transition-all duration-150 ${color}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      </div>
    </div>
  );
}
