import { LAYOUT } from './layout';
import type { GameState } from './state';
import { dayOf, mallHours, startDay } from './time';

// The PA runs the morning after the staff close up for the last time.
export const samClosureDay = (s: GameState) => startDay(s) + 12;
export const closeDays: Record<string, number> = {
  blockbusted: 38,
  claire: 60,
  kbtoyz: 70,
  radiohut: 80,
};

function closureDay(s: GameState, room: number) {
  const id = LAYOUT.rooms[room].id;
  return id === 'samgroovy' ? samClosureDay(s) : closeDays[id];
}

export function clearanceSign(s: GameState, room: number) {
  const day = closureDay(s, room);
  const r = s.rooms[room];
  if (!day || r.popup || r.vacant || r.tenant) return null;
  const days = day - dayOf(s.time);
  if (days === 1) return 'LAST DAY';
  return days === 2 || days === 3 ? 'CLOSING SALE' : null;
}

export const cleanupMinutes = (room: number) => (LAYOUT.rooms[room].kind === 'food' ? 42 : 24) + room % 17;

export function lightsOutForGood(s: GameState, room: number) {
  const closeDay = closureDay(s, room);
  if (!closeDay || s.rooms[room].popup || s.rooms[room].tenant) return false;
  const last = closeDay - 1;
  if (dayOf(s.time) === closeDay) return true;
  if (dayOf(s.time) !== last) return false;
  const close = mallHours(last)?.close ?? 0;
  return s.time >= last * 1440 + close + cleanupMinutes(room) - 2;
}

export function lastLook(s: GameState, room: number, elapsed: number) {
  const closeDay = closureDay(s, room);
  if (s.rooms[room].vacant) {
    // A broken lease can cut a shift short without notice.
    if (dayOf(s.time) === closeDay) return -1;
    const since = s.time - (s.flags[`closedAt_${room}`] ?? NaN);
    return since >= 0 && since < 8 ? since : -1;
  }
  if (dayOf(s.time) + 1 !== closeDay) return -1;
  return elapsed - cleanupMinutes(room) + 10;
}
