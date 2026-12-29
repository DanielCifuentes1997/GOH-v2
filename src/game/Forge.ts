// La Herrería: armas y mejoras del héroe que se compran con el oro de la campaña.
import { UPGRADES, UPGRADE_ORDER, WEAPONS, WEAPON_ORDER } from './config';
import type { ForgeState, UpgradeId, WeaponId } from './types';

// Las armas ya abiertas se conservan; los niveles y las mejoras empiezan de nuevo en cada reino.
export function createForge(weaponsUnlocked: Record<WeaponId, boolean>): ForgeState {
  return {
    weaponsUnlocked: { ...weaponsUnlocked, sword: true },
    weaponLevels: { sword: 1, bow: 1, staff: 1 },
    upgrades: { vitality: 0, boots: 0, siege: 0 },
  };
}

export function getWeaponUpgradeCost(id: WeaponId, currentLevel: number): number {
  return Math.round(WEAPONS[id].upgradeBaseCost * Math.pow(1.48, Math.max(0, currentLevel - 1)));
}

export function getNextUpgradeCost(id: UpgradeId, currentLevel: number): number | null {
  const cfg = UPGRADES[id];
  return currentLevel >= cfg.maxLevel ? null : (cfg.costs[currentLevel] ?? null);
}

// Precio de abrir el arma o de subirla de nivel; null cuando ya está al máximo.
export function weaponCost(forge: ForgeState, id: WeaponId): number | null {
  if (!forge.weaponsUnlocked[id]) return WEAPONS[id].unlockCost;
  const level = forge.weaponLevels[id];
  return level >= WEAPONS[id].maxLevel ? null : getWeaponUpgradeCost(id, level);
}

export function upgradeCost(forge: ForgeState, id: UpgradeId): number | null {
  return getNextUpgradeCost(id, forge.upgrades[id]);
}

export interface ForgePurchase {
  forge: ForgeState;
  cost: number;
}

export function buyWeapon(forge: ForgeState, id: WeaponId, gold: number): ForgePurchase | null {
  const cost = weaponCost(forge, id);
  if (cost === null || gold < cost) return null;
  if (!forge.weaponsUnlocked[id]) {
    return { cost, forge: { ...forge, weaponsUnlocked: { ...forge.weaponsUnlocked, [id]: true } } };
  }
  return { cost, forge: { ...forge, weaponLevels: { ...forge.weaponLevels, [id]: forge.weaponLevels[id] + 1 } } };
}

export function buyUpgrade(forge: ForgeState, id: UpgradeId, gold: number): ForgePurchase | null {
  const cost = upgradeCost(forge, id);
  if (cost === null || gold < cost) return null;
  return { cost, forge: { ...forge, upgrades: { ...forge.upgrades, [id]: forge.upgrades[id] + 1 } } };
}

const clampLevel = (raw: unknown, min: number, max: number) =>
  typeof raw === 'number' && Number.isFinite(raw) ? Math.max(min, Math.min(max, Math.floor(raw))) : min;

// Las partidas anteriores a la Herrería no la traen: empiezan con la espada.
export function sanitizeForge(raw: unknown): ForgeState {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<ForgeState>;
  const forge = createForge({ sword: true, bow: src.weaponsUnlocked?.bow === true, staff: src.weaponsUnlocked?.staff === true });
  for (const id of WEAPON_ORDER) forge.weaponLevels[id] = clampLevel(src.weaponLevels?.[id], 1, WEAPONS[id].maxLevel);
  for (const id of UPGRADE_ORDER) forge.upgrades[id] = clampLevel(src.upgrades?.[id], 0, UPGRADES[id].maxLevel);
  return forge;
}
