import type { FormationSlot, PathPoint } from './ArmyFormation';
import type { AllyUnitType, SquadFormation, Vec2 } from './types';

// Formación de las tropas que acompañan al héroe: marchan por filas detrás de él, o firmes en el estandarte.

export const SQUAD_FORMATIONS: Array<{ id: SquadFormation; label: string; hint: string }> = [
  { id: 'block', label: 'Bloque', hint: 'Escudos adelante, tiradores atrás' },
  { id: 'line', label: 'Línea', hint: 'Frente ancho para que todos peleen a la vez' },
  { id: 'wedge', label: 'Cuña', hint: 'Caballería y osos en la punta para romper filas' },
];

const SPACING = 2.2;
// Primera fila a esta distancia del héroe.
const FRONT_GAP = 3.2;

const DEFENSIVE_ORDER: AllyUnitType[] = [
  'shield_infantry',
  'pikeman',
  'war_bear',
  'shock_swordsman',
  'heavy_knight',
  'war_dog',
  'scout_rider',
  'battle_mage',
  'archer',
  'crossbowman',
  'cleric',
  'mobile_ballista',
];

const WEDGE_ORDER: AllyUnitType[] = [
  'heavy_knight',
  'war_bear',
  'shock_swordsman',
  'scout_rider',
  'war_dog',
  'shield_infantry',
  'pikeman',
  'battle_mage',
  'archer',
  'crossbowman',
  'cleric',
  'mobile_ballista',
];

function rowSizes(count: number, formation: SquadFormation, narrow: boolean): number[] {
  const rows: number[] = [];
  let left = count;
  const cols = narrow ? 3 : formation === 'line' ? Math.min(12, Math.max(4, Math.ceil(count / 2))) : Math.min(6, Math.max(3, Math.ceil(Math.sqrt(count * 1.5))));
  for (let i = 0; left > 0; i++) {
    const size = !narrow && formation === 'wedge' ? Math.min(7, 1 + i * 2) : cols;
    rows.push(Math.min(size, left));
    left -= size;
  }
  return rows;
}

export function squadSlots(
  units: Array<{ id: string; unitType: AllyUnitType }>,
  formation: SquadFormation,
  narrow = false,
  frontGap = FRONT_GAP,
): Map<string, FormationSlot> {
  const order = formation === 'wedge' ? WEDGE_ORDER : DEFENSIVE_ORDER;
  const sorted = units
    .map((u, i) => ({ ...u, i }))
    .sort((a, b) => order.indexOf(a.unitType) - order.indexOf(b.unitType) || a.i - b.i);
  const slots = new Map<string, FormationSlot>();
  let k = 0;
  rowSizes(units.length, formation, narrow).forEach((size, row) => {
    for (let c = 0; c < size; c++) {
      slots.set(sorted[k++].id, { side: (c - (size - 1) / 2) * SPACING, back: frontGap + row * SPACING });
    }
  });
  return slots;
}

// Un guía invisible va detrás del héroe como un remolque: así las filas giran de a poco y no con cada paso.
export class SquadGuide {
  private tail: Vec2 | null = null;
  private dir: Vec2 = { x: 0, z: -1 };

  public reset(): void {
    this.tail = null;
  }

  public face(yaw: number): void {
    this.dir = { x: Math.sin(yaw), z: Math.cos(yaw) };
    this.tail = null;
  }

  public follow(leader: Vec2, rope = 6): PathPoint {
    if (!this.tail || Math.hypot(leader.x - this.tail.x, leader.z - this.tail.z) > 40) {
      this.tail = { x: leader.x - this.dir.x * rope, z: leader.z - this.dir.z * rope };
    }
    const dx = leader.x - this.tail.x;
    const dz = leader.z - this.tail.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.5) this.dir = { x: dx / d, z: dz / d };
    if (d > rope) this.tail = { x: leader.x - this.dir.x * rope, z: leader.z - this.dir.z * rope };
    return this.at(leader);
  }

  public at(p: Vec2): PathPoint {
    return { x: p.x, z: p.z, dx: this.dir.x, dz: this.dir.z, next: 0 };
  }
}
