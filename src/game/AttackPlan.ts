import type { WaveGroup } from './types';

// Parte del ejército que baja por cada ruta. La suma siempre es 1.
export type AttackPlan = Array<{ route: number; share: number }>;

// Reparto según cuántas rutas usa el ataque: la primera siempre lleva el grueso.
const SHARES: Record<number, number[]> = { 1: [1], 2: [0.6, 0.4], 3: [0.44, 0.3, 0.26] };
// Qué tan seguido ataca por una, dos o tres rutas a la vez.
const ROUTE_ODDS = [0.34, 0.38, 0.28];

export function samePlan(a: AttackPlan, b: AttackPlan): boolean {
  return a.length === b.length && a.every((p, i) => p.route === b[i].route);
}

// Sortea por dónde ataca hoy. Los dos primeros días no se divide en más frentes que días lleva la campaña,
// y no repite el plan del día anterior.
export function rollAttackPlan(routes: number, night: number, previous: AttackPlan | null, rng: () => number = Math.random): AttackPlan {
  const most = Math.max(1, Math.min(routes, night, ROUTE_ODDS.length));
  const odds = ROUTE_ODDS.slice(0, most);
  const roll = () => {
    let at = rng() * odds.reduce((sum, o) => sum + o, 0);
    let count = 1;
    while (count < most && (at -= odds[count - 1]) > 0) count++;
    const order = Array.from({ length: routes }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(rng() * (i + 1)));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return SHARES[count].map((share, i) => ({ route: order[i], share }));
  };
  let plan = roll();
  if (previous && samePlan(plan, previous) && routes > 1) {
    // La misma cantidad de frentes, corridos una ruta: así nunca sale igual.
    plan = plan.map((p) => ({ ...p, route: (p.route + 1) % routes }));
  }
  return plan;
}

// Reparte cada tipo de tropa entre las rutas del plan sin perder a nadie. Los jefes van con el grueso.
export function spreadWave(groups: WaveGroup[], plan: AttackPlan): WaveGroup[] {
  const out: WaveGroup[] = [];
  // Lo que cada ruta lleva de más o de menos se arrastra, para que los grupos pequeños también queden repartidos.
  const debt = plan.map(() => 0);
  for (const g of groups) {
    const counts = plan.map(() => 0);
    plan.forEach((p, i) => (debt[i] += g.count * p.share));
    for (let n = 0; n < g.count; n++) {
      const i = debt.indexOf(Math.max(...debt));
      counts[i] += 1;
      debt[i] -= 1;
    }
    counts.forEach((count, i) => {
      if (count > 0) out.push({ ...g, count, portalIndex: plan[i].route });
    });
  }
  return out;
}
