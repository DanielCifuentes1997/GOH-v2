import type { CaveChamber, CaveSystemLayout, CaveTunnel, Vec2 } from '../types';

// Radio del borde de una sala en un ángulo local: elipse deformada con varios armónicos.
export function chamberRadiusAt(ch: CaveChamber, localAngle: number): number {
  const c = Math.cos(localAngle);
  const s = Math.sin(localAngle);
  const ellipse = 1 / Math.sqrt((c * c) / (ch.rx * ch.rx) + (s * s) / (ch.rz * ch.rz));
  const k =
    1 +
    0.15 * Math.sin(2 * localAngle + ch.seed * 3.1) +
    0.1 * Math.sin(3 * localAngle + ch.seed * 1.7) +
    0.06 * Math.sin(5 * localAngle + ch.seed * 4.3) +
    0.035 * Math.sin(7 * localAngle + ch.seed * 2.2);
  return ellipse * k;
}

function toLocal(ch: CaveChamber, x: number, z: number): { lx: number; lz: number } {
  const dx = x - ch.x;
  const dz = z - ch.z;
  const c = Math.cos(-ch.rot);
  const s = Math.sin(-ch.rot);
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}

function toWorld(ch: CaveChamber, lx: number, lz: number): Vec2 {
  const c = Math.cos(ch.rot);
  const s = Math.sin(ch.rot);
  return { x: ch.x + lx * c - lz * s, z: ch.z + lx * s + lz * c };
}

// Punto dentro de una sala dado en fracciones de sus semiejes (u a lo ancho, v a lo largo).
export function chamberPoint(ch: CaveChamber, u: number, v: number): Vec2 {
  return toWorld(ch, u * ch.rx, v * ch.rz);
}

// Distancia hacia adentro desde el borde (negativa si está afuera), medida en dirección radial.
function chamberDepth(ch: CaveChamber, x: number, z: number): number {
  const { lx, lz } = toLocal(ch, x, z);
  return chamberRadiusAt(ch, Math.atan2(lz, lx)) - Math.hypot(lx, lz);
}

function clampToChamber(ch: CaveChamber, x: number, z: number, pad: number): Vec2 {
  const { lx, lz } = toLocal(ch, x, z);
  const d = Math.hypot(lx, lz);
  const limit = Math.max(0.5, chamberRadiusAt(ch, Math.atan2(lz, lx)) - pad);
  if (d <= limit) return { x, z };
  return toWorld(ch, (lx / d) * limit, (lz / d) * limit);
}

function nearestOnTunnel(t: CaveTunnel, x: number, z: number): { x: number; z: number; d: number } {
  let best = { x: t.pts[0].x, z: t.pts[0].z, d: Infinity };
  for (let i = 0; i < t.pts.length - 1; i++) {
    const a = t.pts[i];
    const b = t.pts[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const lenSq = abx * abx + abz * abz || 1;
    const k = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / lenSq));
    const px = a.x + abx * k;
    const pz = a.z + abz * k;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { x: px, z: pz, d };
  }
  return best;
}

function tunnelDepth(t: CaveTunnel, x: number, z: number): number {
  return t.width / 2 - nearestOnTunnel(t, x, z).d;
}

function clampToTunnel(t: CaveTunnel, x: number, z: number, pad: number): Vec2 {
  const n = nearestOnTunnel(t, x, z);
  const limit = Math.max(0.3, t.width / 2 - pad);
  if (n.d <= limit) return { x, z };
  return { x: n.x + ((x - n.x) / n.d) * limit, z: n.z + ((z - n.z) / n.d) * limit };
}

// Cuánto se puede entrar desde el borde más cercano; positivo = caminable.
export function caveDepth(sys: CaveSystemLayout, x: number, z: number): number {
  let best = -Infinity;
  for (const ch of sys.chambers) best = Math.max(best, chamberDepth(ch, x, z));
  for (const t of sys.tunnels) best = Math.max(best, tunnelDepth(t, x, z));
  return best;
}

export function isInsideCave(sys: CaveSystemLayout, x: number, z: number, pad = 0): boolean {
  return caveDepth(sys, x, z) >= pad;
}

// Deja el punto dentro de la cueva: si se salió, lo lleva al borde caminable más cercano.
export function clampToCaveSystem(sys: CaveSystemLayout, x: number, z: number, pad: number): Vec2 {
  if (isInsideCave(sys, x, z, pad)) return { x, z };
  let best: Vec2 = { x, z };
  let bestD = Infinity;
  const consider = (p: Vec2) => {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  };
  for (const ch of sys.chambers) consider(clampToChamber(ch, x, z, pad));
  for (const t of sys.tunnels) consider(clampToTunnel(t, x, z, pad));
  return best;
}

// Contorno de una sala para dibujarla (minimapa, piso).
export function chamberOutline(ch: CaveChamber, steps = 48): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = chamberRadiusAt(ch, a);
    pts.push(toWorld(ch, Math.cos(a) * r, Math.sin(a) * r));
  }
  return pts;
}

export function caveBounds(sys: CaveSystemLayout, margin: number): { minX: number; maxX: number; minZ: number; maxZ: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const add = (x: number, z: number, r: number) => {
    minX = Math.min(minX, x - r);
    maxX = Math.max(maxX, x + r);
    minZ = Math.min(minZ, z - r);
    maxZ = Math.max(maxZ, z + r);
  };
  for (const ch of sys.chambers) add(ch.x, ch.z, Math.max(ch.rx, ch.rz) * 1.4);
  for (const t of sys.tunnels) for (const p of t.pts) add(p.x, p.z, t.width);
  return { minX: minX - margin, maxX: maxX + margin, minZ: minZ - margin, maxZ: maxZ + margin };
}

// Puntos del borde de cada sala y de cada pasillo donde va una roca de pared,
// salvo donde el borde se abre hacia otra sala o pasillo.
export function caveWallSpots(sys: CaveSystemLayout, spacing: number, outward: number, openingClearance: number): Vec2[] {
  const spots: Vec2[] = [];
  const blocked = (x: number, z: number) => caveDepth(sys, x, z) > -openingClearance;
  for (const ch of sys.chambers) {
    const perimeter = Math.PI * (ch.rx + ch.rz) * 1.15;
    const steps = Math.max(12, Math.round(perimeter / spacing));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const r = chamberRadiusAt(ch, a) + outward;
      const p = toWorld(ch, Math.cos(a) * r, Math.sin(a) * r);
      if (!blocked(p.x, p.z)) spots.push(p);
    }
  }
  for (const t of sys.tunnels) {
    for (let i = 0; i < t.pts.length - 1; i++) {
      const a = t.pts[i];
      const b = t.pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const nx = -(b.z - a.z) / len;
      const nz = (b.x - a.x) / len;
      const steps = Math.max(1, Math.round(len / spacing));
      for (let k = 0; k <= steps; k++) {
        const f = k / steps;
        const cx = a.x + (b.x - a.x) * f;
        const cz = a.z + (b.z - a.z) * f;
        for (const side of [-1, 1]) {
          const off = t.width / 2 + outward;
          const p = { x: cx + nx * off * side, z: cz + nz * off * side };
          if (!blocked(p.x, p.z) && !spots.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < spacing * 0.6)) {
            spots.push(p);
          }
        }
      }
    }
  }
  return spots;
}
