import type { GameState } from './state';
import { phaseAt } from './time';
import { weatherAt } from './weather';

// Six rows of four tiles inside the south doors, one bit per tile.
export const bootprints = (x: number, y: number) => 1 << (4 * (y - 18) + x - 22);

// A daytime pass up the west aisle and down the east, independent of the
// after-hours patrols. Share the mop's position between the sim and renderer.
export function mopAt(s: GameState) {
  const age = s.time - (s.flags.moppingAt ?? NaN);
  if (!(age >= 0 && age < 52)) return;
  if (age < 22) return { x: 23, y: 24 - age / 4, dir: 3 };
  if (age < 30) return { x: 23 + (age - 22) / 4, y: 18.5, dir: 1 };
  return { x: 25, y: 18.5 + (age - 30) / 4, dir: 7 };
}

export function trackSlush(s: GameState) {
  if (phaseAt(s.time) !== 'open') {
    delete s.flags.moppingAt;
    delete s.flags.slush;
    return;
  }
  let mask = s.flags.slush ?? 0;
  if (weatherAt(s.time, s.seed).snow > 0.1) {
    for (const n of s.npcs) {
      if (n.kind !== 'shopper' || n.state !== 'walk' || !n.moving || n.x < 22 || n.x >= 26 || n.y < 18 || n.y >= 24) continue;
      mask |= bootprints(Math.floor(n.x), Math.floor(n.y));
    }
  }
  if (mask && Math.floor(s.time) % 120 === 30) s.flags.moppingAt = s.time;
  const mop = mopAt(s);
  if (mop) {
    const y = Math.floor(mop.y);
    const x = Math.round(mop.x);
    if (y < 24) mask &= ~(bootprints(x - 1, y) | bootprints(x, y));
  } else delete s.flags.moppingAt;
  if (mask) s.flags.slush = mask;
  else delete s.flags.slush;
}
