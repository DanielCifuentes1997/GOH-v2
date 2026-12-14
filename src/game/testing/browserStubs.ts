import type { AudioManager } from '../AudioManager';
import type { CombatAndFX } from '../CombatAndFX';

// Objeto que acepta cualquier llamada o propiedad; reemplaza el canvas 2D, los efectos y el audio en las pruebas.
export const noop: any = new Proxy(function () {}, {
  get: (_target, prop) => (prop === Symbol.toPrimitive ? () => 0 : noop),
  apply: () => noop,
  set: () => true,
});

export const fakeCombat = noop as CombatAndFX;
export const fakeAudio = noop as AudioManager;

// Permite crear modelos 3D con texturas de canvas fuera del navegador.
export function installCanvasStub(): void {
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => noop }),
  };
}
