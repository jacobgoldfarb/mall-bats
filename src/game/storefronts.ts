import { E_GATE, E_OPEN, E_PUBLIC, LAYOUT, N, W, edgeBetween, idx } from './layout';
import { mallWalkable } from './world';
import { TENANT_BY_ID, type TenantDef } from './defs';
import type { GameState } from './state';
import { dayOf, md } from './time';

export function popupName(s: GameState): string {
  const [m] = md(dayOf(s.time));
  return m === 10 ? 'Haunt Hut' : "Santa's Surplus";
}

export function roomLabel(s: GameState, ri: number) {
  const { popup, tenant } = s.rooms[ri];
  if (popup) return popupName(s);
  return (tenant && TENANT_BY_ID[tenant]?.name) || LAYOUT.rooms[ri].name;
}

// Measure once with all public entrances open. Stop at the first shop tile
// so neither a vacancy nor a shortcut through another tenant changes a lease.
function storefrontDistances() {
  const distance = LAYOUT.rooms.map(() => Infinity);
  const steps = new Int16Array(N).fill(-1);
  const queue = LAYOUT.shopperEntrances.map((p) => idx(p.x, p.y));
  for (const i of queue) steps[i] = 0;
  for (const i of queue) {
    const x = i % W, y = Math.floor(i / W);
    for (const j of [i - W, i + W, i - 1, i + 1]) {
      if (steps[j] !== -1 || !mallWalkable(j)) continue;
      const edge = edgeBetween(LAYOUT, x, y, j % W, Math.floor(j / W));
      if (edge !== E_OPEN && edge !== E_PUBLIC && edge !== E_GATE) continue;
      steps[j] = steps[i] + 1;
      const ri = LAYOUT.roomAt[j];
      if (LAYOUT.rooms[ri].kind === 'store') distance[ri] = Math.min(distance[ri], steps[j]);
      else queue.push(j);
    }
  }
  return distance;
}

const locations = storefrontDistances().map((steps) => {
  const tier = steps < 14 ? 3 : steps < 20 ? 2 : steps < 26 ? 1 : 0;
  return {
    steps,
    cost: 1500 + 75 * tier,
    rent: 90 + 5 * tier,
    traffic: 1 + 0.08 * tier,
    salesBonus: 3 * tier,
    leaseRate: 1 + 0.05 * tier,
    tenantRate: 1 + 0.06 * tier,
  };
});

export const storefront = (ri: number) => locations[ri];

export function tenantTerms(ri: number, tenant: TenantDef) {
  const { leaseRate, tenantRate } = storefront(ri);
  return {
    cost: Math.round(tenant.cost * leaseRate),
    rent: Math.round(tenant.rent * tenantRate),
  };
}
