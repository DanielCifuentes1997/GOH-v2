import type { BiomeId, BiomeMapLayout } from '../types';
import { buildCraterLayout, CRATER_SHAPE } from './crater';
import { buildEsmeraldaLayout, ESMERALDA_SHAPE } from './esmeralda';
import { buildFiordoLayout, FIORDO_SHAPE } from './fiordo';
import type { WorldShape } from './worldShape';

// Constructor del mapa de cada bioma; cada uno tiene su mapa propio.
const BIOME_MAP_BUILDERS: Record<BiomeId, (biomeId: BiomeId) => BiomeMapLayout> = {
  emerald: buildEsmeraldaLayout,
  fjord: buildFiordoLayout,
  crater: buildCraterLayout,
};

// Forma propia de la isla principal; sin forma, el bioma usa la isla redonda de siempre.
const BIOME_SHAPES: Partial<Record<BiomeId, WorldShape>> = {
  emerald: ESMERALDA_SHAPE,
  fjord: FIORDO_SHAPE,
  crater: CRATER_SHAPE,
};

export function buildBiomeMapLayout(biomeId: BiomeId): BiomeMapLayout {
  return BIOME_MAP_BUILDERS[biomeId](biomeId);
}

export function getWorldShape(biomeId: BiomeId): WorldShape | null {
  return BIOME_SHAPES[biomeId] ?? null;
}
