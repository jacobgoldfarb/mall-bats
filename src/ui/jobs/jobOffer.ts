import { offered, staffing } from '../../game/commands';
import { jobBlocked, LIVE_SENSORS, shiftNow } from '../../game/crew';
import { blackoutPlan, jobEstimate } from '../../game/jobs';
import { hotTipTarget, scheduledJob, type Shift } from '../../game/orders';
import { levelOf } from '../../game/ops';
import { isTipJob, JOBS, type JobDef } from '../../game/defs';
import type { GameState, Crew } from '../../game/state';

export function shiftJobs(s: GameState, shift: Shift) {
  const level = levelOf(s);
  const open: JobDef[] = [];
  const next: JobDef[] = [];
  for (const job of JOBS) {
    if (job.id === 'rest' || !offered(s, shift, job.id)) continue;
    if (job.level <= level || isTipJob(job.id)) open.push(job);
    else if (job.level === level + 1) next.push(job);
  }
  return { open, next };
}

// Once a paired role is filled, its yield belongs to the assigned Bat even as we compare partners.
export function jobOffer(s: GameState, selected: Crew | null, shift: Shift, def: JobDef, paired: boolean) {
  const slots = staffing(s, selected, shift, def.id);
  const { staff, off } = slots;
  const other = def.id === 'zalez' ? 'breakers' : 'zalez';
  const partner = paired && selected && scheduledJob(s, selected, shift) === other;
  const unavailable = slots.unavailable ?? (partner ? 'Pick another Bat' : null);
  const preview = paired && staff.length ? staff[0] : selected ?? staff[0] ?? s.crew.find((c) => c.state !== 'away');
  const e = preview ? jobEstimate(s, preview, def.id) : null;
  const blocked = preview && !def.only ? (shiftNow(s) === shift ? e?.blocked : jobBlocked(s, preview, def.id)) : null;
  const waiting = paired && blocked === LIVE_SENSORS && !!blackoutPlan(s)?.overlap;
  const assigned = !!selected && staff.includes(selected);
  const score = def.id === hotTipTarget(s) ? s.score : null;
  const title = def.id === 'score' && score ? score.name : def.name;
  return { ...slots, preview, e, blocked, waiting, assigned, score, title, unavailable, canAdd: !!selected && !assigned && !unavailable,
    schedule: blocked || off };
}
