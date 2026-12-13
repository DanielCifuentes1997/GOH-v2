import {
  AlertTriangle,
  Anchor,
  Bell,
  BookOpen,
  Castle,
  Check,
  CheckCircle2,
  Cloud,
  CloudRain,
  Coins,
  Crown,
  FastForward,
  Flag,
  Flame,
  Footprints,
  Hammer,
  Hand,
  Heart,
  Home,
  Lock,
  MapPin,
  Minus,
  Moon,
  Mountain,
  Music,
  Pause,
  Plus,
  RotateCcw,
  ScrollText,
  Shield,
  Sparkles,
  Sun,
  Sword,
  Swords,
  Target,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDINGS,
  BUILDING_ORDER,
  CASTLE_LEVELS,
  DIFFICULTIES,
  WEAPONS,
  WEAPON_ORDER,
} from '../game/config';
import {
  COMMANDERS,
  LORD_UPGRADES,
  MAX_RELIC_SLOTS,
  RELICS,
  WEATHERS,
} from '../game/phase4Data';
import {
  getBuildingActionCost,
  getCastleUpgradeCost,
  getControlKeyLabels,
  isBuildingUnlocked,
} from '../game/rules';
import type {
  AllyUnitType,
  BuildingCategory,
  BuildingType,
  FloatingNumberItem,
  HudSnapshot,
  MinimapSnapshot,
  SaveData,
  SquadOrder,
  WeaponId,
} from '../game/types';
import { MinimapCanvas } from './MinimapCanvas';

interface GameHUDProps {
  hud: HudSnapshot;
  save: SaveData;
  minimap: MinimapSnapshot | null;
  floatingNumbers: FloatingNumberItem[];
  missionsOpen: boolean;
  touchMode?: boolean;
  onToggleMissions: () => void;
  onOpenArmory: () => void;
  onSetUnitSquadCount: (unitType: AllyUnitType, count: number) => void;
  onSetAllSquad: (all: boolean) => void;
  onSetSquadOrder: (order: SquadOrder) => void;
  onTogglePlacementMode: () => void;
  onSailTo: (destId: 'main' | string) => void;
  onCloseBoatMenu: () => void;
  onStartNight: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onAttack: () => void;
  onTriggerSpecial: () => void;
  onTriggerCommanderSkill: () => void;
  onTriggerDash: () => void;
  onInteract: () => void;
  onConfirmPlacement: () => void;
  onOpenLordLevelUp: () => void;
  onToggleSpeed: () => void;
  onToggleAutoAttack: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onOpenCodex: () => void;
  onBuildOnFoundation: (type: BuildingType) => void;
  onUpgradeFoundation: () => void;
  onCloseFoundation: () => void;
}

const BUILDING_GROUPS: Array<{ key: BuildingCategory; label: string; colorClass: string }> = [
  { key: 'economy', label: 'Economía', colorClass: 'text-[#fde047]' },
  { key: 'defense', label: 'Defensa', colorClass: 'text-[#93c5fd]' },
  { key: 'army', label: 'Ejército (Expediciones y Defensa)', colorClass: 'text-[#86efac]' },
];

const SQUAD_ORDER_OPTIONS: Array<{
  id: SquadOrder;
  keyHint: string;
  label: string;
  activeClass: string;
}> = [
  { id: 'follow', keyHint: 'E', label: 'Seguir', activeClass: 'bg-[#1d4ed8] text-white border-[#60a5fa]' },
  { id: 'charge', keyHint: 'X', label: 'Cargar', activeClass: 'bg-[#b91c1c] text-white border-[#f87171]' },
  { id: 'hold', keyHint: 'H', label: 'Mantener', activeClass: 'bg-[#047857] text-white border-[#34d399]' },
  { id: 'retreat', keyHint: 'J', label: 'Retirada', activeClass: 'bg-[#a16207] text-white border-[#facc15]' },
];

