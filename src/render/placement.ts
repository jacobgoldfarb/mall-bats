import { BUILD, type BuildId } from '../game/defs';
import { idx } from '../game/layout';
import { buildCost, moveBlocked, moveCost } from '../game/sim';
import type { GameState } from '../game/state';
import { canPlace } from '../game/world';

export function previewPlacement(s: GameState, type: BuildId, x: number, y: number, movingId: number | null) {
  const moving = movingId === null ? undefined : s.objects.find((o) => o.id === movingId);
  const error = moving ? moveBlocked(s, moving, x, y) : canPlace(s, type, x, y);
  const cost = moving ? moveCost(s, moving, x, y) : buildCost(s, type, x, y);
  const parts = moving ? 0 : BUILD[type].parts ?? 0;
  return { error, cost, parts, short: !moving && (s.cash < cost || s.parts < parts) };
}

// A later tile can connect an earlier tile to home. Use the same order for
// preview and release so a limited budget buys the highlighted tiles first.
export function visitDrag(tiles: [number, number][], place: (x: number, y: number) => boolean) {
  const pending = tiles.slice();
  let progress = true;
  while (progress && pending.length) {
    progress = false;
    for (let i = pending.length - 1; i >= 0; i--) {
      if (!place(...pending[i])) continue;
      pending.splice(i, 1);
      progress = true;
    }
  }
  return tiles.length - pending.length;
}

export function previewDrag(s: GameState, type: 'deck' | 'carpet' | 'foam', tiles: [number, number][]) {
  const plan = type !== 'foam' ? { ...s, deck: s.deck.slice() } : s;
  const prices = new Map<number, number>();
  const skipped: [number, number][] = [];
  let total = 0;
  visitDrag(tiles, (x, y) => {
    if (canPlace(plan, type, x, y)) return false;
    const cost = buildCost(plan, type, x, y);
    // Release skips unaffordable tiles. A later carpet upgrade may still fit.
    if (total + cost <= s.cash) {
      total += cost;
      prices.set(idx(x, y), total);
    } else skipped.push([idx(x, y), cost]);
    if (type !== 'foam') plan.deck[idx(x, y)] = type === 'deck' ? 1 : 2;
    return true;
  });
  // Keep the full quote, with every skipped tile priced above the budget.
  for (const [i, cost] of skipped) {
    total += cost;
    prices.set(i, total);
  }
  return prices;
}
