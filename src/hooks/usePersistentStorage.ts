import { useCallback, useEffect, useState } from 'react';

const ASKED_KEY = 'goh_persist_asked';

export type StorageProtection = 'protected' | 'unprotected' | 'unsupported';

// Pide al navegador que no borre la partida cuando le falte espacio. Puede negarse.
export async function requestPersistentStorage(): Promise<StorageProtection> {
  if (!navigator.storage?.persist) return 'unsupported';
  try {
    if (await navigator.storage.persisted()) return 'protected';
    return (await navigator.storage.persist()) ? 'protected' : 'unprotected';
  } catch {
    return 'unsupported';
  }
}

// Al empezar a jugar se pide una sola vez: algunos navegadores muestran una pregunta.
export function requestPersistentStorageOnce(): void {
  try {
    if (window.localStorage.getItem(ASKED_KEY)) return;
    window.localStorage.setItem(ASKED_KEY, '1');
  } catch {
    return;
  }
  void requestPersistentStorage();
}

export function usePersistentStorage() {
  const [state, setState] = useState<StorageProtection | null>(null);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      if (!navigator.storage?.persisted) return 'unsupported' as const;
      return (await navigator.storage.persisted()) ? ('protected' as const) : ('unprotected' as const);
    };
    check()
      .catch(() => 'unsupported' as const)
      .then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, []);

  const request = useCallback(async () => setState(await requestPersistentStorage()), []);
  return { state, request };
}
