import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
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
