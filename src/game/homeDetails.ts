import { BUILD } from './defs';
import { idx } from './layout';
import { log } from './ops';
import type { GameState, Placed } from './state';
import { dayOf } from './time';
import { getDerived } from './world';

const DAY = 1440;
export const CARPET_FADE = 4 * DAY;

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

function furniture(o: Placed) {
  const def = BUILD[o.type];
  return def.beds || def.seat || def.goodsCap || def.foodCap || ['tv', 'pc', 'workbench', 'arcade', 'card_table'].includes(o.type);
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

// Each axis takes a different number of game minutes to cross the screen.
// The renderer and the audience see the same corner, even after reloading.
const X = 23;
const Y = 31;
export function screenSaver(s: GameState, pc: Placed) {
  const time = s.time - Math.floor(pc.placedAt ?? 0) + 97;
  const bounce = (period: number) => 1 - Math.abs((time / period) % 2 - 1);
  return {
    x: bounce(X),
    y: bounce(Y),
    color: (Math.floor(time / X) + Math.floor(time / Y)) % 4,
    corner: Math.floor(time) % (X * Y) === 0,
  };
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
    return;
  }
  const pc = getDerived(s).pc;
  if (!pc || pc.haul || pc.usedUntil > s.time || clockReset(s, pc) || !screenSaver(s, pc).corner) return;
  let count = 0;
  for (const c of s.crew) {
    if (c.layer !== 1 || c.hiding || (c.bubble?.until ?? 0) > s.time || !['idle', 'leisure', 'eating'].includes(c.state)) continue;
    if (Math.hypot(c.x - pc.x - 0.5, c.y - pc.y - 0.5) > 3) continue;
    c.bubble = { text: ['YES!', 'Right in the corner!', 'It did it!'][count++ % 3], until: s.time + 9, tone: 'happy' };
  }
}
