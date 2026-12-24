import { LAYOUT } from './layout';
import type { GameState } from './state';
import { dayOf, mallHours } from './time';

// The PA runs the morning after the staff close up for the last time.
export const closeDays: Record<string, number> = {
  samgroovy: 12,
  blockbusted: 38,
  claire: 60,
  kbtoyz: 70,
  radiohut: 80,
};

export const cleanupMinutes = (room: number) => (LAYOUT.rooms[room].kind === 'food' ? 42 : 24) + room % 17;

export function lightsOutForGood(s: GameState, room: number) {
  const closeDay = closeDays[LAYOUT.rooms[room].id];
  if (!closeDay || s.rooms[room].popup || s.rooms[room].tenant) return false;
  const last = closeDay - 1;
  if (dayOf(s.time) === closeDay) return true;
  if (dayOf(s.time) !== last) return false;
  const close = mallHours(last)?.close ?? 0;
  return s.time >= last * 1440 + close + cleanupMinutes(room) - 2;
}

export function lastLook(s: GameState, room: number, elapsed: number) {
  const closeDay = closeDays[LAYOUT.rooms[room].id];
  if (s.rooms[room].vacant) {
    // A broken lease can cut a shift short without notice.
    if (dayOf(s.time) === closeDay) return -1;
    const since = s.time - (s.flags[`closedAt_${room}`] ?? NaN);
    return since >= 0 && since < 8 ? since : -1;
  }
  if (dayOf(s.time) + 1 !== closeDay) return -1;
  return elapsed - cleanupMinutes(room) + 10;
}
