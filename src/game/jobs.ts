import { scheduledJob, type Shift } from './orders';
import { panelTravel, LOST_FOUND, charmValue, jobSkill, assignedJob, currentJob, shiftKey, shiftNow, freeSpace, saleTerms, POOL_OF, baseCycle, costumeOf, has, jobUnavailable } from './crew';
import { JOB, RAID_BONUS, fastRaid, LOT, type JobDef, type JobId } from './defs';
import { projectedSuspicion, suspicionGain } from './ops';
import { moodSalesMult, stat } from './needs';
import type { Crew, GameState } from './state';
import { dayOf, formatClock, mallHours, md, minuteOfDay, nightEnd, nightStart, seasonFactor } from './time';

export function shiftHours(s: GameState, shift: Shift): string {
  const day = dayOf(s.time);
  const hours = mallHours(day);
  if (!hours) return shift === 'day' ? 'Mall closed today' : 'Night shift all day';
  if (shift === 'day') return `While the mall is open · ${formatClock(hours.open)}–${formatClock(hours.close)}`;
  if (minuteOfDay(s.time) < nightEnd(hours.open)) return `Until ${formatClock(nightEnd(hours.open))} this morning`;
  const next = mallHours(day + 1);
  const start = formatClock(nightStart(hours.close));
  return next ? `After closing · ${start}–${formatClock(nightEnd(next.open))}` : `From ${start} through tomorrow`;
}

export function shiftStatus(s: GameState, c: Crew, shift: Shift): string | null {
  if (shiftNow(s) !== shift) return null;
  if (c.calledOff === shiftKey(s)) return 'Off this shift';
  const job = assignedJob(s, c);
  if (job === 'rest' || currentJob(s, c) !== 'rest') return null;
  return jobUnavailable(s, c, job);
}

export interface JobEstimate {
  yields: string;
  darkYield?: string;
  limit: string | null;
  risk: JobDef['risk'];
  stat: { name: string; value: number };
  blocked: string | null;
}

const range = (lo: number, hi: number, unit: (n: number) => string) => {
  const a = Math.round(lo);
  const b = Math.round(hi);
  return a === b ? unit(a) : `${unit(a)}–${unit(b).replace(/^\$/, '')}`;
};
const cash = (n: number) => `$${n}`;
const per = (n: number) => Math.max(1, Math.round(n));

function typicalCrowd(s: GameState): number {
  return Math.min(1.6, seasonFactor(dayOf(s.time)) * 0.85 * (0.5 + 0.6 * s.mallHealth));
}

function yieldText(s: GameState, c: Crew, job: JobId, cyclesPerHour: number): string {
  const [m, d] = md(dayOf(s.time));
  const skill = jobSkill(s, c, job);
  const n = cyclesPerHour;
  const crowd = typicalCrowd(s);
  switch (job) {
    case 'rest':
      return 'Energy back, hangs out';
    case 'fountain':
      return `${range((2.5 + stat(s, c, 'handy') * 1.2) * 0.7 * n, (2.5 + stat(s, c, 'handy') * 1.2) * 1.3 * n, cash)}/hr`;
    case 'arcade':
      return `${range((4 + stat(s, c, 'handy') * 2.2) * 0.8 * n, (4 + stat(s, c, 'handy') * 2.2) * 1.2 * n, cash)}/hr`;
    case 'busk': {
      const base = (1 + stat(s, c, 'charm')) * crowd * (has(c, 'performer') ? 1.6 : 1) * (costumeOf(c)?.busk ?? 1) * moodSalesMult(s) * n;
      return `${range(base * 0.6, base * 1.4, cash)}/hr`;
    }
    case 'dumpster':
      return `${per(3 * n)} food + ${per(5 * skill.salvage * n)} parts/hr`;
    case 'vending':
      return `${per(2 * n)} food + $${per((4.5 + skill.jiggle) * n)}/hr`;
    case 'samples':
      return `${per(skill.samples * n)} food/hr`;
    case 'radiohut':
      return `${per((stat(s, c, 'stealth') >= 4 ? 15 : 10) * n)} parts + ${per(n)} goods/hr`;
    case 'pallets':
      return `${per((7.5 + skill.pallets) * n)} parts/hr`;
    case 'stockroom':
      return `${per(2 * n)} goods/hr`;
    case 'lostfound':
      return `Chance of $${LOST_FOUND.minCash}–${LOST_FOUND.maxCash}, ${LOST_FOUND.goods} goods or ${LOST_FOUND.parts} parts`;
    case 'gary':
      return `+${6 + stat(s, c, 'charm') * 2} goodwill for 2 food per night`;
    case 'boundaries':
      return `+${per(skill.reading * n)} mood/hr · −${per(skill.rank * n)} Heat/hr`;
    case 'returns': {
      const mult = skill.refund * (has(c, 'returnspro') ? 1.4 : 1) * (m === 12 && d === 26 ? 1.8 : 1);
      return `${range(50 * mult * n, 80 * mult * n, cash)}/hr from ${per(LOT * n)} goods`;
    }
    case 'kiosk':
    case 'popup': {
      const terms = saleTerms(s, c, job, crowd);
      const sales = terms.chance * terms.attempts * n;
      const price = (terms.low + terms.high) / 2 * terms.multiplier;
      return `$${Math.round(sales * price)}/hr from ${per(LOT * sales)} goods · cools Heat`;
    }
    case 'tinker':
      return `${per(LOT * n)} goods/hr from ${per(2 * LOT * n)} parts`;
    case 'rig':
      return `−${((2.5 + stat(s, c, 'handy') * 0.7) * n).toFixed(1)} kWh/hr off hottest bill`;
    case 'listings': {
      const mult = (1.05 + stat(s, c, 'charm') * 0.12) * moodSalesMult(s);
      return `${range(36 * mult * n, 58 * mult * n, cash)}/hr from ${per(LOT * n)} goods`;
    }
    case 'doorbuster': {
      const base = (3 + stat(s, c, 'charm') * 2) * moodSalesMult(s) * n;
      return `${range(base * 0.7, base * 1.3, cash)}/hr`;
    }
    case 'zalez': {
      const value = charmValue(s, c);
      const goods = Math.min(s.score?.goods ?? 0, freeSpace(s, 'goods'));
      return `${range(value * 0.9, value * 1.1, cash)}${goods ? ' + ' + goods + ' goods' : ''}`;
    }
    case 'breakers':
      return skill.blackout + ' min blackout (cameras & sensors off)';
    case 'score': {
      if (!s.score) return 'No score tonight';
      const sc = s.score;
      const parts: string[] = [];
      if (sc.cash) parts.push(`$${Math.round(sc.cash * (0.85 + stat(s, c, sc.stat) * 0.08))}`);
      if (sc.goods) parts.push(`${sc.goods} goods`);
      if (sc.parts) parts.push(`${sc.parts} parts`);
      return parts.join(' + ');
    }
  }
}

