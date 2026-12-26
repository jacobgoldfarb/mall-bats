import { nightOrderDay, scheduledJob, type Shift } from './orders';
import { panelTravel, assignedJob, currentJob, shiftKey, shiftNow, freeSpace, POOL_UNIT, type PoolUnit, baseCycle,
  jobUnavailable } from './crew';
import { JOB, RAID_BONUS, fastRaid, LOT, type JobDef, type JobId } from './defs';
import { levelOf, projectedSuspicion, suspicionGain } from './ops';
import { DUMPSTER, VENDING, RADIO_BONUS, PALLET_PARTS, STOCKROOM_GOODS, TINKER_PARTS, GARY_FOOD, BREAKER_SUSPICION, cashTerms, rigSavings,
  radioParts, goodwill, scoreCash, LOST_FOUND, jobSkill, saleTerms } from './rules/rewards';
import type { Crew, GameState } from './state';
import { dayOf, formatClock, mallHours, minuteOfDay, nightEnd, nightStart, seasonFactor } from './time';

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
  returnsStock?: number;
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
  const skill = jobSkill(s, c, job);
  const n = cyclesPerHour;
  const crowd = typicalCrowd(s);
  switch (job) {
    case 'rest':
      return 'Energy back, hangs out';
    case 'fountain':
    case 'arcade':
    case 'busk':
    case 'returns':
    case 'listings':
    case 'doorbuster':
    case 'zalez': {
      const { base, low, high } = cashTerms(s, c, job, crowd, skill);
      if (job === 'zalez') {
        const goods = Math.min(s.score?.goods ?? 0, freeSpace(s, 'goods'));
        return range(base * low, base * high, cash) + (goods ? ' + ' + goods + ' goods' : '');
      }
      const cost = job === 'returns' || job === 'listings' ? ' from ' + per(LOT * n) + ' goods' : '';
      return range(base * low * n, base * high * n, cash) + '/hr' + cost;
    }
    case 'dumpster':
      return `${per(DUMPSTER.food.mean * n)} food + ${per(DUMPSTER.parts * skill.salvage * n)} parts/hr`;
    case 'vending':
      return `${per(VENDING.food * n)} food + $${per((VENDING.cash.mean + skill.jiggle) * n)}/hr`;
    case 'samples':
      return `${per(skill.samples * n)} food/hr`;
    case 'radiohut':
      return `${per(radioParts(s, c) * n)} parts + ${per(RADIO_BONUS.chance * RADIO_BONUS.goods * n)} goods/hr`;
    case 'pallets':
      return `${per((PALLET_PARTS.mean + skill.pallets) * n)} parts/hr`;
    case 'stockroom':
      return `${per(STOCKROOM_GOODS * n)} goods/hr`;
    case 'lostfound':
      return `Chance of $${LOST_FOUND.minCash}–${LOST_FOUND.maxCash}, ${LOST_FOUND.goods} goods or ${LOST_FOUND.parts} parts`;
    case 'gary':
      return `+${goodwill(s, c)} goodwill for ${GARY_FOOD} food per night`;
    case 'boundaries':
      return `+${per(skill.reading * n)} mood/hr`;
    case 'kiosk':
    case 'popup': {
      const terms = saleTerms(s, c, job, crowd);
      const sales = terms.chance * terms.attempts * n;
      const price = (terms.low + terms.high) / 2 * terms.multiplier;
      return `$${Math.round(sales * price)}/hr from ${per(LOT * sales)} goods`;
    }
    case 'tinker':
      return `${per(LOT * n)} goods/hr from ${per(TINKER_PARTS * n)} parts`;
    case 'rig':
      return `−${(rigSavings(s, c) * n).toFixed(1)} kWh/hr off hottest bill`;
    case 'breakers':
      return skill.blackout + ' min blackout';
    case 'score': {
      if (!s.score) return 'No score tonight';
      const sc = s.score;
      const parts: string[] = [];
      if (sc.cash) parts.push(`$${Math.round(scoreCash(s, c, sc))}`);
      if (sc.goods) parts.push(`${sc.goods} goods`);
      if (sc.parts) parts.push(`${sc.parts} parts`);
      return parts.join(' + ');
    }
  }
}

export function activeReturnsPageId(s: GameState) {
  if (s.flags.lastReturnsDay !== nightOrderDay(s) || !s.pools.pallets || levelOf(s) < JOB.pallets.level) return;
  return s.flags.returnsPageId;
}

