import { JOB, isTipJob, type JobId } from './defs';
import type { Crew, GameState } from './state';
import { dayOf, mallHours, md, minuteOfDay, nightEnd, phaseAt } from './time';

export type Shift = 'day' | 'night';
export const routine = (c: Crew, shift: Shift) => shift === 'day' ? c.dayJob : c.nightJob;

export function upcomingShift(s: GameState): Shift {
  const phase = phaseAt(s.time);
  return phase === 'night' || phase === 'closing' ? 'night' : 'day';
}

// After the early Black Friday changeover the next shift belongs to tonight.
export function nightOrderDay(s: GameState) {
  const day = dayOf(s.time);
  const hours = mallHours(day);
  return minuteOfDay(s.time) < (hours ? nightEnd(hours.open) : 360) ? day - 1 : day;
}

export function hotTipTarget(s: GameState) {
  if (!s.score || s.score.usesLeft <= 0) return;
  if (s.score.id === 'charity') return 'fountain';
  return s.score.id === 'zalez' ? 'zalez' : 'score';
}

export function orderDay(s: GameState, job: JobId) {
  const only = JOB[job].only;
  if (only) {
    const day = dayOf(s.time);
    const [month, date] = md(day);
    return month === only[0] && date === only[1] && phaseAt(s.time) === 'open' ? day : null;
  }
  if (isTipJob(job) && s.score && job === hotTipTarget(s)) return s.score.expiresDay - 1;
  if (job === 'breakers') return nightOrderDay(s);
  return null;
}

export function scheduledJob(s: GameState, c: Crew, shift: Shift): JobId {
  const order = shift === 'day' ? c.dayOrder : c.nightOrder;
  if (shift === 'night' && (order?.job === 'rest' || order?.job === 'fountain') && order.day === nightOrderDay(s)) return order.job;
  if (order && order.day === orderDay(s, order.job)) return order.job;
  return routine(c, shift);
}

export function finishNightOrder(s: GameState, job: JobId) {
  const day = nightOrderDay(s);
  // The last haul ends the order for the whole team. Keep their routines for tomorrow.
  for (const { nightOrder } of s.crew) {
    if (nightOrder?.day === day && nightOrder.job === job) nightOrder.job = 'rest';
  }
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

export function clearFriesAssignments(s: GameState) {
  // Keep tonight's one-off orders when retiring the underlying routine.
  for (const c of s.crew) if (c.nightJob === 'gary') c.nightJob = 'rest';
}

export function migrateAssignment(s: GameState, c: Crew) {
  // Preserve tonight's old charity order without replacing tomorrow's routine.
  if (s.score && hotTipTarget(s) === 'fountain') {
    if (c.nightJob === 'score') {
      c.nightJob = 'rest';
      c.nightOrder = { job: 'fountain', day: s.score.expiresDay - 1 };
    }
    if (c.nightOrder?.job === 'score') c.nightOrder.job = 'fountain';
    if (c.activeJob === 'score') {
      c.activeJob = 'fountain';
      if (c.state === 'working') c.thought = JOB.fountain.name;
      if (c.state === 'toWork') c.thought = `Off to ${JOB.fountain.name}`;
    }
  }
  // Old saves had no underlying routine for one-off jobs.
  for (const shift of ['day', 'night'] as const) {
    const job = routine(c, shift);
    if (!isTipJob(job) && job !== 'doorbuster' && job !== 'breakers') continue;
    setAssignment(s, c, shift, 'rest');
    if (orderDay(s, job) !== null) setAssignment(s, c, shift, job);
  }
}
