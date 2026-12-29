// Guardado local del progreso permanente y de la partida activa en localStorage.

import { DEFAULT_SAVE_DATA, PERMANENT_UPGRADES, WEAPONS } from './config';
import {
  getNextUpgradeCost,
  getWeaponUpgradeCost,
  sanitizeSaveData,
  sanitizeSavedActiveRun,
  summarizeSavedActiveRun,
} from './rules';
import { buildSaveFile, isSaveObject, readSaveFile } from './SaveFile';
import type {
  BiomeId,
  CommanderId,
  ControlScheme,
  DifficultyId,
  SaveData,
  SavedActiveRun,
  SaveSlotId,
  SaveSlotInfo,
  UpgradeId,
  WeaponId,
} from './types';

const STORAGE_KEY = 'goh_save_v3';
const ACTIVE_RUN_KEY = 'goh_active_run_v1';
const SLOT_KEY = 'goh_save_slot';
export const SAVE_SLOTS: SaveSlotId[] = [1, 2, 3];
const LEGACY_KEYS = ['bastion_del_alba_save_v1', 'bastion_del_alba_save_v2'];

// Claves con el nombre anterior del juego; su contenido se pasa a las claves nuevas.
const RENAMED_KEYS: Array<[oldKey: string, newKey: string]> = [
  ['bastion_del_alba_save_v3', STORAGE_KEY],
  ['bastion_del_alba_active_run_v1', ACTIVE_RUN_KEY],
];

// El espacio 1 usa las claves de siempre, así una partida anterior a los espacios sigue en su lugar.
const slotSuffix = (slot: SaveSlotId) => (slot === 1 ? '' : `_s${slot}`);
const progressKey = (slot: SaveSlotId) => STORAGE_KEY + slotSuffix(slot);
const runKey = (slot: SaveSlotId) => ACTIVE_RUN_KEY + slotSuffix(slot);
const backupKey = (key: string) => `${key}_bak`;

function readProgress(raw: string): SaveData | null {
  const parsed: unknown = JSON.parse(raw);
  return isSaveObject(parsed) ? sanitizeSaveData(parsed) : null;
}

function readRun(raw: string): SavedActiveRun | null {
  return sanitizeSavedActiveRun(JSON.parse(raw));
}

// Texto guardado convertido en partida; null si no hay nada o si está dañado.
function tryRead<T>(raw: string | null, read: (raw: string) => T | null): T | null {
  if (!raw) return null;
  try {
    return read(raw);
  } catch {
    return null;
  }
}

export class SaveManager {
  private data: SaveData;
  private slot: SaveSlotId = 1;
  // El navegador no dejó guardar (espacio lleno o modo privado).
  private failed = false;

  constructor() {
    this.migrateRenamedKeys();
    this.clearLegacySaves();
    this.slot = this.readActiveSlot();
    this.data = this.load();
  }

  private readActiveSlot(): SaveSlotId {
    try {
      const n = Number(window.localStorage.getItem(SLOT_KEY));
      return SAVE_SLOTS.find((s) => s === n) ?? 1;
    } catch {
      return 1;
    }
  }

