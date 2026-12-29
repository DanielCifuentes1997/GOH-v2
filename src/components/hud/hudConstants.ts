import type { SquadOrder } from '../../game/types';

export const SQUAD_ORDER_OPTIONS: Array<{
  id: SquadOrder;
  label: string;
  activeClass: string;
}> = [
  { id: 'follow', label: 'Seguir', activeClass: 'bg-[#1d4ed8] text-white border-[#60a5fa]' },
  { id: 'charge', label: 'Cargar', activeClass: 'bg-[#b91c1c] text-white border-[#f87171]' },
  { id: 'hold', label: 'Mantener', activeClass: 'bg-[#047857] text-white border-[#34d399]' },
  { id: 'retreat', label: 'Retirada', activeClass: 'bg-[#a16207] text-white border-[#facc15]' },
  { id: 'wall', label: 'Muralla', activeClass: 'bg-[#57534e] text-white border-[#d6d3d1]' },
];
