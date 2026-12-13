import { CheckCircle2, Flame, Infinity as InfinityIcon, Mountain, Snowflake, X } from 'lucide-react';
import { useState } from 'react';
import { BIOMES, BIOME_ORDER, DIFFICULTIES, FACTIONS } from '../game/config';
import type { BiomeId, DifficultyId, SaveData } from '../game/types';

interface BiomeModalProps {
  save: SaveData;
  onSelectBiome: (biomeId: BiomeId, isInfinite: boolean) => void;
  onChangeDifficulty: (diff: DifficultyId) => void;
  onClose: () => void;
}

export function BiomeModal({ save, onSelectBiome, onChangeDifficulty, onClose }: BiomeModalProps) {
  const [infiniteMode, setInfiniteMode] = useState(false);

  const iconFor = (id: BiomeId) => {
    if (id === 'emerald') return <Mountain className="w-5 h-5 text-[#4ade80]" aria-hidden="true" />;
    if (id === 'fjord') return <Snowflake className="w-5 h-5 text-[#7dd3fc]" aria-hidden="true" />;
    return <Flame className="w-5 h-5 text-[#fb923c]" aria-hidden="true" />;
  };

  const accentSwatch = (id: BiomeId) => {
    if (id === 'emerald') return '#3f7d3a';
    if (id === 'fjord') return '#4b8fb5';
    return '#c24118';
  };

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Selector de Biomas"
    >
      <div className="bastion-panel w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">
              Selector de Biomas y Dificultad
            </h2>
            <p className="text-[11px] text-[#b8ae9c] truncate">
              3 biomas con cuevas, islas por barco, misiones y Jefe Final.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Selector de Biomas"
            className="bastion-btn-secondary flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
        {/* Difficulty + Campaign/Infinite Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#12161d] border border-[#d6b370]/22 px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-[#fbf5e8] flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#f97316]" aria-hidden="true" />
                <span>Dificultad</span>
              </div>
              <p className="text-[11px] text-[#b8ae9c] mt-0.5">
                {DIFFICULTIES[save.settings.difficulty].description}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d1117] border border-white/10 shrink-0">
              {(['normal', 'hard'] as DifficultyId[]).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => onChangeDifficulty(diff)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    save.settings.difficulty === diff
                      ? diff === 'hard'
                        ? 'bg-[#b91c1c] text-white'
                        : 'bg-[#c88d2c] text-[#161108]'
                      : 'text-[#b8ae9c] hover:text-white'
                  }`}
                >
                  {DIFFICULTIES[diff].name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#12161d] border border-[#d6b370]/22 px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-[#fbf5e8] flex items-center gap-1.5">
                <InfinityIcon className="w-4 h-4 text-[#f0c76e]" aria-hidden="true" />
                <span>Modo de Juego</span>
              </div>
              <p className="text-[11px] text-[#b8ae9c] mt-0.5">
                Récord Infinito: Noche {save.bestInfiniteNight}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d1117] border border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setInfiniteMode(false)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  !infiniteMode ? 'bg-[#c88d2c] text-[#161108]' : 'text-[#b8ae9c] hover:text-white'
                }`}
              >
                Campaña
              </button>
              <button
                type="button"
                onClick={() => setInfiniteMode(true)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  infiniteMode ? 'bg-[#c88d2c] text-[#161108]' : 'text-[#b8ae9c] hover:text-white'
                }`}
              >
                Infinito
              </button>
            </div>
          </div>
        </div>

        {/* 3 Biomes Grid */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {BIOME_ORDER.map((id, idx) => {
            const b = BIOMES[id];
            const completed = save.biomesCompleted[id];
            return (
              <div
                key={id}
                className="rounded-lg bg-[#12161d] border border-[#d6b370]/26 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div
                    className="h-20 px-4 py-3 flex flex-col justify-between"
                    style={{
                      background: `linear-gradient(135deg, ${accentSwatch(id)} 0%, #151a22 100%)`,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white/85">Nivel {idx + 1}</span>
                      {completed && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#86efac]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Completado
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {iconFor(id)}
                      <h3 className="font-display text-lg font-bold text-white">{b.name}</h3>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs text-[#f0c76e] font-medium">
                      {infiniteMode ? 'Oleadas Infinitas · Jefe cada 5 Noches' : b.subtitle}
                    </div>
                    <p className="text-xs text-[#b8ae9c] mt-2 leading-relaxed">{b.description}</p>
                    {(() => {
                      const faction = FACTIONS[b.factionId];
                      return (
                        <div className="mt-3 pt-2.5 border-t border-white/8 space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#94a3b8]">Facción:</span>
                            <span className="font-bold" style={{ color: faction.accentColor }}>
                              {faction.name}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#94a3b8] leading-snug">{faction.tagline}</div>
                          <div className="text-[#d6cbb8] pt-1">
                            Jefe (3 Fases): <span className="font-semibold text-[#fca5a5]">{b.bossName}</span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                <div className="px-4 pb-4">
                  <button
                    type="button"
                    onClick={() => onSelectBiome(id, infiniteMode)}
                    className="bastion-btn-primary w-full rounded-lg px-4 py-2.5 text-xs font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap"
                  >
                    {infiniteMode ? `Desafiar ${b.name}` : `Jugar ${b.name}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
}
