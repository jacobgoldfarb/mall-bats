import { isTipJob, type JobId } from './defs';
import type { Crew, GameState } from './state';
import { dayOf, mallHours, md, phaseAt } from './time';

export type Shift = 'day' | 'night';
export const routine = (c: Crew, shift: Shift) => shift === 'day' ? c.dayJob : c.nightJob;

export function upcomingShift(s: GameState): Shift {
  const phase = phaseAt(s.time);
  return phase === 'night' || phase === 'closing' ? 'night' : 'day';
}

// A night belongs to the mall-day that started at 6 AM, even after midnight.
export function orderDay(s: GameState, job: JobId) {
  if (job === 'doorbuster') {
    for (let k = 0; k <= 3; k++) {
      const day = dayOf(s.time) + k;
      const [m, d] = md(day);
      if (m === 11 && d === 26 && s.time < day * 1440 + mallHours(day)!.close) return day;
    }
  }
  if (isTipJob(job) && s.score && s.score.usesLeft > 0) {
    // Charm uses its own work cycle and payout in place of the generic score.
    const active = s.score.id === 'zalez' ? 'zalez' : 'score';
    if (job === active) return s.score.expiresDay - 1;
  }
  if (job === 'breakers') return dayOf(s.time - 360);
  return null;
}

export function scheduledJob(s: GameState, c: Crew, shift: Shift): JobId {
  const order = shift === 'day' ? c.dayOrder : c.nightOrder;
  if (order && order.day === orderDay(s, order.job)) return order.job;
  return routine(c, shift);
}

export function setAssignment(s: GameState, c: Crew, shift: Shift, job: JobId) {
  const day = orderDay(s, job);
  const key = shift === 'day' ? 'dayOrder' : 'nightOrder';
  if (day === null && (isTipJob(job) || job === 'doorbuster')) return;
  if (day !== null) c[key] = { day, job };
  else {
    delete c[key];
    if (shift === 'day') c.dayJob = job;
    else c.nightJob = job;
  }
  delete c.jobCooldown[job];
}

// Old saves had no underlying routine for one-off jobs.
export function migrateAssignment(s: GameState, c: Crew) {
  for (const shift of ['day', 'night'] as const) {
    const job = routine(c, shift);
    if (!isTipJob(job) && job !== 'doorbuster' && job !== 'breakers') continue;
    setAssignment(s, c, shift, 'rest');
    if (orderDay(s, job) !== null) setAssignment(s, c, shift, job);
  }
}
