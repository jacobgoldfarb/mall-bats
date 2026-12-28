import { visitDrag } from '../game/rules/drag';
export { visitDrag };
import { BUILD, mirroredRotation, type BuildId, type Rotation } from '../game/defs';
import { canAfford } from '../game/ops';
import { FIRST_DECK_TILES } from '../game/objectives';
import { idx, LAYOUT } from '../game/layout';
import { hash2 } from '../game/rng';
import { buildCost, moveBlocked, moveCost } from '../game/sim';
import type { GameState } from '../game/state';
import { canPlace } from '../game/world';

export const furnitureSeed = (x: number, y: number) => Math.floor(hash2(x, y) * 4);

export function furnitureView(type: BuildId, rotation: Rotation) {
  return { mirror: rotation % 2 === 1, rear: rotation !== 0 && rotation !== mirroredRotation(type) };
}

export function previewPlacement(s: GameState, type: BuildId, x: number, y: number, movingId: number | null) {
  const moving = movingId === null ? undefined : s.objects.find((o) => o.id === movingId);
  const error = moving ? moveBlocked(s, moving, x, y) : canPlace(s, type, x, y);
  const cost = moving ? moveCost(s, moving, x, y) : buildCost(s, type, x, y);
  const parts = moving ? 0 : BUILD[type].parts ?? 0;
  return { error, cost, parts, short: !moving && !canAfford(s, cost, parts) };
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

// A two-row drag starting alongside the hatch. Leave the layout to the player once they start elsewhere.
export const openingDeck: [number, number][] = Array.from({ length: FIRST_DECK_TILES }, (_, i) => [
  LAYOUT.hatch.x + 1 + i % 3,
  LAYOUT.hatch.y + Math.floor(i / 3),
]);

export function suggestDeck(s: GameState) {
  if (s.flags.auctionKnown || s.objective || s.flags.firstBoard !== undefined) return false;
  const prices = previewDrag(s, 'deck', openingDeck);
  return prices.size === FIRST_DECK_TILES && Math.max(...prices.values()) <= s.cash;
}
