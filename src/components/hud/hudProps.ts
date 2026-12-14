import type { AllyUnitType, BuildingType, FloatingNumberItem, HudSnapshot, MinimapSnapshot, SaveData, SquadOrder, WeaponId } from '../../game/types';

export interface GameHUDProps {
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
  onToggleWallMode: () => void;
  onConfirmWall: () => void;
  onResetWall: () => void;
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
