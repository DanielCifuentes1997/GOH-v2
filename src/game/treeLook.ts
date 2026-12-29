import * as THREE from 'three';
import type { TreeSpecies, TreeSpot } from './TreeField';
import type { BiomeId } from './types';

// Parte de cada zona que son pinos; el resto son robles.
const PINE_SHARE: Record<BiomeId, Record<string, number>> = {
  emerald: { forest: 0.5, mountains: 1, swamp: 0.1, other: 0.22 },
  fjord: { swamp: 0.7, other: 1 },
  crater: { other: 0 },
};

// Tonos que multiplican el color real de la hoja.
const TINTS: Record<BiomeId, { base: [number, number, number]; alt: [number, number, number] }> = {
  emerald: { base: [0.9, 1, 0.78], alt: [1.12, 1.08, 0.72] },
  fjord: { base: [0.95, 0.95, 1], alt: [1.2, 1.1, 1.15] },
  crater: { base: [1.5, 0.74, 0.42], alt: [1.15, 0.62, 0.42] },
};

const PINE_TONE = new THREE.Color().setRGB(0.6, 0.86, 0.86);

function hash(x: number, z: number): number {
  const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

// Especie, tono y nieve de un árbol según el bioma y la zona; depende solo del sitio, así cada mapa siempre sale igual.
export function treeLook(
  biomeId: BiomeId,
  regionId: string,
  x: number,
  y: number,
  z: number,
  mix: number,
): Pick<TreeSpot, 'species' | 'tint' | 'snow'> {
  const share = PINE_SHARE[biomeId];
  const species: TreeSpecies = hash(x, z) < (share[regionId] ?? share.other) ? 'pine' : 'oak';
  const { base, alt } = TINTS[biomeId];
  const tint = new THREE.Color().setRGB(...base).lerp(new THREE.Color().setRGB(...alt), mix);
  // La aguja del pino es más oscura y fría que la hoja del roble.
  if (species === 'pine') tint.multiply(PINE_TONE);
  if (regionId === 'swamp') tint.multiplyScalar(0.72);
  else if (regionId === 'forest') tint.multiplyScalar(0.84);
  const high = regionId === 'mountains' && y > 5;
  const snow = biomeId === 'fjord' ? 0.72 + hash(z, x) * 0.28 : high && biomeId !== 'crater' ? 0.75 : 0;
  return { species, tint, snow };
}