export function GameHUD({
  hud,
  save,
  minimap,
  floatingNumbers,
  missionsOpen,
  touchMode = false,
  onToggleMissions,
  onOpenArmory,
  onSetUnitSquadCount,
  onSetAllSquad,
  onSetSquadOrder,
  onTogglePlacementMode,
  onSailTo,
  onCloseBoatMenu,
  onStartNight,
  onSelectWeapon,
  onAttack,
  onTriggerSpecial,
  onTriggerCommanderSkill,
  onTriggerDash,
  onInteract,
  onConfirmPlacement,
  onOpenLordLevelUp,
  onToggleSpeed,
  onToggleAutoAttack,
  onTogglePause,
  onToggleMute,
  onToggleMusic,
  onOpenCodex,
  onBuildOnFoundation,
  onUpgradeFoundation,
  onCloseFoundation,
}: GameHUDProps) {
  const kl = getControlKeyLabels(hud.controlScheme);
  const heroPct = Math.max(0, Math.min(100, (hud.heroHp / Math.max(1, hud.heroMaxHp)) * 100));
  const castlePct = Math.max(0, Math.min(100, (hud.castleHp / Math.max(1, hud.castleMaxHp)) * 100));
  const bossPct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));
  const lordXpPct = Math.max(0, Math.min(100, (hud.lordXp / Math.max(1, hud.lordXpToNext)) * 100));
  const activeWeaponCfg = WEAPONS[hud.equippedWeapon];
  const activeCommander = COMMANDERS[hud.commanderId] ?? COMMANDERS.aldric;
  const activeWeather = WEATHERS[hud.weatherId] ?? WEATHERS.clear;
  const completedMissionsCount = hud.missions.filter((m) => m.completed).length;
  const WeatherIcon =
    hud.weatherId === 'rain'
      ? CloudRain
      : hud.weatherId === 'fog'
        ? Cloud
        : hud.weatherId === 'blood_moon'
          ? Flame
          : Sun;

  const weaponIcon = (id: WeaponId) => {
    if (id === 'sword') return <Sword className="w-4 h-4" aria-hidden="true" />;
    if (id === 'bow') return <Target className="w-4 h-4" aria-hidden="true" />;
    return <Sparkles className="w-4 h-4" aria-hidden="true" />;
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      {/* Low-HP subtle peripheral danger vignette */}
      {heroPct > 0 && heroPct < 30 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(220, 38, 38, 0.42)',
          }}
        />
      )}

      {/* Floating Screen-Projected Numbers */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {floatingNumbers.map((item) => {
          const cls =
            item.kind === 'crit'
              ? 'text-[#fde047] text-lg font-extrabold'
              : item.kind === 'gold'
                ? 'text-[#facc15] text-sm font-bold'
                : item.kind === 'crown'
                  ? 'text-[#fbbf24] text-sm font-extrabold'
                  : item.kind === 'heal'
                    ? 'text-[#4ade80] text-sm font-bold'
                    : 'text-white text-sm font-bold';
          return (
            <div
              key={item.id}
              className={`absolute font-mono-num hud-text-stroke animate-float-number whitespace-nowrap ${cls}`}
              style={{ left: item.x, top: item.y }}
            >
              {item.text}
            </div>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* TOP ROW: Left Stats | Center Phase & Boss | Right Minimap         */}
      {/* ================================================================= */}
      <div
        className={`flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5 ${
          touchMode ? 'p-2' : 'sm:gap-4 p-2.5 sm:p-5'
        }`}
        style={
          touchMode
            ? {
                paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
                paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
              }
            : undefined
        }
      >
        {/* TOP-LEFT: Hero HP, Castle HP, Gold, Crowns, Location & Army */}
        <div
          className={`bastion-panel-soft pointer-events-auto rounded-xl order-2 sm:order-1 ${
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
                  hud.suppliesUsed >= hud.suppliesMax ? 'text-[#fbbf24]' : 'text-[#cbd5e1]'
                }`}
              >
                Suministros:{' '}
                <span className="font-mono-num font-bold">
                  {hud.suppliesUsed}/{hud.suppliesMax}
                </span>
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
                    [L] ¡Subir Nv.{hud.lordLevel}!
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

        {/* TOP-CENTER: Day / Night Indicator, Controls, Wave Preview & Boss Bar */}
        <div className="flex flex-col items-center gap-1.5 sm:gap-2 w-full sm:w-auto max-w-[560px] order-1 sm:order-2">
          <div className="bastion-panel-soft pointer-events-auto rounded-xl px-2.5 py-1.5 sm:px-4 sm:py-2 w-full sm:w-auto flex items-center justify-between sm:justify-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              {hud.phase === 'night' ? (
                <Moon className="w-4 h-4 text-[#93c5fd] shrink-0" aria-hidden="true" />
              ) : (
                <Sun className="w-4 h-4 text-[#facc15] shrink-0" aria-hidden="true" />
              )}
              <span className="font-display text-xs sm:text-base font-bold tracking-wide text-[#fbf5e8] whitespace-nowrap truncate">
                {hud.phase === 'day' ? (
                  <>
                    DÍA {hud.night}
                    {hud.isInfinite ? '' : `/${hud.totalNights}`}
                    {!touchMode && <span className="hidden sm:inline"> — Prepárate</span>}
                  </>
                ) : hud.phase === 'dawn' ? (
                  `AMANECER ${hud.night}`
                ) : (
                  <>
                    NOCHE {hud.night}
                    {hud.isInfinite ? '' : `/${hud.totalNights}`} · {hud.enemiesRemaining}
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 pl-2 border-l border-white/12 shrink-0">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleSpeed();
                }}
                aria-label={`Velocidad ${hud.gameSpeed}x`}
                className={`h-7 sm:h-8 px-1.5 sm:px-2 rounded-md text-xs font-mono-num font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  hud.gameSpeed === 2
                    ? 'bg-[#c88d2c] text-[#161108]'
                    : 'bg-[#1c232e] text-[#e2d8c5] hover:bg-[#273040]'
                }`}
              >
                <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
                {hud.gameSpeed}x
              </button>

              {!touchMode && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleAutoAttack();
                  }}
                  aria-label={hud.autoAttack ? 'Desactivar auto-ataque' : 'Activar auto-ataque'}
                  title="Auto-ataque inteligente"
                  className={`hidden sm:inline-flex items-center h-8 px-2 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    hud.autoAttack
                      ? 'bg-[#1f4d36] text-[#86efac] border border-[#4ade80]/35'
                      : 'bg-[#1c232e] text-[#94a3b8]'
                  }`}
                >
                  Auto
                </button>
              )}

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-codex-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenCodex();
                }}
                aria-label="Abrir Guía Rápida y Códice (Tecla G)"
                title="Guía Rápida y Códice (Tecla G)"
                className={`rounded-md bg-[#231d14] hover:bg-[#32291c] border border-[#d6b370]/35 text-[#fde68a] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                  touchMode ? 'h-7 w-7' : 'h-7 sm:h-8 px-2'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-[#f0c76e]" aria-hidden="true" />
                {!touchMode && <span className="hidden sm:inline">[G] Guía</span>}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                aria-label="Pausar juego"
                className="h-7 w-7 sm:h-8 sm:w-8 rounded-md bg-[#1c232e] hover:bg-[#273040] text-[#e2d8c5] flex items-center justify-center cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="toggle-music-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMusic();
                }}
                aria-label={hud.musicMuted ? 'Activar música' : 'Silenciar música'}
                title={hud.musicMuted ? 'Activar música adaptativa' : 'Silenciar música adaptativa'}
                className={`hidden sm:flex h-8 w-8 rounded-md items-center justify-center cursor-pointer ${
                  hud.musicMuted
                    ? 'bg-[#2a181b] text-[#f87171]'
                    : 'bg-[#1c232e] hover:bg-[#273040] text-[#f0c76e]'
                }`}
              >
                <Music className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={hud.muted ? `Activar sonido (Tecla ${kl.mute})` : `Silenciar sonido (Tecla ${kl.mute})`}
                className="h-7 w-7 sm:h-8 sm:w-8 rounded-md bg-[#1c232e] hover:bg-[#273040] text-[#e2d8c5] flex items-center justify-center cursor-pointer"
              >
                {hud.muted ? <VolumeX className="w-3.5 h-3.5 text-[#f87171]" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Incoming Night Wave Preview — ONLY shown on desktop while in safe village (Tier 0) & no Boss active! */}
          {!touchMode &&
            hud.phase === 'day' &&
            hud.incomingSummary.length > 0 &&
            hud.locationKind === 'main' &&
            hud.dangerZone.tier === 0 &&
            !hud.bossActive && (
              <div className="hidden sm:flex flex-col items-center gap-1">
                <div className="rounded-md bg-[#0e131b]/88 border border-[#d6b370]/22 px-3 py-1 text-[11px] text-[#f3ead8] text-center flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
                  <span>
                    <span className="text-[#fca5a5] font-semibold">Próxima horda: </span>
                    {hud.incomingSummary.map((item, idx) => (
                      <span key={item.type}>
                        {idx > 0 && <span aria-hidden="true"> · </span>}
                        <span>{item.name}</span>{' '}
                        <span className="font-mono-num font-bold text-[#fde047]">×{item.count}</span>
                      </span>
                    ))}
                  </span>
                  <span className="text-[#93c5fd] font-semibold">· Cofres en {hud.chestRespawnInDays}d</span>
                </div>

                {hud.adaptationNotice && (
                  <div
                    data-testid="adaptation-notice"
                    className="rounded-md bg-[#3b1510]/92 border border-[#f59e0b]/55 px-3 py-0.5 text-[11px] font-semibold text-[#fde68a] text-center"
                  >
                    Adaptación (~30%): {hud.adaptationNotice}
                  </div>
                )}
              </div>
            )}

          {/* Slim 3-Phase Boss HP Bar (Only shows for Night Boss or Nearby Wild Boss <=28m!) */}
          {hud.bossActive && (
            <div data-testid="boss-hp-bar" className="bastion-panel w-full max-w-[420px] rounded-lg px-3.5 py-2">
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-display font-bold tracking-wider text-[#fca5a5] truncate">
                    {hud.bossName.toUpperCase()}
                  </span>
                  <span
                    data-testid="boss-phase-badge"
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                      hud.bossPhase === 3
                        ? 'bg-[#991b1b] text-[#fef08a] border border-[#f87171]/60'
                        : hud.bossPhase === 2
                          ? 'bg-[#78350f] text-[#fde68a] border border-[#f59e0b]/50'
                          : 'bg-[#29171a] text-[#fca5a5] border border-[#ef4444]/35'
                    }`}
                  >
                    F{hud.bossPhase}/3{hud.bossPhase === 3 ? ' · FURIA' : ''}
                  </span>
                </div>
                <span className="font-mono-num font-bold text-white shrink-0">
                  {hud.bossHp}/{hud.bossMaxHp}
                </span>
              </div>
              <div className="relative h-2.5 w-full rounded-sm bg-[#160b0d] border border-[#ef4444]/40 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.bossPhase === 3 ? 'bg-[#ef4444]' : hud.bossPhase === 2 ? 'bg-[#ea580c]' : 'bg-[#dc2626]'
                  }`}
                  style={{ width: `${bossPct}%` }}
                />
                <div className="absolute inset-y-0 left-[33.3%] w-px bg-black/75 pointer-events-none" />
                <div className="absolute inset-y-0 left-[66.6%] w-px bg-black/75 pointer-events-none" />
              </div>
            </div>
          )}

          {/* Compact Single-Line Transient Notification (suppressed during boss fights unless boss-phase!) */}
          {hud.bannerMessage &&
            (!hud.bossActive || /FASE|JEFE/i.test(hud.bannerMessage)) && (
              <div
                className={`bastion-panel-soft rounded-md font-semibold text-[#f7e5b7] tracking-wide text-center ${
                  touchMode
                    ? 'px-2.5 py-0.5 text-[10px] max-w-[300px] truncate'
                    : 'px-3.5 py-1 text-[11px]'
                }`}
              >
                {hud.bannerMessage}
              </div>
            )}
        </div>

        {/* TOP-RIGHT: Real-Time 2D Canvas Minimap */}
        <div className="hidden sm:block sm:order-3">
          <MinimapCanvas data={minimap} compact={touchMode} />
        </div>
      </div>

      {/* ================================================================= */}
      {/* MISSIONS & COMBINED-ARMS ARMY MODAL (Toggle via Z or HUD)         */}
      {/* ================================================================= */}
      {missionsOpen && (
        <div
          data-modal-open="true"
          className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/74 p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Misiones y Ejército"
        >
          <div className="bastion-panel w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">
                  Misiones y Ejército [{kl.army}]
                </h2>
                <p className="text-[11px] text-[#b8ae9c] truncate">
                  Cofres rellenan en <span className="text-[#fde047] font-bold">{hud.chestRespawnInDays} día(s)</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleMissions}
                aria-label="Cerrar misiones"
                className="bastion-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
            {/* Phase 4: Active Commander, Lord Upgrades & 6-Slot Relics Tray */}
            <div
              data-testid="relics-tray-panel"
              className="rounded-lg bg-[#161421] border border-[#c084fc]/30 p-3 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: activeCommander.accentColor }}>
                    <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {activeCommander.name} — {activeCommander.passiveLabel}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#cbd5e1] mt-0.5">
                    Señor Nv.{hud.lordLevel} ({hud.lordXp}/{hud.lordXpToNext} XP) · Clima:{' '}
                    <span style={{ color: activeWeather.accentColor }} className="font-semibold">
                      {hud.weatherName}
                    </span>{' '}
                    ({hud.weatherSummary})
                  </div>
                </div>
                <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded bg-[#0e1019] border border-[#c084fc]/35 text-[#e9d5ff]">
                  Reliquias {hud.relics.length}/{MAX_RELIC_SLOTS}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {Array.from({ length: MAX_RELIC_SLOTS }).map((_, slotIdx) => {
                  const relicId = hud.relics[slotIdx];
                  if (!relicId) {
                    return (
                      <div
                        key={`empty-${slotIdx}`}
                        className="rounded-md border border-dashed border-white/12 bg-[#0d1017] px-2.5 py-2 text-[10px] text-[#64748b]"
                      >
                        Ranura {slotIdx + 1} · Vacía (Jefes / Cofres)
                      </div>
                    );
                  }
                  const rel = RELICS[relicId];
                  const rarityBorder =
                    rel.rarity === 'legendary'
                      ? 'border-[#f59e0b]/60 bg-[#231a0d]'
                      : rel.rarity === 'rare'
                        ? 'border-[#60a5fa]/50 bg-[#111b2a]'
                        : 'border-[#d6b370]/30 bg-[#151822]';
                  const rarityText =
                    rel.rarity === 'legendary'
                      ? 'text-[#fde047]'
                      : rel.rarity === 'rare'
                        ? 'text-[#93c5fd]'
                        : 'text-[#e2d8c5]';
                  return (
                    <div
                      key={relicId}
                      data-relic-slot={relicId}
                      title={rel.description}
                      className={`rounded-md border px-2.5 py-1.5 ${rarityBorder}`}
                    >
                      <div className={`text-[11px] font-bold truncate ${rarityText}`}>{rel.name}</div>
                      <div className="text-[10px] text-[#cbd5e1] truncate">{rel.shortEffect}</div>
                    </div>
                  );
                })}
              </div>

              {Object.keys(hud.lordUpgrades).length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
                  <span className="text-[10px] font-bold uppercase text-[#facc15]">Mejoras del Señor:</span>
                  {(Object.entries(hud.lordUpgrades) as Array<[keyof typeof LORD_UPGRADES, number]>).map(
                    ([upId, stacks]) => (
                      <span
                        key={upId}
                        className="rounded bg-[#1f1c12] border border-[#facc15]/35 px-2 py-0.5 text-[10px] font-semibold text-[#fef08a]"
                      >
                        {LORD_UPGRADES[upId].name} ×{stacks}
                      </span>
                    ),
                  )}
                </div>
              )}
            </div>

            {/* Combined-Arms Expedition Army Selector */}
            <div className="mt-3.5 rounded-lg bg-[#131924] border border-[#60a5fa]/30 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#e0f2fe] flex items-center gap-2 flex-wrap">
                    <Users className="w-4 h-4 text-[#60a5fa]" aria-hidden="true" />
                    <span>
                      Ejército de Casa Vaelor ({hud.squadCount}/{hud.totalSoldiersAvailable})
                    </span>
                    <span className="text-[11px] font-mono-num px-2 py-0.5 rounded bg-[#0e131c] border border-white/12 text-[#fde047]">
                      Suministros {hud.suppliesUsed}/{hud.suppliesMax}
                    </span>
                  </div>
                  <p className="text-xs text-[#b8ae9c] mt-0.5">
                    12 tropas icónicas (1★–3★). Elige quién te escolta en mapa, cuevas e islas; el resto defiende tu pueblo.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={hud.totalSoldiersAvailable <= 0}
                    onClick={() => onSetAllSquad(true)}
                    className="bastion-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    disabled={hud.squadCount <= 0}
                    onClick={() => onSetAllSquad(false)}
                    className="bastion-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Ninguno
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {hud.armySquad.map((row) => (
                  <div
                    key={row.type}
                    data-testid={`army-row-${row.type}`}
                    className={`rounded-md border px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                      row.available > 0
                        ? 'bg-[#0e131c] border-[#60a5fa]/25'
                        : 'bg-[#0b0f16] border-white/8 opacity-65'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#fbf5e8] truncate flex items-center gap-1.5">
                        <span className="truncate">{row.label}</span>
                        {row.starLevel > 0 && (
                          <span className="text-[10px] font-bold text-[#facc15] shrink-0">
                            {'★'.repeat(row.starLevel)}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#94a3b8] truncate">
                        {row.roleTag}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={row.selected <= 0}
                        onClick={() => onSetUnitSquadCount(row.type, row.selected - 1)}
                        aria-label={`Reducir ${row.label}`}
                        className="bastion-btn-secondary h-6 w-6 rounded flex items-center justify-center cursor-pointer disabled:opacity-35"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono-num text-[11px] font-bold text-[#fbf5e8] min-w-[34px] text-center">
                        {row.selected}/{row.available}
                      </span>
                      <button
                        type="button"
                        disabled={row.selected >= row.available}
                        onClick={() => onSetUnitSquadCount(row.type, row.selected + 1)}
                        aria-label={`Aumentar ${row.label}`}
                        className="bastion-btn-secondary h-6 w-6 rounded flex items-center justify-center cursor-pointer disabled:opacity-35"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Tactical Orders inside Army Modal */}
              <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#cbd5e1]">
                  Orden táctica activa para la escolta:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SQUAD_ORDER_OPTIONS.map((opt) => {
                    const active = hud.squadOrder === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSetSquadOrder(opt.id)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                          active
                            ? opt.activeClass
                            : 'bg-[#0e131c] border-white/15 text-[#cbd5e1] hover:bg-[#1a2232]'
                        }`}
                      >
                        [{opt.keyHint}] {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Progressive Missions List */}
            <div className="mt-4 space-y-2.5">
              {hud.missions.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg border p-3.5 ${
                    m.completed
                      ? 'bg-[#112018] border-[#4ade80]/35'
                      : m.unlocked
                        ? 'bg-[#12161d] border-[#d6b370]/28'
                        : 'bg-[#0f1319] border-white/10 opacity-65'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {m.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" aria-hidden="true" />
                        ) : !m.unlocked ? (
                          <Lock className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" aria-hidden="true" />
                        ) : (
                          <Flame className="w-4 h-4 text-[#f59e0b] shrink-0" aria-hidden="true" />
                        )}
                        <h3 className="text-sm font-bold text-[#fbf5e8]">{m.title}</h3>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#1d2430] text-[#f0c76e]">
                          {m.locationLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[#b8ae9c] mt-1">{m.description}</p>
                      <div className="text-[11px] font-semibold text-[#93c5fd] mt-1.5">{m.progressText}</div>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <div className="font-mono-num text-xs font-bold text-[#fde047]">+{m.rewardGold} Oro</div>
                      <div className="font-mono-num text-xs font-bold text-[#f59e0b]">+{m.rewardCrowns} Coronas</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* BOAT TRAVEL DESTINATION MODAL (Triggered at Harbor Dock via C)    */}
      {/* ================================================================= */}
      {hud.boatMenuOpen && (
        <div
          data-modal-open="true"
          className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/74 p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Viaje en Barco"
        >
          <div className="bastion-panel w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
              <div className="flex items-center gap-2 min-w-0">
                <Anchor className="w-4 h-4 sm:w-5 sm:h-5 text-[#f0c76e] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#fbf5e8] truncate">
                    Puerto del Alba — Barco
                  </h2>
                  <p className="text-[11px] text-[#b8ae9c] truncate">
                    Viajan contigo: <span className="font-bold text-[#93c5fd]">{hud.squadCount} tropas</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseBoatMenu}
                aria-label="Cerrar menú del barco"
                className="bastion-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4 space-y-2">
              {hud.boatOptions.map((opt) => {
                const isCurrent = opt.isHome
                  ? hud.locationKind === 'main'
                  : hud.locationKind === 'island' && hud.locationLabel === opt.name;
                return (
                  <div
                    key={opt.id}
                    className="rounded-lg bg-[#12161d] border border-[#d6b370]/26 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#fbf5e8] flex items-center gap-2">
                        <span>{opt.name}</span>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#1d2430] text-[#f0c76e]">
                          {opt.difficultyLabel}
                        </span>
                      </div>
                      <div className="text-xs text-[#b8ae9c] mt-0.5">
                        {!opt.unlocked ? `Se desbloquea en la Noche ${opt.unlockNight}` : opt.description}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!opt.unlocked || isCurrent}
                      onClick={() => onSailTo(opt.id)}
                      className={`rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
                        isCurrent
                          ? 'bg-[#1b222c] text-[#86efac] border border-[#4ade80]/30 cursor-default'
                          : opt.unlocked
                            ? 'bastion-btn-primary'
                            : 'bg-[#1a1f28] text-[#64748b] cursor-not-allowed'
                      }`}
                    >
                      {isCurrent ? 'Aquí' : opt.unlocked ? 'Zarpar' : `Noche ${opt.unlockNight}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* CONTEXTUAL BUILD / UPGRADE PANEL (Opened via [C] or Click)        */}
      {/* ================================================================= */}
      {hud.selectedFoundation && !missionsOpen && (
        <div
          data-testid="build-menu-panel"
          className={
            touchMode
              ? 'fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/68 p-2 sm:p-4'
              : 'fixed bottom-24 left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[min(760px,95vw)]'
          }
        >
          <div className="bastion-panel w-full max-w-3xl max-h-[90dvh] sm:max-h-[76dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
            <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 border-b border-[#d6b370]/25 bg-[#121720]">
              <div className="min-w-0">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#fbf5e8] truncate">
                  {hud.selectedFoundation.isCastle
                    ? `Castillo Central (Nivel ${hud.selectedFoundation.level}/3)`
                    : hud.selectedFoundation.buildingType
                      ? `${BUILDINGS[hud.selectedFoundation.buildingType].name} (Nivel ${hud.selectedFoundation.level}/3)`
                      : 'Cimiento de Construcción (18 Edificios)'}
                </h3>
                <p className="text-[11px] text-[#b8ae9c] truncate">
                  {hud.selectedFoundation.isCastle
                    ? 'Mejorarlo aumenta vida, oro por amanecer, suministros y torreta.'
                    : hud.selectedFoundation.buildingType
                      ? `Vida: ${hud.selectedFoundation.hp}/${hud.selectedFoundation.maxHp} · Si cae en la noche se pierde.`
                      : `Suministros: ${hud.suppliesUsed}/${hud.suppliesMax} · Oro disponible: ${hud.gold}g`}
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseFoundation}
                aria-label="Cerrar menú de construcción"
                className="bastion-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3.5 py-2.5 sm:px-4 sm:py-3">

            {/* Case A: Castle Upgrade */}
            {hud.selectedFoundation.isCastle && (
              <div className="mt-3 flex items-center justify-between gap-4">
                {(() => {
                  const cost = getCastleUpgradeCost(
                    hud.selectedFoundation.level,
                    hud.difficulty,
                    hud.buildingCostMult,
                  );
                  const nextStats = cost !== null ? CASTLE_LEVELS[hud.selectedFoundation.level] : null;
                  if (cost === null || !nextStats) {
                    return <div className="text-xs text-[#86efac] font-semibold">Castillo en Nivel Máximo (Nv.3)</div>;
                  }
                  const canAfford = hud.gold >= cost;
                  return (
                    <>
                      <div className="text-xs text-[#d6cbb8] space-y-0.5">
                        <div>
                          Siguiente Nivel ({hud.selectedFoundation.level + 1}): Vida{' '}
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
                            ? 'bastion-btn-primary'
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

            {/* Case B: Empty Foundation -> 11 Buildings grouped by Economía / Defensa / Ejército */}
            {!hud.selectedFoundation.isCastle && !hud.selectedFoundation.buildingType && (
              <div className="mt-3 space-y-3">
                {BUILDING_GROUPS.map((grp) => {
                  const groupItems = BUILDING_ORDER.filter((b) => BUILDINGS[b].category === grp.key);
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
            {!hud.selectedFoundation.isCastle && hud.selectedFoundation.buildingType && (
              <div className="mt-3 flex items-center justify-between gap-4">
                {(() => {
                  const bType = hud.selectedFoundation.buildingType!;
                  const cost = getBuildingActionCost(
                    bType,
                    hud.selectedFoundation.level,
                    hud.difficulty,
                    hud.buildingCostMult,
                  );
                  if (cost === null) {
                    return <div className="text-xs text-[#86efac] font-semibold">Edificio en Nivel Máximo (Nv.3)</div>;
                  }
                  const nextStats = BUILDINGS[bType].levels[hud.selectedFoundation.level];
                  const canAfford = hud.gold >= cost;
                  const nextStar = '★'.repeat(hud.selectedFoundation.level + 1);
                  const unitUpgradeLabel = nextStats.unitRoster
                    ? ` · ${nextStar} ${nextStats.soldierCount ?? 0} Tropas`
                    : '';
                  return (
                    <>
                      <div className="text-xs text-[#d6cbb8]">
                        Nivel {hud.selectedFoundation.level + 1}: Vida{' '}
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
                            ? 'bastion-btn-primary'
                            : 'bg-[#1c222b] text-[#7c8594] border border-white/10 cursor-not-allowed'
                        }`}
                      >
                        Mejorar a Nv.{hud.selectedFoundation.level + 1} · {cost} Oro
                      </button>
                    </>
                  );
                })()}
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* BOTTOM-CENTER: Desktop Action Bar (100% 1-Click Mouse + Keycaps)  */}
      {/* ================================================================= */}
      {!touchMode && (
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[98vw]">
        {/* Contextual 1-Click Placement Confirm/Cancel OR 1-Click Interact Button */}
        {!hud.selectedFoundation && !hud.boatMenuOpen && !missionsOpen && hud.placingFoundation && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="desktop-confirm-placement-btn"
              disabled={!hud.placementValid}
              onClick={(e) => {
                e.currentTarget.blur();
                onConfirmPlacement();
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                hud.placementValid
                  ? 'bg-[#065f46] hover:bg-[#047857] border-[#34d399] text-[#ecfdf5] cursor-pointer shadow-lg'
                  : 'bg-[#2a1618] border-[#ef4444]/50 text-[#fca5a5] cursor-not-allowed'
              }`}
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {hud.placementValid
                  ? `[${kl.confirmFoundation}] Colocar Cimiento (${hud.foundationCost}g)`
                  : `No válido: ${hud.placementReason ?? 'Terreno bloqueado'}`}
              </span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePlacementMode();
              }}
              className="rounded-lg bg-[#271619] hover:bg-[#3b1c22] border border-[#f87171]/50 px-3 py-1.5 text-xs font-bold text-[#fecaca] flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>[{kl.foundation}] Cancelar</span>
            </button>
          </div>
        )}

        {!hud.placingFoundation &&
          hud.nearbyInteractHint &&
          !hud.selectedFoundation &&
          !hud.boatMenuOpen &&
          !missionsOpen &&
          (hud.nearbyInteractHint.startsWith('🔒') || hud.nearbyInteractHint.includes('Se desbloquea') ? (
            <div
              data-testid="interact-hint"
              className="bastion-panel-soft rounded-md px-3.5 py-1 text-xs font-semibold text-[#fca5a5] border-[#ef4444]/45"
            >
              {hud.nearbyInteractHint}
            </div>
          ) : (
            <button
              type="button"
              tabIndex={-1}
              data-testid="interact-hint"
              onClick={(e) => {
                e.currentTarget.blur();
                onInteract();
              }}
              className="pointer-events-auto rounded-lg bg-[#c88d2c] hover:bg-[#d99d38] border border-[#fef08a]/70 px-3.5 py-1.5 text-xs font-extrabold text-[#161108] flex items-center gap-1.5 shadow-lg cursor-pointer transition-colors"
            >
              <Hand className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{hud.nearbyInteractHint}</span>
            </button>
          ))}

        {/* 1-Click Call Escort shortcut when soldiers are waiting at base */}
        {hud.totalSoldiersAvailable > 0 &&
          hud.squadCount === 0 &&
          !hud.selectedFoundation &&
          !hud.boatMenuOpen &&
          !missionsOpen && (
            <div className="bastion-panel-soft pointer-events-auto rounded-lg px-2 py-1 flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                data-testid="call-escort-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSetAllSquad(true);
                  onSetSquadOrder('follow');
                }}
                className="rounded-md bg-[#1d4ed8] hover:bg-[#2563eb] border border-[#60a5fa]/70 px-3 py-1 text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Llamar Escolta ({hud.totalSoldiersAvailable})</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMissions();
                }}
                className="rounded-md bg-[#141a24] hover:bg-[#1f2837] border border-white/12 px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] cursor-pointer whitespace-nowrap"
              >
                Elegir tropas [{kl.army}]
              </button>
            </div>
          )}

        {/* Real-Time 1-Click Tactical Escort Orders Strip shown whenever escort troops exist */}
        {hud.squadCount > 0 && !hud.selectedFoundation && !hud.boatMenuOpen && !missionsOpen && (
          <div
            data-testid="squad-orders-bar"
            className="bastion-panel-soft pointer-events-auto rounded-lg px-2 py-1 flex items-center gap-1"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#93c5fd] px-1.5 flex items-center gap-1 whitespace-nowrap">
              <Users className="w-3 h-3" aria-hidden="true" />
              Escolta ({hud.squadCount})
            </span>
            {SQUAD_ORDER_OPTIONS.map((opt) => {
              const active = hud.squadOrder === opt.id;
              const orderKey = kl.orders[opt.id];
              return (
                <button
                  key={opt.id}
                  type="button"
                  tabIndex={-1}
                  data-testid={`order-btn-${opt.id}`}
                  data-active={active ? 'true' : 'false'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSetSquadOrder(opt.id);
                  }}
                  className={`rounded-md border px-2 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                    active
                      ? opt.activeClass
                      : 'bg-[#141a24] border-white/12 text-[#d6cbb8] hover:bg-[#1f2837]'
                  }`}
                >
                  {opt.id === 'follow' && <Footprints className="w-3 h-3" aria-hidden="true" />}
                  {opt.id === 'charge' && <Swords className="w-3 h-3" aria-hidden="true" />}
                  {opt.id === 'hold' && <Flag className="w-3 h-3" aria-hidden="true" />}
                  {opt.id === 'retreat' && <RotateCcw className="w-3 h-3" aria-hidden="true" />}
                  <span>
                    [{orderKey}] {opt.label}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              tabIndex={-1}
              data-testid="dismiss-escort-btn"
              title="Enviar escolta de vuelta a defender el bastión"
              onClick={(e) => {
                e.currentTarget.blur();
                onSetAllSquad(false);
              }}
              className="rounded-md border border-white/12 bg-[#1a202c] hover:bg-[#273142] px-2 py-1 text-[11px] font-semibold text-[#cbd5e1] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Home className="w-3 h-3" aria-hidden="true" />
              <span>Base</span>
            </button>
          </div>
        )}

        <div className="flex flex-wrap xl:flex-nowrap items-center justify-center gap-1.5 pointer-events-auto">
          {/* Weapons Switcher (1 / 2 / 3) */}
          <div className="bastion-panel-soft rounded-xl p-1 flex items-center gap-1">
            {WEAPON_ORDER.map((wId) => {
              const cfg = WEAPONS[wId];
              const unlocked = save.weaponsUnlocked[wId];
              const active = hud.equippedWeapon === wId;
              return (
                <button
                  key={wId}
                  type="button"
                  tabIndex={-1}
                  disabled={!unlocked}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectWeapon(wId);
                  }}
                  aria-label={`${cfg.name} (Tecla ${cfg.keyHint})`}
                  className={`relative rounded-lg px-2 py-2 flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#c88d2c] text-[#161108] font-bold'
                      : unlocked
                        ? 'bg-[#181e27] text-[#e4dac6] hover:bg-[#232b37]'
                        : 'bg-[#12161d] text-[#64748b] cursor-not-allowed'
                  }`}
                >
                  <span className="font-mono-num text-[10px] opacity-80">[{cfg.keyHint}]</span>
                  {unlocked ? weaponIcon(wId) : <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {/* Combat Actions: Atacar | Especial | Dash | Comandante */}
          <div className="bastion-panel-soft rounded-xl p-1 flex items-center gap-1">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onAttack();
              }}
              aria-label={`Atacar objetivo automático (${kl.attack})`}
              className="rounded-lg bg-[#241c17] hover:bg-[#332720] border border-[#f59e0b]/35 px-2 py-2 text-xs font-semibold text-[#fde68a] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Swords className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
              <span>[{kl.attack}] Atacar</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerSpecial();
              }}
              aria-label={`Habilidad Especial: ${activeWeaponCfg.specialName} (${kl.special})`}
              className="relative overflow-hidden rounded-lg bg-[#192231] hover:bg-[#223045] border border-[#60a5fa]/35 px-2.5 py-2 text-xs font-semibold text-[#e0f2fe] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5 text-[#38bdf8]" aria-hidden="true" />
              <span>[{kl.special}] {activeWeaponCfg.specialName}</span>
              {hud.specialCooldown > 0 && (
                <span className="font-mono-num text-[#facc15] font-bold">{hud.specialCooldown.toFixed(1)}s</span>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerDash();
              }}
              aria-label={`Dash rápido (${kl.dash})`}
              className="relative overflow-hidden rounded-lg bg-[#192228] hover:bg-[#23303a] border border-white/15 px-2 py-2 text-xs font-semibold text-[#e6dcc9] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Wind className="w-3.5 h-3.5 text-[#f0c76e]" aria-hidden="true" />
              <span>[{kl.dash}] Dash</span>
              {hud.dashCooldown > 0 && (
                <span className="font-mono-num text-[#facc15] font-bold">{hud.dashCooldown.toFixed(1)}s</span>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="commander-skill-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerCommanderSkill();
              }}
              aria-label={`Habilidad de Comandante: ${hud.commanderSkillName} (${kl.commander})`}
              className={`relative overflow-hidden rounded-lg border px-2 py-2 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                hud.commanderBuffTimer > 0
                  ? 'bg-[#422006] border-[#facc15] text-[#fef08a]'
                  : 'bg-[#21192e] hover:bg-[#2d2140] border-[#c084fc]/40 text-[#f3e8ff]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#e879f9]" aria-hidden="true" />
              <span>[{kl.commander}] {hud.commanderSkillName}</span>
              {hud.commanderBuffTimer > 0 ? (
                <span className="font-mono-num text-[#4ade80] font-bold">{hud.commanderBuffTimer.toFixed(0)}s</span>
              ) : hud.commanderSkillCooldown > 0 ? (
                <span className="font-mono-num text-[#facc15] font-bold">
                  {hud.commanderSkillCooldown.toFixed(0)}s
                </span>
              ) : null}
            </button>
          </div>

          {/* Place Foundation, Missions/Army, Armory */}
          <div className="bastion-panel-soft rounded-xl p-1 flex items-center gap-1">
            {hud.phase === 'day' && hud.locationKind === 'main' && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="place-foundation-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePlacementMode();
                }}
                aria-label={`Activar o cancelar colocación de cimiento por ${hud.foundationCost} oro (Tecla ${kl.foundation})`}
                className={`rounded-lg px-2.5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap border ${
                  hud.placingFoundation
                    ? 'bg-[#065f46] text-[#d1fae5] border-[#34d399]'
                    : 'bg-[#1a212b] hover:bg-[#242e3d] text-[#f3e6cc] border-[#d6b370]/30'
                }`}
              >
                <Hammer className="w-3.5 h-3.5 text-[#f0c76e]" aria-hidden="true" />
                <span>{hud.placingFoundation ? `[${kl.foundation}] Cancelar` : `[${kl.foundation}] Cimiento`}</span>
                <span className="font-mono-num text-[#fde047] font-bold">{hud.foundationCost}g</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              data-testid="missions-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMissions();
              }}
              aria-label={`Abrir Misiones y Ejército (Tecla ${kl.army})`}
              className={`rounded-lg px-2.5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap border ${
                missionsOpen
                  ? 'bg-[#2a3750] text-white border-[#60a5fa]'
                  : 'bg-[#1a212b] hover:bg-[#242e3d] text-[#e2d8c5] border-white/15'
              }`}
            >
              <ScrollText className="w-3.5 h-3.5 text-[#93c5fd]" aria-hidden="true" />
              <span>[{kl.army}] Ejército</span>
              <span className="font-mono-num text-[#86efac]">
                {completedMissionsCount}/{hud.missions.length}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenArmory();
              }}
              aria-label={`Abrir Armería y Mejoras (Tecla ${kl.armory})`}
              className="rounded-lg bg-[#241e14] hover:bg-[#342a1b] text-[#fde68a] border border-[#d6b370]/35 px-2.5 py-2 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Crown className="w-3.5 h-3.5 text-[#f5c84c]" aria-hidden="true" />
              <span>[{kl.armory}] Armería</span>
            </button>
          </div>

          {/* Start Night Bell Button */}
          {hud.phase === 'day' && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="start-night-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartNight();
              }}
              className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-display font-bold tracking-wide flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                hud.locationKind === 'main'
                  ? 'bastion-btn-primary'
                  : 'bastion-btn-secondary opacity-70'
              }`}
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              <span>Noche [{kl.night}]</span>
            </button>
          )}

          {hud.phase === 'night' && (
            <div className="bastion-panel-soft rounded-xl px-3.5 py-2 text-xs font-semibold text-[#fca5a5] flex items-center gap-1.5 whitespace-nowrap">
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Defendiendo Bastión</span>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
