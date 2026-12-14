import type { BuildingType } from './types';

// Torres de defensa que disparan: las que pueden ir sobre un cimiento o en un torreón de la muralla.
export type TowerWeapon = 'archer' | 'ballista_tower' | 'brazier_tower' | 'cannon' | 'ice';
export const TOWER_WEAPONS: TowerWeapon[] = ['archer', 'ballista_tower', 'cannon', 'brazier_tower', 'ice'];

export function isTowerWeapon(type: BuildingType | null | undefined): type is TowerWeapon {
  return type === 'archer' || type === 'ballista_tower' || type === 'brazier_tower' || type === 'cannon' || type === 'ice';
}
