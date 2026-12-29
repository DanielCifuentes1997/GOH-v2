import { Bell, Lock, Moon, Sun, X } from 'lucide-react';
import { getControlKeyLabels } from '../../game/rules';
import type { GameHUDProps } from './hudProps';

type BattleModalProps = Pick<GameHUDProps, 'hud' | 'onStartNight' | 'onCloseBattleMenu'>;

// Antes de la batalla del día: quién ataca, cómo se adaptó y qué hay en la defensa. Se abre aunque falte la misión.
export function BattleModal({ hud, onStartNight, onCloseBattleMenu }: BattleModalProps) {
  if (!hud.battleMenuOpen) return null;
  const kl = getControlKeyLabels(hud.controlScheme);
  const pending = hud.missionOfDay && !hud.missionOfDay.completed ? hud.missionOfDay : null;

  return (
    <div
      data-modal-open="true"
      data-testid="battle-modal"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Batalla del día ${hud.night}`}
    >
      <div className="goh-panel w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">Batalla del día {hud.night}</h2>
            <p className="text-xs text-[#b8ae9c] flex items-center gap-1.5">
              {hud.battleAtNight ? (
                <Moon className="w-3.5 h-3.5 text-[#93c5fd]" aria-hidden="true" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-[#facc15]" aria-hidden="true" />
              )}
              Ataque {hud.battleAtNight ? 'de noche' : 'de día'} · {hud.factionName}
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseBattleMenu}
            aria-label="Cerrar la ventana de batalla"
            className="goh-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4 space-y-3.5">
          <section>
            <h3 className="text-xs font-bold text-[#fca5a5] mb-1">Quiénes vienen</h3>
            <ul data-testid="incoming-enemies" className="grid grid-cols-2 gap-x-5 text-sm">
              {hud.incomingSummary.map((item) => (
                <li key={item.type} className="flex justify-between gap-2 border-b border-white/8 py-1">
                  <span className="truncate">{item.name}</span>
                  <span className="font-mono-num font-bold text-[#fde047]">{item.count}</span>
                </li>
              ))}
            </ul>
          </section>

          <p className="text-xs text-[#d6cbb8]">Nadie sabe por dónde atacarán: pueden venir juntos o repartidos.</p>

          {hud.adaptationNotice && (
            <p data-testid="adaptation-notice" className="text-xs leading-relaxed text-[#fde68a]">
              {hud.adaptationNotice} (cerca del 30 % de su ejército).
            </p>
          )}

          <p className="text-xs text-[#d6cbb8]">
            Tu defensa: {hud.totalSoldiersAvailable} {hud.totalSoldiersAvailable === 1 ? 'soldado' : 'soldados'}
            {hud.squadCount > 0 ? ` (${hud.squadCount} contigo)` : ''} ·{' '}
            {hud.wall.exists ? (hud.wall.repairCost > 0 ? 'muralla dañada' : 'muralla en pie') : 'sin muralla'} · castillo nivel{' '}
            {hud.castleLevel}
          </p>

          {pending && (
            <p className="flex items-start gap-2 rounded-lg bg-[#2b2110] px-3 py-2 text-xs text-[#fde68a]">
              <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
              <span>Primero cumple la misión de hoy: {pending.title}.</span>
            </p>
          )}
        </div>

        <div className="shrink-0 flex items-center justify-end gap-2 px-4 py-2.5 sm:px-5 sm:py-3 border-t border-[#d6b370]/25 bg-[#121720]">
          <button
            type="button"
            data-testid="battle-cancel-btn"
            onClick={onCloseBattleMenu}
            className="goh-btn-secondary rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            Seguir preparándome
          </button>
          <button
            type="button"
            data-testid="battle-confirm-btn"
            disabled={!!pending}
            onClick={onStartNight}
            className="goh-btn-primary rounded-lg px-4 py-2 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            <span>Empezar la batalla [{kl.night}]</span>
          </button>
        </div>
      </div>
    </div>
  );
}