function limitText(s: GameState, job: JobId): string | null {
  if (job === 'score' && s.score) {
    const short = (['goods', 'parts'] as const).filter(k => s.score![k] > freeSpace(s, k));
    if (short.length) return `Not enough space for all ${short.join(' and ')}`;
  }
  if (job === 'zalez' && s.flags.blackoutUntil > s.time) return `Sensors off · ${Math.ceil(s.flags.blackoutUntil - s.time)} min left`;
  if (job === 'breakers') return suspicionGain(projectedSuspicion(s, 6)) + ' Suspicion · security loses every feed';
  const pool = POOL_OF[job];
  if (pool) {
    const remaining = s.pools[pool] ?? 0;
    if (remaining <= 0) return null;
    const left = Math.floor(remaining);
    if (job === 'samples' || job === 'pallets') {
      const space = freeSpace(s, job === 'samples' ? 'food' : 'parts');
      if (space < remaining) return space ? `${space} ${space === 1 ? 'fits' : 'fit'} at home` : null;
    }
    return job === 'fountain' || job === 'arcade' ? `$${left} left today` : `${left} left today`;
  }
  if (job === 'returns' || job === 'kiosk' || job === 'popup' || job === 'listings') return `${Math.floor(s.goods)} goods in stash`;
  if (job === 'tinker') return `10 Parts → 5 Goods · ${Math.floor(s.parts)} Parts left`;
  return null;
}

export function blackoutPlan(s: GameState) {
  const active = s.flags.blackoutUntil > s.time;
  const worker = s.crew.find(c => c.state !== 'away' && c.calledOff !== shiftKey(s) && scheduledJob(s, c, 'night') === 'breakers');
  if (!worker && !active) return null;
  const day = dayOf(s.time - 360);
  const today = mallHours(day);
  const tomorrow = mallHours(day + 1);
  const start = today ? day * 1440 + nightStart(today.close) : s.time;
  const end = (day + 1) * 1440 + (tomorrow ? nightEnd(tomorrow.open) : 360);
  const delay = worker && worker.activeJob === 'breakers' && worker.state === 'working'
    ? worker.workTimer : worker ? panelTravel(s, worker) + baseCycle(s, worker, 'breakers') : 0;
  if (!active && !Number.isFinite(delay)) return null;
  const cut = active ? s.time : Math.max(start, s.time) + delay;
  const until = active ? s.flags.blackoutUntil : cut + jobSkill(s, worker!, 'breakers').blackout;
  return { active, worker, cut, until, overlap: Math.max(0, Math.floor(Math.min(end, until) - cut)) };
}

export function jobEstimate(s: GameState, c: Crew, job: JobId): JobEstimate {
  const def = JOB[job];
  const skill = jobSkill(s, c, job);
  return {
    yields: yieldText(s, c, job, (60 / baseCycle(s, c, job)) * (fastRaid(job) && s.flags.blackoutUntil > s.time ? 1 + RAID_BONUS : 1)),
    darkYield: fastRaid(job) && !(s.flags.blackoutUntil > s.time) && blackoutPlan(s)?.overlap
      ? yieldText(s, c, job, 60 * (1 + RAID_BONUS) / baseCycle(s, c, job)) : undefined,
    limit: limitText(s, job),
    risk: def.risk,
    stat: { name: skill.key.toUpperCase(), value: skill.rank },
    blocked: job === 'rest' ? null : jobUnavailable(s, c, job),
  };
}
