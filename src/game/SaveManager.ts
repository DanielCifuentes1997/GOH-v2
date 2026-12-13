// Guardado local del progreso permanente y de la partida activa en localStorage.

import { DEFAULT_SAVE_DATA, PERMANENT_UPGRADES, WEAPONS } from './config';
import { getNextUpgradeCost, getWeaponUpgradeCost, sanitizeSaveData, sanitizeSavedActiveRun } from './rules';
import type { BiomeId, CommanderId, ControlScheme, DifficultyId, SaveData, SavedActiveRun, UpgradeId, WeaponId } from './types';

const STORAGE_KEY = 'goh_save_v3';
const ACTIVE_RUN_KEY = 'goh_active_run_v1';
const LEGACY_KEYS = ['bastion_del_alba_save_v1', 'bastion_del_alba_save_v2'];

// Claves con el nombre anterior del juego; su contenido se pasa a las claves nuevas.
const RENAMED_KEYS: Array<[oldKey: string, newKey: string]> = [
  ['bastion_del_alba_save_v3', STORAGE_KEY],
  ['bastion_del_alba_active_run_v1', ACTIVE_RUN_KEY],
];

export class SaveManager {
  private data: SaveData;

  constructor() {
    this.migrateRenamedKeys();
    this.clearLegacySaves();
    this.data = this.load();
  }

  private migrateRenamedKeys(): void {
    try {
      for (const [oldKey, newKey] of RENAMED_KEYS) {
        const oldValue = window.localStorage.getItem(oldKey);
        if (oldValue === null) continue;
        if (window.localStorage.getItem(newKey) === null) {
          window.localStorage.setItem(newKey, oldValue);
        }
        window.localStorage.removeItem(oldKey);
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  private clearLegacySaves(): void {
    try {
      for (const k of LEGACY_KEYS) {
        window.localStorage.removeItem(k);
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  public load(): SaveData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE_DATA);
      return sanitizeSaveData(JSON.parse(raw));
    } catch {
      return structuredClone(DEFAULT_SAVE_DATA);
    }
  }

  public save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota / private browsing errors cleanly
    }
  }

  public getData(): SaveData {
    return this.data;
  }

  public addCrowns(amount: number): void {
    if (amount <= 0) return;
    this.data.crowns += Math.floor(amount);
    this.save();
  }

  public recordEnemyKill(): void {
    this.data.totalEnemiesDefeated += 1;
  }

  public recordBiomeComplete(biomeId: BiomeId): void {
    this.data.biomesCompleted[biomeId] = true;
    this.save();
  }

  public recordInfiniteNight(night: number): void {
    if (night > this.data.bestInfiniteNight) {
      this.data.bestInfiniteNight = night;
      this.save();
    }
  }

  public setMuted(muted: boolean): void {
    this.data.settings.muted = muted;
    this.save();
  }

  public setAutoAttack(enabled: boolean): void {
    this.data.settings.autoAttack = enabled;
    this.save();
  }

  public setDifficulty(difficulty: DifficultyId): void {
    this.data.settings.difficulty = difficulty;
    this.save();
  }

  public setCommander(commanderId: CommanderId): void {
    this.data.settings.commanderId = commanderId;
    this.save();
  }

  public setControlScheme(controlScheme: ControlScheme): void {
    this.data.settings.controlScheme = controlScheme;
    this.save();
  }

  public unlockOrUpgradeWeapon(weaponId: WeaponId): boolean {
    const cfg = WEAPONS[weaponId];
    if (!this.data.weaponsUnlocked[weaponId]) {
      if (this.data.crowns < cfg.unlockCost) return false;
      this.data.crowns -= cfg.unlockCost;
      this.data.weaponsUnlocked[weaponId] = true;
      this.data.weaponLevels[weaponId] = 1;
      this.save();
      return true;
    }

    const currentLv = this.data.weaponLevels[weaponId];
    if (currentLv >= cfg.maxLevel) return false;
    const cost = getWeaponUpgradeCost(weaponId, currentLv);
    if (this.data.crowns < cost) return false;

    this.data.crowns -= cost;
    this.data.weaponLevels[weaponId] = currentLv + 1;
    this.save();
    return true;
  }

  public buyPermanentUpgrade(upgradeId: UpgradeId): boolean {
    const currentLv = this.data.upgrades[upgradeId];
    const cost = getNextUpgradeCost(upgradeId, currentLv);
    if (cost === null || currentLv >= PERMANENT_UPGRADES[upgradeId].maxLevel) return false;
    if (this.data.crowns < cost) return false;

    this.data.crowns -= cost;
    this.data.upgrades[upgradeId] = currentLv + 1;
    this.save();
    return true;
  }

  public loadActiveRun(): SavedActiveRun | null {
    try {
      const raw = window.localStorage.getItem(ACTIVE_RUN_KEY);
      if (!raw) return null;
      return sanitizeSavedActiveRun(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  public saveActiveRun(run: SavedActiveRun): void {
    try {
      window.localStorage.setItem(ACTIVE_RUN_KEY, JSON.stringify(run));
    } catch {
      // Ignore quota / private browsing errors cleanly
    }
  }

  public clearActiveRun(): void {
    try {
      window.localStorage.removeItem(ACTIVE_RUN_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }

  public resetProgress(): void {
    this.clearLegacySaves();
    this.clearActiveRun();
    this.data = structuredClone(DEFAULT_SAVE_DATA);
    this.save();
  }
}
