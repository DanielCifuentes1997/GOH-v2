// El juego puede vivir en la raíz de un sitio o en una subcarpeta (GitHub Pages): los archivos se piden desde su base.
const BASE = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

export function assetUrl(path: string): string {
  return BASE + path;
}
