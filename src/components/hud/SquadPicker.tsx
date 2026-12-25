import { Minus, Plus } from 'lucide-react';
import { SQUAD_FORMATIONS } from '../../game/SquadFormation';
import type { GameHUDProps } from './hudProps';

// Cuántas tropas de cada tipo van con el héroe.
export function SquadPicker({ hud, onSetUnitSquadCount }: Pick<GameHUDProps, 'hud' | 'onSetUnitSquadCount'>) {
  return (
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
              className="goh-btn-secondary h-6 w-6 rounded flex items-center justify-center cursor-pointer disabled:opacity-35"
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
              className="goh-btn-secondary h-6 w-6 rounded flex items-center justify-center cursor-pointer disabled:opacity-35"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function FormationPicker({ hud, onSetSquadFormation }: Pick<GameHUDProps, 'hud' | 'onSetSquadFormation'>) {
  const active = SQUAD_FORMATIONS.find((f) => f.id === hud.squadFormation) ?? SQUAD_FORMATIONS[0];
  return (
    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
      <span className="text-[11px] text-[#cbd5e1]">
        <span className="font-semibold">Formación:</span> {active.hint}
      </span>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Formación de las tropas">
        {SQUAD_FORMATIONS.map((f) => (
          <button
            key={f.id}
            type="button"
            data-testid={`formation-btn-${f.id}`}
            aria-pressed={f.id === active.id}
            onClick={() => onSetSquadFormation(f.id)}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
              f.id === active.id
                ? 'bg-[#1d4ed8] text-white border-[#60a5fa]'
                : 'bg-[#0e131c] border-white/15 text-[#cbd5e1] hover:bg-[#1a2232]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}
