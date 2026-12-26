import { type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, useRef, useState } from 'react';
import {
  Bell,
  Castle,
  Check,
  Hammer,
  Hand,
  Lock,
  ScrollText,
  Sparkles,
  Sword,
  Swords,
  Target,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { WEAPONS, WEAPON_ORDER } from '../game/config';
import { computeJoystickVector } from '../game/rules';
import type { HudSnapshot, SaveData, WeaponId } from '../game/types';

interface TouchControlsProps {
  hud: HudSnapshot;
  save: SaveData;
  onMove: (x: number, z: number) => void;
  onSetAttackHeld: (held: boolean) => void;
  onTriggerSpecial: () => void;
  onTriggerDash: () => void;
  onTriggerCommanderSkill: () => void;
  onInteract: () => void;
  onConfirmPlacement: () => void;
  onTogglePlacementMode: () => void;
  onWallButton: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onToggleMissions: () => void;
  onStartNight: () => void;
  onOpenAssaultMenu: () => void;
}

const MAX_JOYSTICK_RADIUS = 46;

export function TouchControls({
  hud,
  save,
  onMove,
  onSetAttackHeld,
  onTriggerSpecial,
  onTriggerDash,
  onTriggerCommanderSkill,
  onInteract,
  onConfirmPlacement,
  onTogglePlacementMode,
  onWallButton,
  onSelectWeapon,
  onToggleMissions,
  onStartNight,
  onOpenAssaultMenu,
}: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [attackPressed, setAttackPressed] = useState(false);
  const [specialPressed, setSpecialPressed] = useState(false);
  const [commanderPressed, setCommanderPressed] = useState(false);
  const [dashPressed, setDashPressed] = useState(false);
  const lastPowerPointerFireRef = useRef<{ special: number; commander: number; dash: number }>({
    special: 0,
    commander: 0,
    dash: 0,
  });

  const makePowerPointerHandlers = (
    key: 'special' | 'commander' | 'dash',
    setPressed: (pressed: boolean) => void,
    trigger: () => void,
  ) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      lastPowerPointerFireRef.current[key] = performance.now();
      setPressed(true);
      trigger();
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      setPressed(false);
    },
    onPointerCancel: () => {
      setPressed(false);
    },
    onPointerLeave: () => {
      setPressed(false);
    },
    onClick: (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (performance.now() - lastPowerPointerFireRef.current[key] < 450) {
        return;
      }
      trigger();
    },
  });

  const updateStickFromClient = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(dist, MAX_JOYSTICK_RADIUS);
    const scale = dist > 0.001 ? clampedDist / dist : 0;
    setKnobOffset({ x: rawDx * scale, y: rawDy * scale });

    const vec = computeJoystickVector(rawDx, rawDy, MAX_JOYSTICK_RADIUS);
    onMove(vec.x, vec.z);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const missionPending = !!hud.missionOfDay && !hud.missionOfDay.completed;
  const shortInteractLabel = hud.nearbyInteractHint
    ? hud.nearbyInteractHint
        .replace(/^\[[A-Z]\]\s*/i, '')
        .replace(/^🔒\s*/, '🔒 ')
        .slice(0, 22)
    : null;

  const weaponIcon = (id: WeaponId) => {
    if (id === 'sword') return <Sword className="w-4 h-4" aria-hidden="true" />;
    if (id === 'bow') return <Target className="w-4 h-4" aria-hidden="true" />;
    return <Sparkles className="w-4 h-4" aria-hidden="true" />;
  };

  // Al trazar la muralla solo queda la palanca, que mueve la vista.
  const drawingWall = hud.wallDraft !== null;

  const utilityBlock = drawingWall ? null : (
    <div className="flex flex-col items-center gap-1.5 pointer-events-none">
      {(hud.placingFoundation || shortInteractLabel) && (
        <div className="flex justify-center pointer-events-auto">
          {hud.placingFoundation ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="touch-cancel-placement-btn"
                onClick={onTogglePlacementMode}
                aria-label="Cancelar colocación de cimiento"
                className="h-9 w-9 rounded-full bg-[#3f1515]/95 border border-[#f87171]/60 text-[#fecaca] flex items-center justify-center shadow-lg active:scale-95"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="touch-confirm-placement-btn"
                onClick={onConfirmPlacement}
                aria-label="Confirmar colocación de cimiento"
                className="h-9 rounded-full bg-[#065f46]/95 border border-[#34d399] px-3.5 text-xs font-extrabold text-[#ecfdf5] flex items-center gap-1.5 shadow-lg active:scale-95"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Colocar ({hud.foundationCost}g)</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="touch-interact-btn"
              onClick={onInteract}
              aria-label={`Interactuar: ${shortInteractLabel}`}
              className="h-9 rounded-full bg-[#c88d2c] border border-[#fef08a]/70 px-3.5 text-xs font-extrabold text-[#161108] flex items-center gap-1.5 shadow-lg active:scale-95"
            >
              <Hand className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-[170px]">{shortInteractLabel}</span>
            </button>
          )}
        </div>
      )}

      {/* Slim horizontal Quick Utility Bar */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 pointer-events-auto">
        <div className="flex items-center gap-1 rounded-lg bg-[#0d121a]/88 border border-white/12 p-1">
          {WEAPON_ORDER.map((wId) => {
            const cfg = WEAPONS[wId];
            const unlocked = save.weaponsUnlocked[wId];
            const active = hud.equippedWeapon === wId;
            return (
              <button
                key={wId}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelectWeapon(wId)}
                aria-label={cfg.name}
                className={`h-8 w-8 rounded-md flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-[#c88d2c] text-[#161108]'
                    : unlocked
                      ? 'bg-[#1a212b] text-[#e4dac6]'
                      : 'bg-[#12161d] text-[#64748b]'
                }`}
              >
                {unlocked ? weaponIcon(wId) : <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        {hud.phase === 'day' && hud.locationKind === 'main' && (
          <button
            type="button"
            onClick={onTogglePlacementMode}
            aria-label="Colocar cimiento"
            className={`h-9 rounded-lg px-2.5 text-[11px] font-bold flex items-center gap-1 border ${
              hud.placingFoundation
                ? 'bg-[#065f46] text-[#d1fae5] border-[#34d399]'
                : 'bg-[#151c26]/92 text-[#fde68a] border-[#d6b370]/35'
            }`}
          >
            <Hammer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{hud.foundationCost}g</span>
          </button>
        )}

        {hud.phase === 'day' && hud.locationKind === 'main' && (
          <button
            type="button"
            data-testid="touch-wall-mode-btn"
            onClick={onWallButton}
            aria-label={hud.wall.exists ? 'Abrir el menú de la muralla' : 'Construir la muralla'}
            className={`h-9 rounded-lg px-2.5 text-[11px] font-bold flex items-center gap-1 border ${
              hud.wallDraft || hud.wall.menuOpen
                ? 'bg-[#065f46] text-[#d1fae5] border-[#34d399]'
                : 'bg-[#151c26]/92 text-[#fde68a] border-[#d6b370]/35'
            }`}
          >
            <Castle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Muralla</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMissions}
          aria-label="Abrir Ejército y Misiones"
          className="h-9 rounded-lg bg-[#151c26]/92 border border-white/15 px-2.5 text-[11px] font-bold text-[#93c5fd] flex items-center gap-1"
        >
          <ScrollText className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Ejército</span>
        </button>

        {hud.phase === 'day' && hud.locationKind === 'main' && (
          <button
            type="button"
            onClick={onStartNight}
            aria-label={missionPending ? 'Batalla: primero cumple la misión de hoy' : 'Iniciar la Batalla'}
            className={`h-9 rounded-lg px-2.5 text-[11px] font-extrabold flex items-center gap-1 ${
              missionPending ? 'goh-btn-secondary opacity-70' : 'goh-btn-primary'
            }`}
          >
            {missionPending ? (
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Batalla</span>
          </button>
        )}

        {hud.phase === 'day' && hud.locationKind === 'main' && hud.assault?.open && (
          <button
            type="button"
            data-testid="touch-assault-btn"
            onClick={onOpenAssaultMenu}
            aria-label="Atacar la fortaleza enemiga"
            className="h-9 rounded-lg bg-[#991b1b] border border-[#f87171]/70 px-2.5 text-[11px] font-extrabold text-white flex items-center gap-1"
          >
            <Swords className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Fortaleza</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div
      data-testid="mobile-touch-controls"
      className="fixed inset-x-0 bottom-0 z-30 pointer-events-none select-none pt-2"
      style={{
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Portrait phones: utility strip sits cleanly above joystick + thumb arc */}
      <div className="sm:hidden mb-2.5">{utilityBlock}</div>

      {/* Bottom Row: Left Virtual Joystick | Center Utility Strip (landscape) | Right Thumb Action Arc */}
      <div className="flex items-end justify-between gap-2">
        {/* LEFT: Virtual Movement Joystick */}
        <div className="flex flex-col items-center gap-1 pointer-events-auto shrink-0">
          {(hud.placingFoundation || drawingWall) && (
            <span className="rounded bg-[#0e131b]/90 border border-[#34d399]/50 px-2 py-0.5 text-[10px] font-bold text-[#6ee7b7]">
              {drawingWall ? 'Mover vista' : 'Mover Cimiento'}
            </span>
          )}
          <div
            ref={padRef}
            data-testid="mobile-joystick"
            role="slider"
            aria-label="Joystick de movimiento"
            aria-valuenow={Math.round(Math.hypot(knobOffset.x, knobOffset.y))}
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              activePointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateStickFromClient(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (activePointerId.current !== e.pointerId) return;
              e.stopPropagation();
              updateStickFromClient(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (activePointerId.current !== e.pointerId) return;
              e.stopPropagation();
              resetStick();
            }}
            onPointerCancel={(e) => {
              if (activePointerId.current !== e.pointerId) return;
              resetStick();
            }}
            className="relative w-[124px] h-[124px] sm:w-[116px] sm:h-[116px] rounded-full bg-[#0d121a]/78 border-2 border-[#d6b370]/55 flex items-center justify-center shadow-xl"
          >
            {/* Subtle directional crosshairs */}
            <div className="absolute inset-3 rounded-full border border-white/12 pointer-events-none" />
            <div className="absolute top-2 text-[9px] font-bold text-[#d6b370]/70 pointer-events-none">▲</div>
            <div className="absolute bottom-2 text-[9px] font-bold text-[#d6b370]/70 pointer-events-none">▼</div>
            <div className="absolute left-2.5 text-[9px] font-bold text-[#d6b370]/70 pointer-events-none">◀</div>
            <div className="absolute right-2.5 text-[9px] font-bold text-[#d6b370]/70 pointer-events-none">▶</div>

            {/* Draggable Thumb Knob */}
            <div
              className="w-12 h-12 rounded-full bg-[#c88d2c]/95 border-2 border-[#fef3c7]/85 shadow-lg pointer-events-none transition-transform duration-75"
              style={{
                transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
              }}
            />
          </div>
        </div>

        {/* CENTER (Landscape phones): Interact button + slim Quick Utility Bar anchored along bottom edge */}
        <div className="hidden sm:flex flex-1 justify-center pb-0.5 min-w-0">
          {utilityBlock}
        </div>

        {/* RIGHT: Ergonomic Thumb Action Arc (Attack + Special + Dash + Commander) */}
        <div className={`${drawingWall ? 'hidden' : 'relative'} w-[132px] h-[120px] sm:w-[116px] sm:h-[104px] pointer-events-auto shrink-0`}>
          {/* Special Skill (Top-Left of arc) — immediate multi-touch pointerdown */}
          <button
            type="button"
            data-testid="touch-special-btn"
            style={{ touchAction: 'none' }}
            {...makePowerPointerHandlers('special', setSpecialPressed, onTriggerSpecial)}
            aria-label={`Especial: ${WEAPONS[hud.equippedWeapon].specialName}`}
            className={`absolute top-0 left-5 sm:left-4 w-11 h-11 sm:w-10 sm:h-10 rounded-full border flex flex-col items-center justify-center shadow-lg transition-transform ${
              specialPressed
                ? 'bg-[#0ea5e9]/95 border-[#bae6fd] text-[#082f49] scale-95'
                : 'bg-[#152438]/92 border-[#38bdf8]/60 text-[#e0f2fe]'
            }`}
          >
            <Zap
              className={`w-3.5 h-3.5 ${specialPressed ? 'text-[#082f49]' : 'text-[#38bdf8]'}`}
              aria-hidden="true"
            />
            <span className="text-[8px] font-mono-num font-bold leading-none mt-0.5">
              {hud.specialCooldown > 0 ? `${hud.specialCooldown.toFixed(0)}s` : 'Esp'}
            </span>
          </button>

          {/* Commander Skill (Top-Right of arc) — immediate multi-touch pointerdown */}
          <button
            type="button"
            data-testid="touch-commander-btn"
            style={{ touchAction: 'none' }}
            {...makePowerPointerHandlers('commander', setCommanderPressed, onTriggerCommanderSkill)}
            aria-label={`Habilidad de Comandante: ${hud.commanderSkillName}`}
            className={`absolute top-0 right-1 w-11 h-11 sm:w-10 sm:h-10 rounded-full border flex flex-col items-center justify-center shadow-lg transition-transform ${
              commanderPressed
                ? 'bg-[#c084fc]/95 border-[#fae8ff] text-[#2e1065] scale-95'
                : hud.commanderBuffTimer > 0
                  ? 'bg-[#422006]/95 border-[#facc15] text-[#fef08a]'
                  : 'bg-[#241935]/92 border-[#c084fc]/60 text-[#f3e8ff]'
            }`}
          >
            <Sparkles
              className={`w-3.5 h-3.5 ${commanderPressed ? 'text-[#2e1065]' : 'text-[#e879f9]'}`}
              aria-hidden="true"
            />
            <span className="text-[8px] font-mono-num font-bold leading-none mt-0.5">
              {hud.commanderBuffTimer > 0
                ? `${hud.commanderBuffTimer.toFixed(0)}s`
                : hud.commanderSkillCooldown > 0
                  ? `${hud.commanderSkillCooldown.toFixed(0)}s`
                  : 'Cmd'}
            </span>
          </button>

          {/* Dash Button (Bottom-Left of arc) — immediate multi-touch pointerdown */}
          <button
            type="button"
            data-testid="touch-dash-btn"
            style={{ touchAction: 'none' }}
            {...makePowerPointerHandlers('dash', setDashPressed, onTriggerDash)}
            aria-label="Dash rápido"
            className={`absolute bottom-2 sm:bottom-1.5 left-0 w-11 h-11 sm:w-10 sm:h-10 rounded-full border flex flex-col items-center justify-center shadow-lg transition-transform ${
              dashPressed
                ? 'bg-[#d97706]/95 border-[#fef08a] text-[#161108] scale-95'
                : 'bg-[#192228]/92 border-[#f0c76e]/50 text-[#f3ead8]'
            }`}
          >
            <Wind
              className={`w-3.5 h-3.5 ${dashPressed ? 'text-[#161108]' : 'text-[#f0c76e]'}`}
              aria-hidden="true"
            />
            <span className="text-[8px] font-mono-num font-bold leading-none mt-0.5">
              {hud.dashCooldown > 0 ? `${hud.dashCooldown.toFixed(0)}s` : 'Dash'}
            </span>
          </button>

          {/* Primary Hold-to-Attack Button (Bottom-Right anchor) */}
          <button
            type="button"
            data-testid="touch-attack-btn"
            aria-label="Atacar (mantén presionado para ataque continuo)"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setAttackPressed(true);
              onSetAttackHeld(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setAttackPressed(false);
              onSetAttackHeld(false);
            }}
            onPointerCancel={() => {
              setAttackPressed(false);
              onSetAttackHeld(false);
            }}
            className={`absolute bottom-0 right-0 w-[68px] h-[68px] sm:w-[58px] sm:h-[58px] rounded-full border-2 flex flex-col items-center justify-center shadow-xl transition-transform ${
              attackPressed
                ? 'bg-[#d97706] border-[#fef08a] text-[#161108] scale-95'
                : 'bg-[#2a1d14]/95 border-[#f59e0b]/80 text-[#fde68a]'
            }`}
          >
            <Swords className="w-5 h-5" aria-hidden="true" />
            <span className="text-[9px] font-extrabold uppercase tracking-wide mt-0.5">Atacar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
