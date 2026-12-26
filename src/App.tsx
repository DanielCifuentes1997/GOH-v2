/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArmoryModal } from './components/ArmoryModal';
import { BiomeModal } from './components/BiomeModal';
import { CodexModal } from './components/CodexModal';
import { FullMapModal } from './components/FullMapModal';
import { GameHUD } from './components/GameHUD';
import { ControlsModal, OutcomeModal, PauseModal, WelcomeIntroModal } from './components/Modals';
import { LandscapeHintBanner, OfflineIndicator } from './components/MobileStatusOverlays';
import { CommanderModal, DawnEventModal, LordLevelUpModal } from './components/Phase4Modals';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { DEFAULT_SAVE_DATA } from './game/config';
import type { ViewArea } from './game/CameraRig';
import { GameEngine } from './game/GameEngine';
import type {
  AllyUnitType,
  BiomeId,
  BuildingType,
  CommanderId,
  DifficultyId,
  FloatingNumberItem,
  HudSnapshot,
  LordUpgradeId,
  MinimapSnapshot,
  SaveData,
  SquadOrder,
  UpgradeId,
  Vec2,
  WeaponId,
} from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [minimap, setMinimap] = useState<MinimapSnapshot | null>(null);
  const [fullMap, setFullMap] = useState<MinimapSnapshot | null>(null);
  const [save, setSave] = useState<SaveData>(() => structuredClone(DEFAULT_SAVE_DATA));
  const [floatingNumbers, setFloatingNumbers] = useState<FloatingNumberItem[]>([]);

  // Modal overlay states
  const [showArmory, setShowArmory] = useState(false);
  const [showBiomes, setShowBiomes] = useState(false);
  const [showCommanders, setShowCommanders] = useState(false);
  const [showLordLevelUp, setShowLordLevelUp] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [showCodex, setShowCodex] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return false;
    try {
      return window.localStorage.getItem('goh_intro_seen_v1') !== '1';
    } catch {
      return false;
    }
  });

  const dismissIntro = useCallback(() => {
    setShowIntro(false);
    try {
      window.localStorage.setItem('goh_intro_seen_v1', '1');
    } catch {
      // Ignore storage errors in private browsing
    }
  }, []);

  // Automatic mobile/tablet touch-controls detection (also manually toggleable in Pause menu)
  const manualTouchOverrideRef = useRef(false);
  const detectTouchDevice = useCallback(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.innerWidth < 820 ||
      window.innerHeight < 500
    );
  }, []);
  const [touchMode, setTouchMode] = useState<boolean>(() => detectTouchDevice());

  useEffect(() => {
    const onResize = () => {
      if (!manualTouchOverrideRef.current) {
        setTouchMode(detectTouchDevice());
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [detectTouchDevice]);

  const pushFloatingNumber = useCallback((item: FloatingNumberItem) => {
    setFloatingNumbers((prev) => {
      const next = prev.length > 26 ? prev.slice(prev.length - 25) : prev;
      return [...next, item];
    });
    window.setTimeout(() => {
      setFloatingNumbers((prev) => prev.filter((x) => x.id !== item.id));
    }, 900);
  }, []);

  // Mount Three.js GameEngine exactly ONCE inside isolated ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(mount, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onMinimapUpdate: (mapSnap) => setMinimap(mapSnap),
      onFloatingNumber: pushFloatingNumber,
      onSaveChange: (newSave) => setSave(newSave),
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const biomeParam = params.get('biome') as BiomeId | null;
      const validBiome: BiomeId =
        biomeParam === 'fjord' || biomeParam === 'crater' ? biomeParam : 'emerald';
      engine.startGame(validBiome, params.get('infinite') === '1');
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [pushFloatingNumber]);

  const closeMap = useCallback(() => {
    engineRef.current?.closeFullMap();
    setFullMap(null);
  }, []);

  const openMap = useCallback(() => {
    const snapshot = engineRef.current?.openFullMap() ?? null;
    if (snapshot) setMissionsOpen(false);
    setFullMap(snapshot);
  }, []);

  const handleMapLook = useCallback((point: Vec2 | null, area: ViewArea) => {
    engineRef.current?.lookAtMapPoint(point, area);
  }, []);

  const handleWallViewArea = useCallback((area: ViewArea | null) => {
    engineRef.current?.setWallViewArea(area);
  }, []);

  // Pause simulation while any modal or Dawn Event is open mid-run
  const hasDawnEvent = Boolean(hud?.activeDawnEvent);
  const assaultMenuOpen = Boolean(hud?.assault?.menuOpen);
  useEffect(() => {
    engineRef.current?.setModalPaused(
      showArmory || missionsOpen || showControls || showCodex || showCommanders || showLordLevelUp || hasDawnEvent || assaultMenuOpen || fullMap !== null,
    );
  }, [showArmory, missionsOpen, showControls, showCodex, showCommanders, showLordLevelUp, hasDawnEvent, assaultMenuOpen, fullMap]);

  // Tab (WASD) or KeyZ (Classic) toggles Missions & Army; KeyG toggles Quick Guide Codex; KeyT toggles Armory; KeyL opens Lord Level-Up; Escape closes overlays
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      // Con el mapa completo abierto, el teclado solo sirve para cerrarlo.
      if (fullMap) {
        if (e.code === 'Escape') closeMap();
        return;
      }
      // Con la ventana de la batalla final abierta, el teclado solo sirve para cerrarla.
      if (assaultMenuOpen) {
        if (e.code === 'Escape') engineRef.current?.setAssaultMenuOpen(false);
        return;
      }
      const scheme = save.settings.controlScheme ?? 'wasd';
      const isArmyToggle = scheme === 'wasd' ? e.code === 'Tab' : e.code === 'KeyZ';
      if (e.code === 'KeyG' && !hasDawnEvent && (hud?.screen === 'playing' || hud?.screen === 'paused' || hud?.screen === 'title' || !hud)) {
        e.preventDefault();
        engineRef.current?.selectFoundation(null);
        setMissionsOpen(false);
        setShowArmory(false);
        setShowControls(false);
        setShowLordLevelUp(false);
        setShowCodex((prev) => !prev);
      } else if (isArmyToggle && hud?.screen === 'playing' && !showArmory && !showControls && !showCodex && !hasDawnEvent) {
        e.preventDefault();
        engineRef.current?.selectFoundation(null);
        setShowLordLevelUp(false);
        setMissionsOpen((prev) => !prev);
      } else if (
        e.code === 'KeyL' &&
        hud?.screen === 'playing' &&
        hud.pendingLordChoices.length > 0 &&
        !hasDawnEvent
      ) {
        e.preventDefault();
        engineRef.current?.selectFoundation(null);
        setMissionsOpen(false);
        setShowArmory(false);
        setShowControls(false);
        setShowCodex(false);
        setShowLordLevelUp((prev) => !prev);
      } else if (
        e.code === 'KeyT' &&
        !hasDawnEvent &&
        (hud?.screen === 'playing' || hud?.screen === 'paused' || hud?.screen === 'title' || !hud)
      ) {
        e.preventDefault();
        engineRef.current?.selectFoundation(null);
        setMissionsOpen(false);
        setShowControls(false);
        setShowCodex(false);
        setShowLordLevelUp(false);
        setShowArmory((prev) => !prev);
      } else if (e.code === 'Escape') {
        if (showIntro) dismissIntro();
        else if (showCodex) setShowCodex(false);
        else if (showControls) setShowControls(false);
        else if (showLordLevelUp) setShowLordLevelUp(false);
        else if (showCommanders) setShowCommanders(false);
        else if (showArmory) setShowArmory(false);
        else if (missionsOpen) setMissionsOpen(false);
        else if (showBiomes) setShowBiomes(false);
        else if (hud?.boatMenuOpen) engineRef.current?.closeBoatMenu();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud, save.settings.controlScheme, missionsOpen, showArmory, showControls, showCodex, showBiomes, showCommanders, showLordLevelUp, hasDawnEvent, showIntro, dismissIntro, assaultMenuOpen, fullMap, closeMap]);

  const handleStartBiome = (biomeId: BiomeId, isInfinite: boolean) => {
    setShowBiomes(false);
    setShowCommanders(false);
    setShowLordLevelUp(false);
    setShowArmory(false);
    setShowControls(false);
    setShowCodex(false);
    setMissionsOpen(false);
    engineRef.current?.startGame(biomeId, isInfinite);
  };

  const handleChangeDifficulty = (diff: DifficultyId) => {
    engineRef.current?.setDifficulty(diff);
  };

  const handleSelectCommander = (commanderId: CommanderId) => {
    engineRef.current?.setCommander(commanderId);
  };

  const handleChooseLordUpgrade = (upgradeId: LordUpgradeId) => {
    engineRef.current?.chooseLordUpgrade(upgradeId);
    // Si quedan más mejoras por elegir, la ventana sigue abierta con la siguiente.
    setShowLordLevelUp((hud?.pendingLordUpgrades ?? 1) > 1);
  };

  const handleBuyWeapon = (weaponId: WeaponId) => {
    engineRef.current?.buyArmoryWeapon(weaponId);
  };

  const handleBuyUpgrade = (upgradeId: UpgradeId) => {
    engineRef.current?.buyArmoryUpgrade(upgradeId);
  };

  const handleResetStats = () => {
    engineRef.current?.resetAllStats();
  };

  const screen = hud?.screen ?? 'title';

  return (
    <main className="fixed inset-0 w-full h-[100dvh] overflow-hidden bg-[#0e1318]">
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-container"
        className="fixed inset-0 w-full h-full"
      />

      {/* TITLE SCREEN OVER LIVE 3D ISLAND */}
      {screen === 'title' && (
        <TitleScreen
          save={save}
          savedRunSummary={hud?.savedRunSummary ?? null}
          muted={hud?.muted ?? save.settings.muted}
          musicMuted={hud?.musicMuted ?? false}
          onContinueRun={() => {
            setShowBiomes(false);
            setShowCommanders(false);
            setShowArmory(false);
            setShowControls(false);
            setShowCodex(false);
            setMissionsOpen(false);
            engineRef.current?.continueSavedRun();
          }}
          onQuickPlay={() => handleStartBiome('emerald', false)}
          onOpenCommanders={() => setShowCommanders(true)}
          onOpenBiomes={() => setShowBiomes(true)}
          onOpenArmory={() => setShowArmory(true)}
          onStartInfinite={() => handleStartBiome('emerald', true)}
          onOpenControls={() => setShowControls(true)}
          onOpenCodex={() => setShowCodex(true)}
          onOpenIntro={() => setShowIntro(true)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleMusic={() => engineRef.current?.toggleMusic()}
          onChangeDifficulty={handleChangeDifficulty}
        />
      )}

      {/* ACTIVE PLAYING HUD */}
      {(screen === 'playing' || screen === 'paused') && hud && !fullMap && (
        <GameHUD
          hud={hud}
          save={save}
          minimap={minimap}
          floatingNumbers={floatingNumbers}
          missionsOpen={missionsOpen}
          touchMode={touchMode}
          onToggleMissions={() => {
            setShowArmory(false);
            setShowCodex(false);
            setMissionsOpen((p) => !p);
          }}
          onOpenArmory={() => {
            setMissionsOpen(false);
            setShowCodex(false);
            setShowArmory(true);
          }}
          onSetUnitSquadCount={(unitType: AllyUnitType, count: number) =>
            engineRef.current?.setExpeditionUnitCount(unitType, count)
          }
          onSetAllSquad={(all: boolean) => engineRef.current?.setAllExpeditionUnits(all)}
          onSetSquadOrder={(order: SquadOrder) => engineRef.current?.setSquadOrder(order)}
          onSetSquadFormation={(formation) => engineRef.current?.setSquadFormation(formation)}
          onTogglePlacementMode={() => engineRef.current?.togglePlacementMode()}
          onToggleWallMode={() => engineRef.current?.toggleWallMode()}
          onConfirmWall={() => engineRef.current?.confirmWall()}
          onResetWall={() => engineRef.current?.resetWallDraft()}
          onWallViewArea={handleWallViewArea}
          onOpenMap={openMap}
          onUpgradeWall={() => engineRef.current?.upgradeWall()}
          onRepairWall={() => engineRef.current?.repairWall()}
          onWallButton={() => engineRef.current?.pressWallButton()}
          onReorganizeWall={() => engineRef.current?.reorganizeWall()}
          onCloseWallMenu={() => engineRef.current?.closeWallMenu()}
          onBuyTurret={() => engineRef.current?.buyWallTurret()}
          onToggleTurretPlacing={() => engineRef.current?.toggleTurretPlacing()}
          onSetTurretWeapon={(id, weapon) => engineRef.current?.setWallTurretWeapon(id, weapon)}
          onUpgradeTurret={(id) => engineRef.current?.upgradeWallTurret(id)}
          onSailTo={(destId) => engineRef.current?.sailToDestination(destId)}
          onCloseBoatMenu={() => engineRef.current?.closeBoatMenu()}
          onStartNight={() => engineRef.current?.triggerStartNight()}
          onOpenAssaultMenu={() => {
            setMissionsOpen(false);
            engineRef.current?.setAssaultMenuOpen(true);
          }}
          onCloseAssaultMenu={() => engineRef.current?.setAssaultMenuOpen(false)}
          onStartAssault={() => engineRef.current?.startAssault()}
          onSelectWeapon={(wId) => engineRef.current?.selectWeapon(wId)}
          onAttack={() => engineRef.current?.triggerAttackFromHud()}
          onTriggerSpecial={() => engineRef.current?.triggerSpecialFromHud()}
          onTriggerCommanderSkill={() => engineRef.current?.triggerCommanderSkill()}
          onTriggerDash={() => engineRef.current?.triggerDashFromHud()}
          onInteract={() => engineRef.current?.triggerInteractFromHud()}
          onConfirmPlacement={() => engineRef.current?.confirmPlacementFromHud()}
          onOpenLordLevelUp={() => {
            engineRef.current?.selectFoundation(null);
            setMissionsOpen(false);
            setShowArmory(false);
            setShowCodex(false);
            setShowLordLevelUp(true);
          }}
          onToggleSpeed={() => engineRef.current?.toggleSpeed()}
          onToggleAutoAttack={() => engineRef.current?.toggleAutoAttack()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleMusic={() => engineRef.current?.toggleMusic()}
          onOpenCodex={() => {
            engineRef.current?.selectFoundation(null);
            setMissionsOpen(false);
            setShowArmory(false);
            setShowCodex(true);
          }}
          onBuildOnFoundation={(bType: BuildingType) =>
            engineRef.current?.buildOnSelectedFoundation(bType)
          }
          onUpgradeFoundation={() => engineRef.current?.upgradeSelectedFoundation()}
          onCloseFoundation={() => engineRef.current?.selectFoundation(null)}
        />
      )}

      {screen === 'playing' && fullMap && (
        <FullMapModal data={fullMap} touchMode={touchMode} onLook={handleMapLook} onClose={closeMap} />
      )}

      {/* MOBILE / TABLET VIRTUAL JOYSTICK & TOUCH ACTION ARC */}
      {screen === 'playing' &&
        hud &&
        touchMode &&
        !fullMap &&
        !hud.isSailing &&
        !hud.boatMenuOpen &&
        !hud.assault?.menuOpen &&
        !hud.selectedFoundation &&
        !missionsOpen &&
        !showArmory &&
        !showCodex &&
        !showControls &&
        !showLordLevelUp &&
        !hasDawnEvent && (
          <TouchControls
            hud={hud}
            save={save}
            onMove={(x, z) => engineRef.current?.setVirtualMove(x, z)}
            onSetAttackHeld={(held) => engineRef.current?.setVirtualAttackHeld(held)}
            onTriggerSpecial={() => engineRef.current?.triggerSpecialFromHud()}
            onTriggerDash={() => engineRef.current?.triggerDashFromHud()}
            onTriggerCommanderSkill={() => engineRef.current?.triggerCommanderSkill()}
            onInteract={() => engineRef.current?.triggerInteractFromHud()}
            onConfirmPlacement={() => engineRef.current?.confirmPlacementFromHud()}
            onTogglePlacementMode={() => engineRef.current?.togglePlacementMode()}
            onWallButton={() => engineRef.current?.pressWallButton()}
            onSelectWeapon={(wId) => engineRef.current?.selectWeapon(wId)}
            onToggleMissions={() => {
              setShowArmory(false);
              setShowCodex(false);
              setMissionsOpen((p) => !p);
            }}
            onStartNight={() => engineRef.current?.triggerStartNight()}
            onOpenAssaultMenu={() => engineRef.current?.setAssaultMenuOpen(true)}
          />
        )}

      {/* PAUSE MODAL */}
      {screen === 'paused' && hud && !showControls && !showArmory && !showCodex && (
        <PauseModal
          biomeName={hud.biomeName}
          night={hud.night}
          pendingCrowns={hud.pendingCrowns}
          touchMode={touchMode}
          onToggleTouchMode={() => {
            manualTouchOverrideRef.current = true;
            setTouchMode((prev) => !prev);
          }}
          controlScheme={save.settings.controlScheme ?? 'wasd'}
          onChangeControlScheme={(scheme) => engineRef.current?.setControlScheme(scheme)}
          onResume={() => engineRef.current?.togglePause()}
          onOpenArmory={() => setShowArmory(true)}
          onOpenCodex={() => setShowCodex(true)}
          onRestart={() => handleStartBiome(hud.biomeId, hud.isInfinite)}
          onRepeatDay={hud.canRepeatDay ? () => engineRef.current?.retryCurrentDay() : undefined}
          onOpenControls={() => setShowControls(true)}
          onReturnTitle={() => {
            setMissionsOpen(false);
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {/* VICTORY / DEFEAT MODAL */}
      {screen === 'gameover' && hud?.runStats && !showArmory && (
        <OutcomeModal
          stats={hud.runStats}
          onRetryDay={() => engineRef.current?.retryCurrentDay()}
          onRetry={() => handleStartBiome(hud.biomeId, hud.isInfinite)}
          onNextBiome={(nextId) => handleStartBiome(nextId, false)}
          onOpenArmory={() => setShowArmory(true)}
          onReturnTitle={() => {
            setMissionsOpen(false);
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {/* BIOME SELECTOR MODAL */}
      {showBiomes && (
        <BiomeModal
          save={save}
          onSelectBiome={handleStartBiome}
          onChangeDifficulty={handleChangeDifficulty}
          onClose={() => setShowBiomes(false)}
        />
      )}

      {/* ARMORY & PERMANENT UPGRADES MODAL (Accessible from Title, HUD [T], Pause, or Outcome) */}
      {showArmory && (
        <ArmoryModal
          save={save}
          onBuyWeapon={handleBuyWeapon}
          onBuyUpgrade={handleBuyUpgrade}
          onResetStats={handleResetStats}
          onClose={() => setShowArmory(false)}
        />
      )}

      {/* COMMANDER SELECTOR MODAL (5 Hero Classes) */}
      {showCommanders && (
        <CommanderModal
          selectedId={save.settings.commanderId}
          onSelect={handleSelectCommander}
          onClose={() => setShowCommanders(false)}
        />
      )}

      {/* LORD LEVEL-UP MODAL (Choose 1 of 3 Upgrades via [L] or HUD badge) */}
      {showLordLevelUp && hud && hud.pendingLordChoices.length > 0 && (
        <LordLevelUpModal
          lordLevel={hud.lordLevel}
          choices={hud.pendingLordChoices}
          ownedUpgrades={hud.lordUpgrades}
          onChoose={handleChooseLordUpgrade}
          onClose={() => setShowLordLevelUp(false)}
        />
      )}

      {/* TACTICAL DAWN EVENT MODAL (Day 2+ Decisions & Dynamic Weather Report) */}
      {screen === 'playing' && hud?.activeDawnEvent && (
        <DawnEventModal
          night={hud.night}
          gold={hud.gold}
          weatherId={hud.weatherId}
          event={hud.activeDawnEvent}
          onChooseOption={(optId) => engineRef.current?.chooseDawnEventOption(optId)}
        />
      )}

      {/* QUICK GUIDE / CODEX MODAL (Toggle via [G] or HUD/Title button) */}
      {showCodex && (
        <CodexModal
          ownedRelics={hud?.relics ?? []}
          activeCommanderId={save.settings.commanderId}
          onClose={() => setShowCodex(false)}
        />
      )}

      {/* CONTROLS REFERENCE MODAL */}
      {showControls && (
        <ControlsModal
          controlScheme={save.settings.controlScheme ?? 'wasd'}
          onChangeControlScheme={(scheme) => engineRef.current?.setControlScheme(scheme)}
          onClose={() => setShowControls(false)}
        />
      )}

      {/* WELCOME / HOW-TO-PLAY INTRO MODAL */}
      {showIntro && screen === 'title' && (
        <WelcomeIntroModal
          touchMode={touchMode}
          onStartPlaying={dismissIntro}
          onOpenCodex={() => {
            dismissIntro();
            setShowCodex(true);
          }}
          onClose={dismissIntro}
        />
      )}

      {/* PWA OFFLINE STATUS & MOBILE LANDSCAPE HINT */}
      <LandscapeHintBanner active={screen === 'playing' && touchMode} />
      <OfflineIndicator />
    </main>
  );
}
