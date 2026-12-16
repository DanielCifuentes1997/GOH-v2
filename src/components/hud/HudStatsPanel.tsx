import {
  AlertTriangle,
  Castle,
  Cloud,
  CloudRain,
  Coins,
  Crown,
  Flame,
  Heart,
  MapPin,
  Mountain,
  Shield,
  Sun,
  Users,
} from 'lucide-react';
import { DIFFICULTIES } from '../../game/config';
import { COMMANDERS, MAX_RELIC_SLOTS, WEATHERS } from '../../game/phase4Data';
import { armyUpkeepCost, getControlKeyLabels } from '../../game/rules';
import type { GameHUDProps } from './hudProps';

type HudStatsPanelProps = Pick<
  GameHUDProps,
  | 'hud'
  | 'touchMode'
  | 'onToggleMissions'
  | 'onOpenArmory'
  | 'onOpenLordLevelUp'
>;

// Panel superior izquierdo: vida del héroe y del castillo, oro, coronas, ubicación, suministros y progreso.
export function HudStatsPanel({
  hud,
  touchMode,
  onToggleMissions,
  onOpenArmory,
  onOpenLordLevelUp,
}: HudStatsPanelProps) {
  const kl = getControlKeyLabels(hud.controlScheme);
  const heroPct = Math.max(0, Math.min(100, (hud.heroHp / Math.max(1, hud.heroMaxHp)) * 100));
  const castlePct = Math.max(0, Math.min(100, (hud.castleHp / Math.max(1, hud.castleMaxHp)) * 100));
  const lordXpPct = Math.max(0, Math.min(100, (hud.lordXp / Math.max(1, hud.lordXpToNext)) * 100));
  const activeCommander = COMMANDERS[hud.commanderId] ?? COMMANDERS.aldric;
  const activeWeather = WEATHERS[hud.weatherId] ?? WEATHERS.clear;
  const WeatherIcon =
    hud.weatherId === 'rain'
      ? CloudRain
      : hud.weatherId === 'fog'
        ? Cloud
        : hud.weatherId === 'blood_moon'
          ? Flame
          : Sun;

  return (
    <div
      className={`goh-panel-soft pointer-events-auto rounded-xl order-2 sm:order-1 ${
        touchMode
          ? 'px-2.5 py-1.5 w-full sm:w-[206px] space-y-1'
          : 'px-2.5 py-2 sm:px-4 sm:py-3 w-full sm:w-[256px] space-y-1.5 sm:space-y-2'
      }`}
    >
      {/* Location & Difficulty Strip (Desktop only) */}
      {!touchMode && (
        <div className="hidden sm:flex items-center justify-between gap-2 pb-1.5 border-b border-white/10 text-[11px]">
          <span className="flex items-center gap-1 font-semibold text-[#93c5fd] truncate">
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{hud.locationLabel}</span>
          </span>
          <span
            className={`px-1.5 py-0.5 rounded font-bold text-[10px] uppercase tracking-wider shrink-0 ${
              hud.difficulty === 'hard'
                ? 'bg-[#7f1d1d] text-[#fecaca]'
                : 'bg-[#2a3340] text-[#e2d8c5]'
            }`}
          >
            {DIFFICULTIES[hud.difficulty].name}
          </span>
        </div>
      )}

      {/* Enemy Faction Badge (Desktop only) */}
      {!touchMode && (
        <div
          data-testid="faction-badge"
          title={hud.factionTagline}
          className="hidden sm:flex items-center justify-between gap-2 rounded-md bg-[#11161f] border border-white/10 px-2.5 py-1 text-[10px]"
        >
          <span className="flex items-center gap-1.5 font-bold truncate" style={{ color: hud.factionAccent }}>
            <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{hud.factionName}</span>
          </span>
          <span className="text-[#94a3b8] uppercase tracking-wider shrink-0">Facción</span>
        </div>
      )}

      {/* Live Distance Danger Zone & 3D Terrain Micro-Region Readout (Desktop only) */}
      {!touchMode && (
        <div
          data-testid="danger-zone-badge"
          className={`hidden sm:block rounded-md px-2.5 py-1 text-[11px] border space-y-0.5 ${
            hud.soloDangerWarning
              ? 'bg-[#2c1507] border-[#f97316]/65'
              : 'bg-[#0e131b] border-white/10'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold truncate" style={{ color: hud.dangerZone.accentColor }}>
              {hud.dangerZone.name}
            </span>
            <span
              className="font-mono-num text-[10px] font-bold uppercase shrink-0"
              style={{ color: hud.dangerZone.accentColor }}
            >
              {hud.dangerZone.riskLabel}
              {hud.dangerZone.recommendedSquad > 0 ? ` · ${hud.dangerZone.recommendedSquad}+` : ''}
            </span>
          </div>
          <div
            data-testid="terrain-region-badge"
            title={hud.terrainRegion.description}
            className="flex items-center justify-between gap-2 text-[10px]"
          >
            <span className="flex items-center gap-1 font-semibold truncate" style={{ color: hud.terrainRegion.accentColor }}>
              <Mountain className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{hud.terrainRegion.name}</span>
            </span>
            {hud.terrainRegion.moveSpeedMult < 0.95 && (
              <span className="text-[#5eead4] font-mono-num shrink-0">Pantano</span>
            )}
          </div>
          {hud.soloDangerWarning && (
            <div
              data-testid="solo-danger-warning"
              className="mt-0.5 flex items-center gap-1 text-[10px] font-bold text-[#fed7aa]"
            >
              <AlertTriangle className="w-3 h-3 text-[#fb923c] shrink-0" aria-hidden="true" />
              <span className="truncate">Sin escolta · Elige tropas en [{kl.army}]</span>
            </div>
          )}
        </div>
      )}

      {/* Hero & Castle Vitality (side-by-side on mobile/touch, stacked on desktop) */}
      <div className={touchMode ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-2 sm:block gap-2 sm:space-y-2'}>
        {/* Hero Vitality */}
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] mb-0.5 sm:mb-1">
            <span className="flex items-center gap-1 font-semibold text-[#e6dcc9] shrink-0">
              <Heart className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#4ade80]" aria-hidden="true" />
              {!touchMode && <span>HÉROE</span>}
            </span>
            <span className="font-mono-num font-bold text-[#fbf5e8] truncate">
              {hud.heroRespawnTimer > 0
                ? `${hud.heroRespawnTimer.toFixed(1)}s`
                : touchMode
                  ? `${hud.heroHp}/${hud.heroMaxHp}`
                  : `${hud.heroHp}/${hud.heroMaxHp}`}
            </span>
          </div>
          <div className="h-2 sm:h-2.5 w-full rounded-sm bg-[#0c1016] border border-white/10 overflow-hidden relative">
            <div
              className="h-full bg-[#22c55e] transition-all duration-150"
              style={{ width: `${heroPct}%` }}
            />
          </div>
        </div>

        {/* Castle Vitality */}
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] mb-0.5 sm:mb-1">
            <span className="flex items-center gap-1 font-semibold text-[#e6dcc9] shrink-0">
              <Castle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#60a5fa]" aria-hidden="true" />
              {!touchMode && (
                <>
                  <span className="sm:hidden">NV.{hud.castleLevel}</span>
                  <span className="hidden sm:inline">CASTILLO Nv.{hud.castleLevel}</span>
                </>
              )}
            </span>
            <span className="font-mono-num font-bold text-[#fbf5e8] truncate">
              {hud.castleHp}/{hud.castleMaxHp}
            </span>
          </div>
          <div className="h-2 sm:h-2.5 w-full rounded-sm bg-[#0c1016] border border-white/10 overflow-hidden">
            <div
              className="h-full bg-[#3b82f6] transition-all duration-150"
              style={{ width: `${castlePct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Currencies + Quick Armory [T] & Army [Z] */}
      <div className="flex items-center justify-between pt-1 sm:pt-1.5 border-t border-white/10 text-xs">
        <div className="flex items-center gap-1" aria-label={`Oro: ${hud.gold}`}>
          <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#facc15]" aria-hidden="true" />
          <span className="font-mono-num text-xs sm:text-sm font-bold text-[#fde047]" data-testid="gold-count">
            {hud.gold}
          </span>
        </div>

        <button
          type="button"
          tabIndex={-1}
          data-testid="hud-armory-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenArmory();
          }}
          title={
            hud.pendingCrowns > 0
              ? `Abrir Armería (T) · +${hud.pendingCrowns} coronas provisionales (sobrevive la noche para asegurarlas)`
              : 'Abrir Armería / Tienda al instante (Tecla T)'
          }
          className="flex items-center gap-1 rounded bg-[#272013] hover:bg-[#3a2f1a] border border-[#d6b370]/35 px-1.5 py-0.5 sm:px-2 sm:py-1 text-[11px] font-bold text-[#fbbf24] cursor-pointer"
        >
          <Crown className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
          <span className="font-mono-num">{hud.crowns}</span>
          {hud.pendingCrowns > 0 && (
            <span
              data-testid="pending-crowns-badge"
              className="rounded bg-[#78350f] border border-[#fbbf24]/65 px-1 py-0.2 text-[9px] font-mono-num font-extrabold text-[#fef08a]"
            >
              +{hud.pendingCrowns}
            </span>
          )}
          {!touchMode && <span className="hidden sm:inline text-[10px] text-[#f3d286]">[T]</span>}
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMissions();
          }}
          title={`Elegir ejército de expedición y ver misiones (Tecla ${kl.army})`}
          className="flex items-center gap-1 rounded bg-[#1b2432] hover:bg-[#253246] px-1.5 py-0.5 sm:px-2 sm:py-1 text-[11px] font-semibold text-[#93c5fd] cursor-pointer"
        >
          <Users className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="font-mono-num">
            {hud.squadCount}/{hud.totalSoldiersAvailable}
          </span>
        </button>
      </div>

      {/* Supplies Capacity (Suministros) & Active War Banner Buff (Desktop only) */}
      {!touchMode && (
        <div className="hidden sm:flex items-center justify-between gap-2 text-[10px] pt-1 border-t border-white/8">
          <span
            data-testid="supplies-badge"
            title="Capacidad de Suministros para sostener tropas. Construye o mejora Granjas para ampliarla."
            className={`font-semibold ${
              hud.suppliesUsed > hud.suppliesMax
                ? 'text-[#f87171]'
                : hud.suppliesUsed >= hud.suppliesMax
                  ? 'text-[#fbbf24]'
                  : 'text-[#cbd5e1]'
            }`}
          >
            Suministros:{' '}
            <span className="font-mono-num font-bold">
              {hud.suppliesUsed}/{hud.suppliesMax}
            </span>
            {hud.suppliesUsed > hud.suppliesMax && (
              <> · -{armyUpkeepCost(hud.suppliesUsed, hud.suppliesMax)} oro al amanecer</>
            )}
          </span>
          {hud.warBannerBuffPct > 0 ? (
            <span className="px-1.5 py-0.5 rounded bg-[#422006] border border-[#f59e0b]/50 text-[#fde047] font-bold">
              +{hud.warBannerBuffPct}% Daño
            </span>
          ) : (
            <span className="text-[#94a3b8]">Granjas +Sum.</span>
          )}
        </div>
      )}

      {touchMode && hud.pendingLordUpgrades > 0 && (
        <button
          type="button"
          data-testid="touch-lord-levelup-btn"
          onClick={onOpenLordLevelUp}
          className="mt-1 w-full rounded bg-[#a16207] border border-[#fde047] px-2 py-1 text-[11px] font-bold text-[#fef9c3]"
        >
          ¡Elegir {hud.pendingLordUpgrades > 1 ? `${hud.pendingLordUpgrades} mejoras` : 'mejora'} del Señor!
        </button>
      )}

      {/* Phase 4 Compact Strip: Lord Level/XP (or [L] Upgrade), Relics (X/6), Commander & Dynamic Weather (Desktop only) */}
      {!touchMode && (
        <div className="hidden sm:block pt-1.5 border-t border-white/10 space-y-1.5 text-[10px]">
          <div className="flex items-center justify-between gap-2">
            {hud.pendingLordChoices.length > 0 ? (
              <button
                type="button"
                tabIndex={-1}
                data-testid="lord-levelup-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenLordLevelUp();
                }}
                className="rounded bg-[#a16207] hover:bg-[#ca8a04] border border-[#fde047] px-2 py-0.5 font-bold text-[#fef9c3] cursor-pointer whitespace-nowrap"
              >
                [L] ¡Elegir {hud.pendingLordUpgrades > 1 ? `${hud.pendingLordUpgrades} mejoras` : 'mejora'}!
              </button>
            ) : (
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[#e6dcc9] mb-0.5">
                  <span className="font-bold text-[#facc15]">Señor Nv.{hud.lordLevel}</span>
                  <span className="font-mono-num text-[#94a3b8]">
                    {hud.lordXp}/{hud.lordXpToNext}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-sm bg-[#0c1016] border border-white/10 overflow-hidden">
                  <div className="h-full bg-[#eab308]" style={{ width: `${lordXpPct}%` }} />
                </div>
              </div>
            )}

            <button
              type="button"
              tabIndex={-1}
              data-testid="relics-count-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMissions();
              }}
              title="Ver tus Reliquias activas en [Z]"
              className="rounded bg-[#1a1826] hover:bg-[#262138] border border-[#c084fc]/35 px-1.5 py-0.5 font-mono-num font-bold text-[#e9d5ff] cursor-pointer shrink-0"
            >
              Rel. {hud.relics.length}/{MAX_RELIC_SLOTS}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold" style={{ color: activeCommander.accentColor }}>
              {activeCommander.name}
            </span>
            <span
              data-testid="weather-badge"
              title={hud.weatherSummary}
              className="flex items-center gap-1 rounded bg-[#0e131b] border border-white/10 px-1.5 py-0.5 font-semibold shrink-0"
              style={{ color: activeWeather.accentColor }}
            >
              <WeatherIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{hud.weatherName}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
