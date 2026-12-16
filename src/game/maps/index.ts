import type { BiomeId, BiomeMapLayout } from '../types';
import { buildSharedIslandLayout } from './sharedIslandLayout';

// Constructor del mapa de cada bioma. Por ahora los tres usan el mismo trazado escalado.
const BIOME_MAP_BUILDERS: Record<BiomeId, (biomeId: BiomeId) => BiomeMapLayout> = {
  emerald: buildSharedIslandLayout,
  fjord: buildSharedIslandLayout,
  crater: buildSharedIslandLayout,
};

export function buildBiomeMapLayout(biomeId: BiomeId): BiomeMapLayout {
  return BIOME_MAP_BUILDERS[biomeId](biomeId);
}
