import { BUILD, type BuildId } from '../game/defs';
import { idx } from '../game/layout';
import { buildCost, moveBlocked } from '../game/sim';
import type { GameState } from '../game/state';
import { canPlace } from '../game/world';

export function previewPlacement(s: GameState, type: BuildId, x: number, y: number, movingId: number | null) {
  const moving = movingId === null ? undefined : s.objects.find(o => o.id === movingId);
  const error = moving ? moveBlocked(s, moving, x, y) : canPlace(s, type, x, y);
  const cost = moving ? 0 : buildCost(s, type, x, y);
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

export function previewDrag(s: GameState, type: 'deck' | 'foam', tiles: [number, number][]) {
  const plan = type === 'deck' ? { ...s, deck: s.deck.slice() } : s;
  const prices = new Map<number, number>();
  visitDrag(tiles, (x, y) => {
    if (canPlace(plan, type, x, y)) return false;
    prices.set(idx(x, y), (prices.size + 1) * BUILD[type].cost);
    if (type === 'deck') plan.deck[idx(x, y)] = 1;
    return true;
  });
  return prices;
}
