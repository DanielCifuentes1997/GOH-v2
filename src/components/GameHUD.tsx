import { MinimapCanvas } from './MinimapCanvas';
import { HudStatsPanel } from './hud/HudStatsPanel';
import { HudPhasePanel } from './hud/HudPhasePanel';
import { ArmyModal } from './hud/ArmyModal';
import { BattleModal } from './hud/BattleModal';
import { BoatTravelModal } from './hud/BoatTravelModal';
import { BuildPanel } from './hud/BuildPanel';
import { Crosshair } from './hud/Crosshair';
import { DesktopActionBar } from './hud/DesktopActionBar';
import { FinalBattleModal } from './hud/FinalBattleModal';
import { MissionCard } from './hud/MissionCard';
import { MissionsModal } from './hud/MissionsModal';
import { WallMenu } from './hud/WallMenu';
import { WallPanel } from './hud/WallPanel';
import type { GameHUDProps } from './hud/hudProps';

export function GameHUD({
  hud,
  save,
  minimap,
  floatingNumbers,
  armyOpen,
  touchMode = false,
  onToggleArmy,
  missionsOpen,
  onOpenMissions,
  onCloseMissions,
  onOpenArmory,
  onSetUnitSquadCount,
  onSetAllSquad,
  onSetSquadOrder,
  onSetSquadFormation,
  onTogglePlacementMode,
  onToggleWallMode,
  onConfirmWall,
  onResetWall,
  onWallViewArea,
  onOpenMap,
  onUpgradeWall,
  onRepairWall,
  onWallButton,
  onReorganizeWall,
  onCloseWallMenu,
  onBuyTurret,
  onToggleTurretPlacing,
  onSetTurretWeapon,
  onUpgradeTurret,
  onSailTo,
  onCloseBoatMenu,
  onStartNight,
  onOpenBattleMenu,
  onCloseBattleMenu,
  onOpenAssaultMenu,
  onCloseAssaultMenu,
  onStartAssault,
  onSelectWeapon,
  onAttack,
  onTriggerSpecial,
  onTriggerCommanderSkill,
  onTriggerDash,
  onInteract,
  onConfirmPlacement,
  onOpenLordLevelUp,
  onToggleSpeed,
  onToggleView,
  onTogglePause,
  onOpenCodex,
  onBuildOnFoundation,
  onUpgradeFoundation,
  onCloseFoundation,
}: GameHUDProps) {
  const drawingWall = hud.wallDraft !== null;
  const heroPct = Math.max(0, Math.min(100, (hud.heroHp / Math.max(1, hud.heroMaxHp)) * 100));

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

      <Crosshair hud={hud} />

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

      {/* Al trazar la muralla solo queda su panel, para que el terreno se vea completo */}
      {!drawingWall && (
        <div
          className={`grid grid-cols-[1fr_auto_1fr] items-start gap-2 ${touchMode ? 'p-2' : 'p-4'}`}
          style={
            touchMode
              ? {
                  paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
                  paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
                }
              : undefined
          }
        >
          <div className={touchMode ? 'max-sm:col-span-3 max-sm:row-start-2' : ''}>
            <div className="flex flex-col items-start gap-1.5">
              <HudStatsPanel hud={hud} touchMode={touchMode} onToggleArmy={onToggleArmy} onOpenLordLevelUp={onOpenLordLevelUp} />
              {touchMode && <MissionCard hud={hud} touchMode onOpenMissions={onOpenMissions} />}
            </div>
          </div>

          <div className={touchMode ? 'max-sm:col-span-3 max-sm:flex max-sm:justify-center' : ''}>
            <HudPhasePanel
              hud={hud}
              touchMode={touchMode}
              onToggleSpeed={onToggleSpeed}
              onToggleView={onToggleView}
              onTogglePause={onTogglePause}
              onOpenCodex={onOpenCodex}
            />
          </div>

          <div className={`flex justify-end ${touchMode ? 'max-sm:hidden' : ''}`}>
            {touchMode ? (
              <MinimapCanvas data={minimap} compact onOpen={onOpenMap} />
            ) : (
              <MissionCard hud={hud} onOpenMissions={onOpenMissions} />
            )}
          </div>
        </div>
      )}

      {/* En pantallas angostas el minimapa sube para no quedar debajo de la barra de acciones */}
      {!touchMode && !drawingWall && (
        <div className="fixed right-4 bottom-28 min-[1500px]:bottom-4">
          <MinimapCanvas data={minimap} onOpen={onOpenMap} />
        </div>
      )}

      {missionsOpen && <MissionsModal hud={hud} onClose={onCloseMissions} />}

      <BattleModal hud={hud} onStartNight={onStartNight} onCloseBattleMenu={onCloseBattleMenu} />

      {armyOpen && (
        <ArmyModal
          hud={hud}
          onToggleArmy={onToggleArmy}
          onSetUnitSquadCount={onSetUnitSquadCount}
          onSetAllSquad={onSetAllSquad}
          onSetSquadOrder={onSetSquadOrder}
          onSetSquadFormation={onSetSquadFormation}
        />
      )}

      {!armyOpen && (
        <FinalBattleModal
          hud={hud}
          onSetUnitSquadCount={onSetUnitSquadCount}
          onSetAllSquad={onSetAllSquad}
          onSetSquadFormation={onSetSquadFormation}
          onStartAssault={onStartAssault}
          onCloseAssaultMenu={onCloseAssaultMenu}
        />
      )}

      {hud.boatMenuOpen && (
        <BoatTravelModal hud={hud} onSailTo={onSailTo} onCloseBoatMenu={onCloseBoatMenu} />
      )}

      {hud.selectedFoundation && !armyOpen && (
        <BuildPanel
          hud={hud}
          save={save}
          touchMode={touchMode}
          onBuildOnFoundation={onBuildOnFoundation}
          onUpgradeFoundation={onUpgradeFoundation}
          onCloseFoundation={onCloseFoundation}
        />
      )}

      <WallMenu
        hud={hud}
        touchMode={touchMode}
        onRepairWall={onRepairWall}
        onUpgradeWall={onUpgradeWall}
        onReorganizeWall={onReorganizeWall}
        onCloseWallMenu={onCloseWallMenu}
        onBuyTurret={onBuyTurret}
        onToggleTurretPlacing={onToggleTurretPlacing}
        onSetTurretWeapon={onSetTurretWeapon}
        onUpgradeTurret={onUpgradeTurret}
      />

      <WallPanel
        hud={hud}
        touchMode={touchMode}
        onToggleWallMode={onToggleWallMode}
        onConfirmWall={onConfirmWall}
        onResetWall={onResetWall}
        onViewArea={onWallViewArea}
      />

      {!touchMode && !drawingWall && (
        <DesktopActionBar
          hud={hud}
          save={save}
          armyOpen={armyOpen}
          onToggleArmy={onToggleArmy}
          onOpenArmory={onOpenArmory}
          onSetAllSquad={onSetAllSquad}
          onSetSquadOrder={onSetSquadOrder}
          onTogglePlacementMode={onTogglePlacementMode}
          onWallButton={onWallButton}
          onOpenBattleMenu={onOpenBattleMenu}
          onOpenAssaultMenu={onOpenAssaultMenu}
          onSelectWeapon={onSelectWeapon}
          onAttack={onAttack}
          onTriggerSpecial={onTriggerSpecial}
          onTriggerCommanderSkill={onTriggerCommanderSkill}
          onTriggerDash={onTriggerDash}
          onInteract={onInteract}
          onConfirmPlacement={onConfirmPlacement}
        />
      )}
    </div>
  );
}