const singular = { food: 'food', parts: 'part', goods: 'good', searches: 'search', hauls: 'haul' };

export function jobLimitLabel(n: number, unit: PoolUnit | 'hauls', shift: JobDef['shift']) {
  const amount = unit === 'cash' ? (n ? cash(n) : '<$1') : `${n} ${n === 1 ? singular[unit] : unit}`;
  return `${amount} left ${shift === 'night' ? 'tonight' : 'today'}`;
}

function limitText(s: GameState, job: JobId, returnsStock?: number): string | null {
  if (job === 'score' && s.score) {
    const short = (['goods', 'parts'] as const).filter((k) => s.score![k] > freeSpace(s, k));
    if (short.length) return `Not enough space for all ${short.join(' and ')}`;
  }
  if (job === 'zalez' && (s.flags.blackoutUntil ?? 0) > s.time)
    return `Sensors off · ${Math.ceil((s.flags.blackoutUntil ?? 0) - s.time)} min left`;
  if (job === 'breakers') return suspicionGain(projectedSuspicion(s, BREAKER_SUSPICION)) + ' Suspicion';
  const unit = POOL_UNIT[job];
  if (unit) {
    const remaining = s.pools[job] ?? 0;
    if (remaining <= 0) return null;
    const left = Math.floor(remaining);
    if (job === 'samples' || job === 'pallets') {
      const space = freeSpace(s, job === 'samples' ? 'food' : 'parts');
      if (space < remaining) return space ? `${space} ${space === 1 ? 'fits' : 'fit'} at home` : null;
      if (returnsStock !== undefined) return null;
    }
    return jobLimitLabel(left, unit, JOB[job].shift);
  }
  if (job === 'returns' || job === 'kiosk' || job === 'popup' || job === 'listings')
    return s.goods >= 1 ? `${Math.floor(s.goods)} goods in stash` : null;
  if (job === 'tinker') return `${TINKER_PARTS} Parts → ${LOT} Goods · ${Math.floor(s.parts)} Parts left`;
  return null;
}

export function blackoutPlan(s: GameState) {
  const active = (s.flags.blackoutUntil ?? 0) > s.time;
  const worker = s.crew.find((c) =>
    c.state !== 'away' && (shiftNow(s) !== 'night' || c.calledOff !== shiftKey(s)) && scheduledJob(s, c, 'night') === 'breakers'
  );
  if (!worker && !active) return null;
  const day = nightOrderDay(s);
  const today = mallHours(day);
  const tomorrow = mallHours(day + 1);
  const start = today ? day * 1440 + nightStart(today.close) : s.time;
  const end = (day + 1) * 1440 + (tomorrow ? nightEnd(tomorrow.open) : 360);
  const delay = worker && worker.activeJob === 'breakers' && worker.state === 'working'
    ? worker.workTimer
    : worker
    ? panelTravel(s, worker) + baseCycle(s, worker, 'breakers')
    : 0;
  if (!active && !Number.isFinite(delay)) return null;
  const cut = active ? s.time : Math.max(start, s.time) + delay;
  const until = active ? (s.flags.blackoutUntil ?? 0) : cut + jobSkill(s, worker!, 'breakers').blackout;
  return { active, worker, cut, until, overlap: Math.max(0, Math.floor(Math.min(end, until) - cut)) };
}

export function jobEstimate(s: GameState, c: Crew, job: JobId): JobEstimate {
  const def = JOB[job];
  const skill = jobSkill(s, c, job);
  const returnsStock = job === 'pallets' && activeReturnsPageId(s) ? Math.floor(s.pools.pallets) : undefined;
  return {
    yields: yieldText(s, c, job,
      (60 / baseCycle(s, c, job)) * (fastRaid(job) && (s.flags.blackoutUntil ?? 0) > s.time ? 1 + RAID_BONUS : 1)),
    darkYield: fastRaid(job) && !((s.flags.blackoutUntil ?? 0) > s.time) && blackoutPlan(s)?.overlap
      ? yieldText(s, c, job, 60 * (1 + RAID_BONUS) / baseCycle(s, c, job))
      : undefined,
    limit: limitText(s, job, returnsStock),
    returnsStock,
    risk: def.risk,
    stat: { name: skill.key.toUpperCase(), value: skill.rank },
    blocked: job === 'rest' ? null : jobUnavailable(s, c, job),
  };
}
