import { Swords, Users, X } from 'lucide-react';
import type { GameHUDProps } from './hudProps';
import { FormationPicker, SquadPicker } from './SquadPicker';

type FinalBattleModalProps = Pick<
  GameHUDProps,
  'hud' | 'onSetUnitSquadCount' | 'onSetAllSquad' | 'onSetSquadFormation' | 'onStartAssault' | 'onCloseAssaultMenu'
>;

// Antes de la batalla final: quién marcha con el héroe, quién se queda en la muralla y en qué formación.
export function FinalBattleModal({
  hud,
  onSetUnitSquadCount,
  onSetAllSquad,
  onSetSquadFormation,
  onStartAssault,
  onCloseAssaultMenu,
}: FinalBattleModalProps) {
  const info = hud.assault;
  if (!info?.menuOpen) return null;
  const staying = hud.totalSoldiersAvailable - hud.squadCount;
  const warnings = [
    hud.squadCount === 0 && 'Ninguna tropa va contigo: atacarías la fortaleza solo.',
    staying === 0 && 'Nadie se queda a defender: si destruyen un cuartel, sus tropas también desaparecen en el campo.',
    !info.hasWall && 'No tienes muralla: quienes se queden defenderán alrededor del castillo.',
  ].filter((w): w is string => Boolean(w));

  return (
    <div
      data-modal-open="true"
      data-testid="final-battle-modal"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Batalla final"
    >
      <div className="goh-panel w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">Batalla final</h2>
            <p className="text-[11px] text-[#b8ae9c] truncate">
              {info.fortressName} · <span className="text-[#fca5a5] font-bold">{info.lordName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseAssaultMenu}
            aria-label="Cerrar la batalla final"
            className="goh-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4 space-y-3.5">
          <p className="text-xs text-[#d6cbb8] leading-relaxed">
            El enemigo te espera en el campo con todo su ejército, y dos grupos atacarán tu castillo por los lados. Véncelo,
            persíguelo hasta su muralla, derriba la puerta y destruye su castillo. Si cae el tuyo, repites el día.
          </p>

          <div className="rounded-lg bg-[#1d1214] border border-[#ef4444]/30 px-3 py-2 text-xs">
            <span className="font-bold text-[#fca5a5]">Su ejército: </span>
            {info.enemies.map((e, i) => (
              <span key={e.type}>
                {i > 0 && ' · '}
                {e.name} <span className="font-mono-num font-bold text-[#fde047]">×{e.count}</span>
              </span>
            ))}
          </div>

          {warnings.length > 0 && (
            <ul className="rounded-lg bg-[#2b2110] border border-[#f59e0b]/40 px-3 py-2 text-xs text-[#fde68a] space-y-0.5">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}

          <div className="rounded-lg bg-[#131924] border border-[#60a5fa]/30 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-[#e0f2fe] flex items-center gap-2 flex-wrap">
                <Users className="w-4 h-4 text-[#60a5fa]" aria-hidden="true" />
                <span data-testid="final-battle-going">Marchan contigo: {hud.squadCount}</span>
                <span className="text-[#d6d3d1]" data-testid="final-battle-staying">
                  · {info.hasWall ? 'Se quedan en la muralla' : 'Se quedan a defender'}: {staying}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={hud.totalSoldiersAvailable <= 0}
                  onClick={() => onSetAllSquad(true)}
                  className="goh-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                >
                  Todos
                </button>
                <button
                  type="button"
                  disabled={hud.squadCount <= 0}
                  onClick={() => onSetAllSquad(false)}
                  className="goh-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                >
                  Ninguno
                </button>
              </div>
            </div>
            <SquadPicker hud={hud} onSetUnitSquadCount={onSetUnitSquadCount} />
            <FormationPicker hud={hud} onSetSquadFormation={onSetSquadFormation} />
          </div>

        </div>

        <div className="shrink-0 flex items-center justify-end gap-2 px-4 py-2.5 sm:px-5 sm:py-3 border-t border-[#d6b370]/25 bg-[#121720]">
          <button
            type="button"
            onClick={onCloseAssaultMenu}
            className="goh-btn-secondary rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            Seguir preparándome
          </button>
          <button
            type="button"
            data-testid="start-assault-btn"
            onClick={onStartAssault}
            className="goh-btn-primary rounded-lg px-4 py-2 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Swords className="w-4 h-4" aria-hidden="true" />
            <span>¡Al ataque!</span>
          </button>
        </div>
      </div>
    </div>
  );
}
