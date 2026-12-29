import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { DEFAULT_SAVE_DATA } from './config';
import { sanitizeSavedActiveRun } from './rules';
import { SaveManager } from './SaveManager';

// localStorage en memoria para correr SaveManager fuera del navegador.
class MemoryStorage {
  private items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.has(key) ? this.items.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, String(value));
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
  keys(): string[] {
    return [...this.items.keys()].sort();
  }
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };
});

test('las partidas guardadas con el nombre anterior se pasan a las claves nuevas', () => {
  const manager = new SaveManager();
  const original = { ...manager.getData(), crowns: 77 };
  storage.removeItem('goh_save_v3');
  storage.setItem('bastion_del_alba_save_v3', JSON.stringify(original));
  storage.setItem('bastion_del_alba_active_run_v1', '{"marcador":1}');

  const migrated = new SaveManager();

  assert.equal(migrated.getData().crowns, 77);
  assert.equal(storage.getItem('goh_active_run_v1'), '{"marcador":1}');
  assert.equal(storage.getItem('bastion_del_alba_save_v3'), null);
  assert.equal(storage.getItem('bastion_del_alba_active_run_v1'), null);
});

test('si ya existe la clave nueva, no se sobrescribe con la anterior', () => {
  storage.setItem('goh_save_v3', JSON.stringify({ ...new SaveManager().getData(), crowns: 5 }));
  storage.setItem('bastion_del_alba_save_v3', JSON.stringify({ ...new SaveManager().getData(), crowns: 999 }));

  const manager = new SaveManager();

  assert.equal(manager.getData().crowns, 5);
  assert.equal(storage.getItem('bastion_del_alba_save_v3'), null);
});

test('el progreso se guarda y se vuelve a cargar con las claves nuevas', () => {
  const manager = new SaveManager();
  manager.addCrowns(12);

  const reloaded = new SaveManager();

  assert.equal(reloaded.getData().crowns, manager.getData().crowns);
  assert.ok(storage.keys().includes('goh_save_v3'));
  assert.ok(!storage.keys().some((k) => k.startsWith('bastion_')));
});

function sampleRun(night: number, gold: number) {
  return sanitizeSavedActiveRun({ biomeId: 'emerald', night, gold, savedAt: 1_700_000_000_000 })!;
}

test('una partida dañada se recupera sola de la copia anterior', () => {
  const manager = new SaveManager();
  manager.addCrowns(5);
  manager.addCrowns(7);
  manager.saveActiveRun(sampleRun(2, 100));
  manager.saveActiveRun(sampleRun(3, 250));
  const full = storage.getItem('goh_active_run_v1')!;
  storage.setItem('goh_active_run_v1', full.slice(0, 40));
  storage.setItem('goh_save_v3', '{"crowns":');

  const recovered = new SaveManager();

  assert.equal(recovered.loadActiveRun()?.night, 2);
  assert.equal(recovered.getData().crowns, manager.getData().crowns - 7);
  assert.equal(new SaveManager().loadActiveRun()?.night, 2, 'la recuperada no quedó guardada');
});

test('guardar encima de una partida dañada no pisa la copia buena', () => {
  const manager = new SaveManager();
  manager.saveActiveRun(sampleRun(2, 100));
  manager.saveActiveRun(sampleRun(3, 250));
  storage.setItem('goh_active_run_v1', 'null');
  manager.saveActiveRun(sampleRun(4, 300));
  storage.setItem('goh_active_run_v1', 'basura');

  assert.equal(new SaveManager().loadActiveRun()?.night, 2);
});

test('borrar la partida también borra su copia, para que no vuelva a aparecer', () => {
  const manager = new SaveManager();
  manager.saveActiveRun(sampleRun(2, 100));
  manager.saveActiveRun(sampleRun(3, 250));
  manager.clearActiveRun();

  assert.equal(manager.loadActiveRun(), null);
  assert.ok(!storage.keys().some((k) => k.startsWith('goh_active_run')));
});

test('la partida de antes de los espacios queda en el 1 y los demás no la tocan', () => {
  storage.setItem('goh_save_v3', JSON.stringify({ ...new SaveManager().getData(), crowns: 44 }));
  storage.setItem('goh_active_run_v1', JSON.stringify(sampleRun(6, 500)));
  const manager = new SaveManager();
  assert.deepEqual(manager.listSlots().map((s) => s.empty), [false, true, true]);
  assert.equal(manager.listSlots()[0].run?.night, 6);

  manager.setMuted(true);
  manager.useSlot(2);
  assert.equal(manager.getData().crowns, DEFAULT_SAVE_DATA.crowns);
  assert.equal(manager.getData().settings.muted, true, 'el espacio nuevo conserva los ajustes');
  assert.equal(manager.loadActiveRun(), null);
  manager.saveActiveRun(sampleRun(1, 36));
  manager.addCrowns(3);

  const reopened = new SaveManager();
  assert.equal(reopened.getSlot(), 2);
  assert.equal(reopened.loadActiveRun()?.night, 1);
  reopened.deleteSlot(2);
  assert.deepEqual(reopened.listSlots().map((s) => s.empty), [false, true, true]);
  reopened.useSlot(1);
  assert.equal(reopened.loadActiveRun()?.night, 6);
  assert.equal(reopened.getData().crowns, 44);
});

test('un archivo descargado se carga igual en otro navegador', () => {
  const manager = new SaveManager();
  manager.addCrowns(90);
  const run = sampleRun(5, 320);
  manager.saveActiveRun({ ...run, dawn: run });
  const file = manager.exportSlot(1, new Date(2026, 11, 29));
  assert.equal(file.name, 'goh-emerald-dia-5-2026-12-29.json');

  storage = new MemoryStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  const other = new SaveManager();
  assert.equal(other.importSlot(3, file.text), null);
  other.useSlot(3);
  assert.deepEqual(other.getData(), manager.getData());
  assert.deepEqual(other.loadActiveRun(), { ...run, dawn: run });
});

test('un archivo que no sirve no toca la partida que ya estaba', () => {
  const manager = new SaveManager();
  manager.saveActiveRun(sampleRun(4, 200));
  const good = JSON.parse(manager.exportSlot(1).text);
  const bad: Array<[string, RegExp]> = [
    ['', /no se puede leer/],
    ['{"app":"goh","progress":', /no se puede leer/],
    ['null', /no es una partida/],
    ['[1,2]', /no es una partida/],
    ['{"nombre":"otro juego"}', /no es una partida/],
    [JSON.stringify({ ...good, format: 99 }), /versión más nueva/],
    [JSON.stringify({ ...good, run: { biomeId: 'inventado' } }), /dañada/],
    ['x'.repeat(2_000_001), /demasiado grande/],
  ];
  for (const [text, message] of bad) assert.match(manager.importSlot(1, text) ?? '', message);
  assert.equal(manager.loadActiveRun()?.night, 4);
});

test('si el navegador no deja guardar, el juego lo sabe y puede avisar', () => {
  const manager = new SaveManager();
  assert.equal(manager.hasFailed(), false);
  const setItem = storage.setItem.bind(storage);
  storage.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  manager.saveActiveRun(sampleRun(2, 10));
  assert.equal(manager.hasFailed(), true);
  storage.setItem = setItem;
  manager.saveActiveRun(sampleRun(2, 10));
  assert.equal(manager.hasFailed(), false);
});
