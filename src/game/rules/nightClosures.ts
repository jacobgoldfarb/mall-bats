import type { GameState } from '../state';
import { LAYOUT } from '../layout';
import { weekdayName, dayOf } from '../time';

export const inventoryStores = [
  { room: LAYOUT.roomIndex.funzone, job: 'arcade' },
  { room: LAYOUT.roomIndex.radiohut, job: 'radiohut' },
] as const;

export const countingStock = (s: GameState, room: number) => s.flags.inventoryRoom === room && s.time < (s.flags.inventoryUntil ?? 0);

export const fountainDrained = (s: GameState) => s.time < (s.flags.fountainUntil ?? 0);

export function fountainReopening(s: GameState) {
  return weekdayName(dayOf(s.flags.fountainUntil!)) + ' morning';
}
