import { visitDrag } from '../game/rules/drag';
export { visitDrag };
import { BUILD, mirroredRotation, type BuildId, type Rotation } from '../game/defs';
import { canAfford } from '../game/ops';
import { FIRST_DECK_TILES } from '../game/objectives';
import { idx, LAYOUT, W, inBounds } from '../game/layout';
import { hash2 } from '../game/rng';
import { buildCost, moveBlocked, moveCost } from '../game/rules/construction';
import type { GameState } from '../game/state';
import { canPlace, previewPower } from '../game/world';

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

export function dragTiles(x0: number, y0: number, x1: number, y1: number) {
  const pending: [number, number][] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
      if (inBounds(x, y)) pending.push([x, y]);
  return pending;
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
const openingWidth = 3;
export const openingDeck: [number, number][] = Array.from({ length: FIRST_DECK_TILES }, (_, i) => [
  LAYOUT.hatch.x + 1 + i % openingWidth,
  LAYOUT.hatch.y - Math.floor(i / openingWidth),
]);

export function suggestDeck(s: GameState) {
  if (s.flags.auctionKnown || s.objective || s.flags.firstBoard !== undefined) return false;
  const prices = previewDrag(s, 'deck', openingDeck);
  return prices.size === FIRST_DECK_TILES && Math.max(...prices.values()) <= s.cash;
}

type Tile = { x: number; y: number };
// On a phone each corner is a separate tap. Stop suggesting as soon as the player chooses a different area.
export function deckTap(s: GameState, start: Tile | null, end: Tile | null) {
  const [x, y] = openingDeck[0];
  if (start && (start.x !== x || start.y !== y || end?.x !== x || end.y !== y)) return null;
  if (!suggestDeck(s)) return null;
  return start ? openingDeck[openingDeck.length - 1] : openingDeck[0];
}

const distance = (a: Tile, b: Tile) => Math.hypot(a.x - b.x, a.y - b.y);

export function suggestFurnishing(s: GameState, item: 'sleeping_bag' | 'splice' | 'lamp') {
  const free: Tile[] = [];
  s.deck.forEach((deck, i) => {
    if (!deck) return;
    const x = i % W, y = Math.floor(i / W);
    const plan = previewPlacement(s, item, x, y, null);
    if (!plan.error && !plan.short) free.push({ x, y });
  });
  if (!free.length) return null;
  const hatch = LAYOUT.hatch;
  if (item === 'sleeping_bag') {
    // Keep the landing and the dated first board clear. The back corner is for the lamp.
    const end = free.find((t) => t.x === hatch.x + openingWidth && t.y === hatch.y);
    return end ?? free.sort((a, b) => distance(b, hatch) - distance(a, hatch))[0];
  }

  const bed = s.objects.find((o) => BUILD[o.type].beds);
  if (bed) {
    free.sort((a, b) => distance(a, bed) - distance(b, bed) || distance(b, hatch) - distance(a, hatch));
    if (item === 'splice') {
      // Save the nearest spot for the lamp, even if the player chose a different bed site.
      const bedside = free[0];
      const rank = (t: Tile) => {
        if (t === bedside) return 3;
        if (distance(t, bedside) > BUILD.splice.radius!) return 2;
        if (distance(t, hatch) === 1 || distance(t, bed) === 1) return 1;
        return 0;
      };
      free.sort((a, b) => rank(a) - rank(b) || distance(a, hatch) - distance(b, hatch));
    }
  }
  return free.find(({ x, y }) => {
    const power = previewPower(s, item, x, y, null);
    return power?.candidate.powered && !power.disconnected.length;
  }) ?? null;
}
