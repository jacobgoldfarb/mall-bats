import { JOB, type JobId } from '../defs';
import type { Crew } from '../state';
import { dayOf, mallHours, minuteOfDay } from '../time';

const MAX_SHIFTS = 5;

// Include the shift being previewed. A day away erases one previous shift.
function shiftsOn(c: Crew, job: JobId, day: number) {
  const last = c.floorShifts?.[job];
  if (!last) return 1;
  if (last.day === day) return last.count;
  const skipped = day - last.day - 1;
  return Math.max(1, Math.min(MAX_SHIFTS, last.count + 1 - skipped));
}

export function recordFloorShift(c: Crew, job: JobId, time: number) {
  if (!JOB[job].heatPerHour) return;
  const day = dayOf(time);
  if (c.floorShifts?.[job]?.day === day) return;
  (c.floorShifts ??= {})[job] = { day, count: shiftsOn(c, job, day) };
}

export function floorExposure(c: Crew, job: JobId, day: number) {
  const count = shiftsOn(c, job, day);
  const tier = count >= 5 ? 2 : count >= 3 ? 1 : 0;
  const def = JOB[job];
  return { tier, perHour: def.heatPerHour?.[tier] ?? 0,
    perRefund: (def.heatPerRefund?.[tier] ?? 0) * (c.traits.includes('returnspro') ? 0.5 : 1) };
}

export function dayHeatLabel(c: Crew, job: JobId, time: number) {
  const def = JOB[job];
  if (def.home || def.coolingPerHour || job === 'boundaries' || job === 'rest') return '↓ Heat';
  if (!def.heatPerHour) return 'Steady Heat';
  let day = dayOf(time);
  const hours = mallHours(day);
  if (!hours || minuteOfDay(time) >= hours.close) day++;
  while (!mallHours(day)) day++;
  const { tier } = floorExposure(c, job, day);
  return ['↑ Heat', '↑↑ Heat', '↑↑↑ Heat'][tier];
}
