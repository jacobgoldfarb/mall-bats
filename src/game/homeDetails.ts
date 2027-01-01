import { BUILD } from './defs';
import { idx } from './layout';
import { log } from './ops';
import type { GameState, Placed } from './state';
import { dayOf, startDay } from './time';
import { getDerived } from './world';

const DAY = 1440;
export const CARPET_FADE = 4 * DAY;

// Earlier runs dated the first purchased board, even when the original plywood was still there.
export function dateStarterBoard(s: GameState) {
  const tile = s.flags.starterBoard;
  if (tile === undefined || !s.deck[tile]) return;
  s.flags.firstBoard = tile;
  s.flags.boardDay = startDay(s);
}

// A new surface covers old scuffs, even if the plywood was removed by police.
export function markDeck(s: GameState, tile: number) {
  if (s.carpetMarks) delete s.carpetMarks[tile];
  if (s.flags.stashTile === tile && s.deck[tile] === 1) delete s.flags.stashTile;
  if (s.deck[tile] > 1) {
    const existing = s.objects.find((o) => !BUILD[o.type].floor && idx(o.x, o.y) === tile);
    if (existing) existing.movedAt = s.time;
  } else if (s.flags.firstBoard === undefined) {
    s.flags.firstBoard = tile;
    s.flags.boardDay = dayOf(s.time);
  } else if (s.flags.firstBoard === tile) {
    s.flags.firstBoard = -1;
  }
}

export function exposedStash(s: GameState) {
  const tile = s.flags.stashTile;
  if (tile !== undefined && s.deck[tile] && !getDerived(s).objAt.has(tile)) return tile;
}

function furniture(o: Placed) {
  const def = BUILD[o.type];
  return def.beds || def.seat || def.goodsCap || def.foodCap || ['crt', 'tv', 'pc', 'workbench', 'arcade', 'card_table'].includes(o.type);
}

// Called only on a completed move or removal. Interrupted hauls leave no traces.
export function uncover(s: GameState, o: Placed) {
  if (!furniture(o)) return;
  const tile = idx(o.x, o.y);
  if (s.deck[tile] > 1 && s.time - (o.movedAt ?? o.placedAt ?? s.time) >= 30 * DAY) {
    (s.carpetMarks ??= {})[tile] = s.time + CARPET_FADE;
  }
  o.movedAt = s.time;
  if (s.flags.stashBehind !== o.id) return;
  delete s.flags.stashBehind;
  s.flags.stashTile = tile;
  s.flags.stashFound = 1;
  log(s, 'Found Bandit’s stash. A left sock, two AA batteries and a spork.', 'info', { x: o.x, y: o.y, layer: 1 });
}

export function clockReset(s: GameState, pc: Placed) {
  const restored = s.flags.blackoutUntil;
  return restored !== undefined && s.flags.pcOutageEnd === restored && restored <= s.time && (pc.placedAt ?? 0) < restored
    && pc.usedUntil <= restored;
}

export function homeMinute(s: GameState) {
  const minute = Math.floor(s.time);
  if (s.carpetMarks && minute % 60 === 0) {
    for (const tile in s.carpetMarks) {
      if (s.carpetMarks[tile] <= s.time || s.deck[tile] < 2) delete s.carpetMarks[tile];
    }
    if (!Object.keys(s.carpetMarks).length) delete s.carpetMarks;
  }
  if (s.pet && s.flags.ferret && !s.flags.stashFound && minute % 5 === 0) {
    const pet = s.pet;
    if (!s.objects.some((o) => o.id === s.flags.stashBehind)) {
      const nearby = s.objects.find((o) => furniture(o) && !o.haul && Math.hypot(pet.x - o.x - 0.5, pet.y - o.y - 0.5) <= 2);
      if (nearby) s.flags.stashBehind = nearby.id;
    }
  }
  if ((s.flags.blackoutUntil ?? 0) > s.time) {
    getDerived(s);
    if (s.objects.some((o) => o.type === 'pc' && !o.powered)) s.flags.pcOutageEnd = s.flags.blackoutUntil;
    if (s.flags.outageEnd !== s.flags.blackoutUntil) {
      s.flags.outageEnd = s.flags.blackoutUntil;
      s.flags.outageStart = s.time;
    }
  }
}
