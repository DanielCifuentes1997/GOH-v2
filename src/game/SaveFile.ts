// Archivo de partida: lo que se descarga y se vuelve a cargar en otro navegador o aparato.
import { sanitizeSaveData, sanitizeSavedActiveRun, summarizeSavedActiveRun } from './rules';
import type { SaveData, SavedActiveRun } from './types';

const FILE_APP = 'goh';
const FILE_FORMAT = 1;
export const MAX_SAVE_FILE_BYTES = 2_000_000;

export interface SaveFileContent {
  progress: SaveData;
  run: SavedActiveRun | null;
}

export type SaveFileResult = { ok: true; content: SaveFileContent } | { ok: false; error: string };

export function buildSaveFile(content: SaveFileContent, now: Date): { name: string; text: string } {
  const summary = summarizeSavedActiveRun(content.run);
  const place = summary ? `${summary.biomeId}-dia-${summary.night}` : 'progreso';
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return {
    name: `goh-${place}-${date}.json`,
    text: JSON.stringify({ app: FILE_APP, format: FILE_FORMAT, exportedAt: now.toISOString(), ...content }),
  };
}

export function readSaveFile(text: string): SaveFileResult {
  if (text.length > MAX_SAVE_FILE_BYTES) return { ok: false, error: 'El archivo es demasiado grande para ser una partida.' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El archivo no se puede leer. Puede estar incompleto.' };
  }
  const file = raw as { app?: unknown; format?: unknown; progress?: unknown; run?: unknown } | null;
  if (!file || typeof file !== 'object' || file.app !== FILE_APP || !isSaveObject(file.progress)) {
    return { ok: false, error: 'Este archivo no es una partida de Guardians of the Hold.' };
  }
  if (typeof file.format !== 'number' || file.format > FILE_FORMAT) {
    return { ok: false, error: 'La partida es de una versión más nueva del juego. Actualiza la página e inténtalo otra vez.' };
  }
  const run = file.run ? sanitizeSavedActiveRun(file.run) : null;
  if (file.run && !run) return { ok: false, error: 'La partida del archivo está dañada.' };
  return { ok: true, content: { progress: sanitizeSaveData(file.progress), run } };
}

export function isSaveObject(raw: unknown): raw is object {
  return !!raw && typeof raw === 'object' && !Array.isArray(raw) && 'weaponsUnlocked' in raw && 'settings' in raw;
}