  // Lee una clave; si está dañada usa la copia anterior y la deja otra vez en su lugar.
  private readWithBackup<T>(key: string, read: (raw: string) => T | null): T | null {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return null;
      const value = tryRead(raw, read);
      if (value) return value;
      const backup = window.localStorage.getItem(backupKey(key));
      const restored = tryRead(backup, read);
      if (restored) window.localStorage.setItem(key, backup!);
      return restored;
    } catch {
      return null;
    }
  }

  // Guarda y conserva lo anterior como copia, siempre que lo anterior se pudiera leer.
  private writeWithBackup<T>(key: string, value: string, read: (raw: string) => T | null): void {
    try {
      const previous = window.localStorage.getItem(key);
      if (previous !== null && previous !== value && tryRead(previous, read)) {
        window.localStorage.setItem(backupKey(key), previous);
      }
    } catch {
      // Sin espacio para la copia: lo importante es guardar la partida.
    }
    try {
      window.localStorage.setItem(key, value);
      this.failed = false;
    } catch {
      this.failed = true;
    }
  }

  private remove(key: string): void {
    try {
      window.localStorage.removeItem(key);
      window.localStorage.removeItem(backupKey(key));
    } catch {
      // Ignore storage restrictions
    }
  }

  public hasFailed(): boolean {
    return this.failed;
  }

  public getSlot(): SaveSlotId {
    return this.slot;
  }

  public listSlots(): SaveSlotInfo[] {
    return SAVE_SLOTS.map((slot) => {
      const progress = slot === this.slot ? this.data : this.readWithBackup(progressKey(slot), readProgress);
      const run = this.readWithBackup(runKey(slot), readRun);
      const kingdoms = progress ? Object.values(progress.biomesCompleted).filter(Boolean).length : 0;
      const played = !!progress && (kingdoms > 0 || progress.crowns > DEFAULT_SAVE_DATA.crowns || progress.totalEnemiesDefeated > 0);
      return {
        slot,
        active: slot === this.slot,
        empty: !run && !played,
        run: summarizeSavedActiveRun(run),
        savedAt: run?.savedAt ?? null,
        kingdoms,
        crowns: progress?.crowns ?? 0,
      };
    });
  }

  // Cambia de espacio. Uno nuevo empieza de cero, pero conserva sonido, controles y dificultad.
  public useSlot(slot: SaveSlotId): void {
    if (slot === this.slot) return;
    const settings = this.data.settings;
    this.slot = slot;
    try {
      window.localStorage.setItem(SLOT_KEY, String(slot));
    } catch {
      this.failed = true;
    }
    const saved = this.readWithBackup(progressKey(slot), readProgress);
    this.data = saved ?? { ...structuredClone(DEFAULT_SAVE_DATA), settings: { ...settings } };
    if (!saved) this.save();
  }

  public deleteSlot(slot: SaveSlotId): void {
    this.remove(progressKey(slot));
    this.remove(runKey(slot));
    if (slot === this.slot) {
      this.data = { ...structuredClone(DEFAULT_SAVE_DATA), settings: this.data.settings };
      this.save();
    }
  }

  public exportSlot(slot: SaveSlotId, now = new Date()): { name: string; text: string } {
    const progress = slot === this.slot ? this.data : this.readWithBackup(progressKey(slot), readProgress);
    const run = this.readWithBackup(runKey(slot), readRun);
    return buildSaveFile({ progress: progress ?? structuredClone(DEFAULT_SAVE_DATA), run }, now);
  }

  // Reemplaza un espacio con un archivo. Devuelve el error, o null si quedó cargado.
  public importSlot(slot: SaveSlotId, text: string): string | null {
    const file = readSaveFile(text);
    if (!file.ok) return file.error;
    const { progress, run } = file.content;
    this.writeWithBackup(progressKey(slot), JSON.stringify(progress), readProgress);
    if (run && !this.failed) this.writeWithBackup(runKey(slot), JSON.stringify(run), readRun);
    if (this.failed) return 'El navegador no dejó guardar la partida. Libera espacio o sal del modo privado.';
    if (!run) this.remove(runKey(slot));
    if (slot === this.slot) this.data = progress;
    return null;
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
    return this.readWithBackup(progressKey(this.slot), readProgress) ?? structuredClone(DEFAULT_SAVE_DATA);
  }

  public save(): void {
    this.writeWithBackup(progressKey(this.slot), JSON.stringify(this.data), readProgress);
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

  public setCloseView(closeView: boolean): void {
    this.data.settings.closeView = closeView;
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
    return this.readWithBackup(runKey(this.slot), readRun);
  }

  public saveActiveRun(run: SavedActiveRun): void {
    this.writeWithBackup(runKey(this.slot), JSON.stringify(run), readRun);
  }

  public clearActiveRun(): void {
    this.remove(runKey(this.slot));
  }

  public resetProgress(): void {
    this.clearLegacySaves();
    this.clearActiveRun();
    this.data = structuredClone(DEFAULT_SAVE_DATA);
    this.save();
  }
}
