import { JOB, type JobId } from './defs';
import { LAYOUT, idx } from './layout';
import { nightOrderDay } from './orders';
import type { Crew, GameState } from './state';
import { phaseAt } from './time';

export const SPOTTED_HEAT = 15;
export const PROBATION_HEAT = 25;
const WEEK_MINUTES = 7 * 1440;

// This record belongs to the whole night shift. Heat alone never creates a prior offence.
export function guardRecord(s: GameState, c: Crew) {
  const record = c.guardRecord;
  if (!record) return 0;
  return Math.max(0, record.offences - Math.floor((s.time - record.at) / WEEK_MINUTES));
}

export function probationUntil(s: GameState, c: Crew) {
  return c.guardRecord && guardRecord(s, c) >= 2 ? c.guardRecord.at + WEEK_MINUTES : undefined;
}

export function nextCatch(s: GameState, c: Crew, heat = c.heat) {
  const offences = guardRecord(s, c);
  if (offences >= 2 || heat + (offences === 1 ? PROBATION_HEAT : 0) >= 100) return 'arrest';
  return offences === 1 ? 'probation' : 'escort';
}

export function closeCall(s: GameState) {
  const phase = phaseAt(s.time);
  if (phase !== 'night' && phase !== 'closing') return;
  const chased = s.crew.find((c) =>
    c.layer === 0 && c.state === 'fleeing'
    && s.npcs.some((n) => n.kind === 'guard' && n.state === 'chase' && n.chaseId === c.id)
  );
  if (chased) return chased;
  // A Bat timing a camera or already heading home needs no recall.
  return s.crew.find((c) =>
    c.layer === 0 && !c.climb && c.detect >= 0.5
    && c.state !== 'away' && c.state !== 'toHome' && c.state !== 'fleeing'
    && s.npcs.some((n) => n.kind === 'guard' && n.id === c.spottedBy)
  );
}

const RAID_SPOTS = ['arcade', 'radiohut', 'stockroom', 'pallets', 'lostfound', 'vending', 'fountain'] as const;

// Count distinct nights, even if two Bats empty the same machine together.
export function recordRaid(s: GameState, job: JobId) {
  const spot = RAID_SPOTS.find((id) => id === job);
  if (!spot) return;
  const night = nightOrderDay(s);
  const raids = s.raids ??= {};
  const prior = raids[spot];
  if (prior?.last === night) return;
  raids[spot] = { last: night, previous: prior?.last };
}

export function watchedSpot(s: GameState, job: JobId) {
  const previous = s.raids?.[job]?.previous;
  return previous !== undefined && nightOrderDay(s) - previous <= 3;
}

export function patrolStops(s: GameState) {
  const stops: number[] = [];
  for (const id of RAID_SPOTS) {
    if (!watchedSpot(s, id)) continue;
    const { x, y } = LAYOUT.spots[id];
    const tile = idx(x, y);
    if (!s.rooms[LAYOUT.roomAt[tile]]?.vacant) stops.push(tile);
  }
  return stops;
}

export function nightRisk(s: GameState, job: JobId) {
  const { risk } = JOB[job];
  if (!watchedSpot(s, job)) return risk;
  return risk === 'low' ? 'medium' : 'high';
}
