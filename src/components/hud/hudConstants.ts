import type { SquadOrder } from '../../game/types';

export const SQUAD_ORDER_OPTIONS: Array<{
  id: SquadOrder;
  keyHint: string;
  label: string;
  activeClass: string;
}> = [
  { id: 'follow', keyHint: 'E', label: 'Seguir', activeClass: 'bg-[#1d4ed8] text-white border-[#60a5fa]' },
  { id: 'charge', keyHint: 'X', label: 'Cargar', activeClass: 'bg-[#b91c1c] text-white border-[#f87171]' },
  { id: 'hold', keyHint: 'H', label: 'Mantener', activeClass: 'bg-[#047857] text-white border-[#34d399]' },
  { id: 'retreat', keyHint: 'J', label: 'Retirada', activeClass: 'bg-[#a16207] text-white border-[#facc15]' },
  { id: 'wall', keyHint: 'U', label: 'Muralla', activeClass: 'bg-[#57534e] text-white border-[#d6d3d1]' },
];
