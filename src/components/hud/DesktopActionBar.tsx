import {
  Bell,
  BrickWall,
  Castle,
  Check,
  Crown,
  Flag,
  Footprints,
  Hammer,
  Hand,
  Home,
  Lock,
  RotateCcw,
  ScrollText,
  Shield,
  Sparkles,
  Sword,
  Swords,
  Target,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { WEAPONS, WEAPON_ORDER } from '../../game/config';
import { getControlKeyLabels } from '../../game/rules';
import type { WeaponId } from '../../game/types';
import { SQUAD_ORDER_OPTIONS } from './hudConstants';
import type { GameHUDProps } from './hudProps';

type DesktopActionBarProps = Pick<
  GameHUDProps,
  | 'hud'
  | 'save'
  | 'missionsOpen'
  | 'onToggleMissions'
  | 'onOpenArmory'
  | 'onSetAllSquad'
  | 'onSetSquadOrder'
  | 'onTogglePlacementMode'
  | 'onWallButton'
  | 'onStartNight'
  | 'onOpenAssaultMenu'
  | 'onSelectWeapon'
  | 'onAttack'
  | 'onTriggerSpecial'
  | 'onTriggerCommanderSkill'
  | 'onTriggerDash'
  | 'onInteract'
  | 'onConfirmPlacement'
>;

// Barra de acciones de escritorio: colocar o interactuar, órdenes, armas, combate, cimiento y noche.
export function DesktopActionBar({
  hud,
  save,
  missionsOpen,
  onToggleMissions,
  onOpenArmory,
  onSetAllSquad,
  onSetSquadOrder,
  onTogglePlacementMode,
  onWallButton,
  onStartNight,
  onOpenAssaultMenu,
  onSelectWeapon,
  onAttack,
  onTriggerSpecial,
  onTriggerCommanderSkill,
  onTriggerDash,
  onInteract,
  onConfirmPlacement,
}: DesktopActionBarProps) {
  const kl = getControlKeyLabels(hud.controlScheme);
  const missionPending = !!hud.missionOfDay && !hud.missionOfDay.completed;
  const activeWeaponCfg = WEAPONS[hud.equippedWeapon];
  const completedMissionsCount = hud.missions.filter((m) => m.completed).length;
  const weaponIcon = (id: WeaponId) => {
    if (id === 'sword') return <Sword className="w-4 h-4" aria-hidden="true" />;
    if (id === 'bow') return <Target className="w-4 h-4" aria-hidden="true" />;
    return <Sparkles className="w-4 h-4" aria-hidden="true" />;
  };

  return (
    <div className="fixed bottom-4 inset-x-0 mx-auto w-max flex flex-col items-center gap-2 max-w-[98vw]">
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
            className="goh-panel-soft rounded-md px-3.5 py-1 text-xs font-semibold text-[#fca5a5] border-[#ef4444]/45"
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
          <div className="goh-panel-soft pointer-events-auto rounded-lg px-2 py-1 flex items-center gap-1.5">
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
      {(hud.squadCount > 0 || (hud.wall.exists && hud.totalSoldiersAvailable > 0)) &&
        !hud.selectedFoundation &&
        !hud.boatMenuOpen &&
        !missionsOpen && (
        <div
          data-testid="squad-orders-bar"
          className="goh-panel-soft pointer-events-auto rounded-lg px-2 py-1 flex items-center gap-1"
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
                {opt.id === 'wall' && <BrickWall className="w-3 h-3" aria-hidden="true" />}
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

      <div className="flex flex-wrap items-center justify-center gap-1.5 pointer-events-auto">
        {/* Weapons Switcher (1 / 2 / 3) */}
        <div className="goh-panel-soft rounded-xl p-1 flex items-center gap-1">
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
        <div className="goh-panel-soft rounded-xl p-1 flex items-center gap-1">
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
        <div className="goh-panel-soft rounded-xl p-1 flex items-center gap-1">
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

          {hud.phase === 'day' && hud.locationKind === 'main' && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="wall-mode-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onWallButton();
              }}
              aria-label={hud.wall.exists ? 'Abrir el menú de la muralla' : 'Construir la muralla'}
              className={`rounded-lg px-2.5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap border ${
                hud.wallDraft || hud.wall.menuOpen
                  ? 'bg-[#065f46] text-[#d1fae5] border-[#34d399]'
                  : 'bg-[#1a212b] hover:bg-[#242e3d] text-[#f3e6cc] border-[#d6b370]/30'
              }`}
            >
              <Castle className="w-3.5 h-3.5 text-[#f0c76e]" aria-hidden="true" />
              <span>{hud.wallDraft ? 'Cancelar muralla' : 'Muralla'}</span>
              {!hud.wallDraft && hud.wall.repairCost > 0 && <span className="text-[#fbbf24] font-bold">(dañada)</span>}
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

        {hud.phase === 'day' && hud.assault?.open && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="open-assault-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenAssaultMenu();
            }}
            className="rounded-xl bg-[#991b1b] hover:bg-[#b91c1c] border border-[#f87171]/70 px-3.5 py-2.5 text-xs sm:text-sm font-display font-bold tracking-wide text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Swords className="w-4 h-4" aria-hidden="true" />
            <span>Atacar la fortaleza</span>
          </button>
        )}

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
              hud.locationKind === 'main' && !missionPending
                ? 'goh-btn-primary'
                : 'goh-btn-secondary opacity-70'
            }`}
            title={missionPending ? 'Primero cumple la misión de hoy' : undefined}
          >
            {missionPending ? (
              <Lock className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Bell className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Batalla [{kl.night}]</span>
          </button>
        )}

        {hud.phase === 'night' && (
          <div className="goh-panel-soft rounded-xl px-3.5 py-2 text-xs font-semibold text-[#fca5a5] flex items-center gap-1.5 whitespace-nowrap">
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{hud.finalBattle ? 'Batalla final' : 'Defendiendo Bastión'}</span>
          </div>
        )}
      </div>
    </div>
  );
}
