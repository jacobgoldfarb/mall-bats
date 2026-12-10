import { MAX_PER_SPOT, POOL_OF, baseCycle, costumeOf, has, jobUnavailable } from './crew';
import { JOB, LOT, type JobDef, type JobId } from './defs';
import { comfortSalesMult, stat } from './needs';
import type { Crew, GameState } from './state';
import { dayOf, md, seasonFactor } from './time';

export interface JobEstimate {
  yields: string;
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
      const base = (1 + stat(s, c, 'charm')) * crowd * (has(c, 'performer') ? 1.6 : 1) * (costumeOf(c)?.busk ?? 1) * n;
      return `${range(base * 0.6, base * 1.4, cash)}/hr`;
    }
    case 'dumpster':
      return `${per(3 * n)} food + ${per(2 * n)} parts/hr`;
    case 'vending':
      return `${per(2 * n)} food + $${per(4.5 * n)}/hr`;
    case 'samples':
      return `${per(4 * n)} food/hr`;
    case 'radiohut':
      return `${per((stat(s, c, 'stealth') >= 4 ? 15 : 10) * n)} parts + ${per(1.75 * n)} goods/hr`;
    case 'pallets':
      return `${per(7.5 * n)} parts/hr`;
    case 'stockroom':
      return `${per(4 * n)} parts + ${per(n)} goods/hr`;
    case 'lostfound':
      return `$${per(22 * n)} + ${per(2 * n)} goods/hr`;
    case 'gary':
      return `+${6 + stat(s, c, 'charm') * 2} goodwill (once a night)`;
    case 'boundaries':
      return `+${per(12 * n)} mood/hr · cools Heat`;
    case 'returns': {
      const mult = (has(c, 'returnspro') ? 1.4 : 1) * (m === 12 && d === 26 ? 1.8 : 1);
      return `${range(50 * mult * n, 80 * mult * n, cash)}/hr, ${per(LOT * n)} goods/hr`;
    }
    case 'kiosk':
    case 'popup': {
      const kiosk = job === 'kiosk';
      const bf = m === 11 && d === 26;
      const chance = Math.min(0.95, ((kiosk ? 0.3 : 0.42) + stat(s, c, 'charm') * 0.08) * Math.min(1.5, crowd) * (has(c, 'salesman') ? 1.5 : 1));
      const sales = chance * (kiosk ? 1 : 2) * (bf ? 2 : 1) * n;
      const price = (kiosk ? 50 : 71) * (bf ? 1.3 : 1);
      return `$${Math.round(sales * price)}/hr, ${per(LOT * sales)} goods/hr · cools Heat`;
    }
    case 'tinker':
      return `${per(LOT * n)} goods/hr from ${per(2 * LOT * n)} parts`;
    case 'rig':
      return `−${((2.5 + stat(s, c, 'handy') * 0.7) * n).toFixed(1)} kWh/hr off hottest bill`;
    case 'listings': {
      const mult = (1.05 + stat(s, c, 'charm') * 0.12) * comfortSalesMult(s);
      return `${range(36 * mult * n, 58 * mult * n, cash)}/hr, ${per(LOT * n)} goods/hr`;
    }
    case 'doorbuster':
      return `${range((3 + stat(s, c, 'charm') * 2) * 0.7 * n, (3 + stat(s, c, 'charm') * 2) * 1.3 * n, cash)}/hr`;
    case 'zalez':
      return `$${(1600 + stat(s, c, 'stealth') * 250).toLocaleString()} and 10 goods, once`;
    case 'breakers':
      return '3h blackout (cameras & sensors off)';
    case 'score': {
      if (!s.score) return 'No score tonight';
      const sc = s.score;
      const parts: string[] = [];
      if (sc.cash) parts.push(`~$${Math.round(sc.cash * (0.85 + stat(s, c, sc.stat) * 0.08))}`);
      if (sc.goods) parts.push(`${sc.goods} goods`);
      if (sc.parts) parts.push(`${sc.parts} parts`);
      return `${parts.join(' + ')} (${sc.usesLeft} left)`;
    }
  }
}

function limitText(s: GameState, job: JobId): string | null {
  const pool = POOL_OF[job];
  if (pool) {
    const left = Math.max(0, Math.floor(s.pools[pool] ?? 0));
    return job === 'fountain' || job === 'arcade' ? `$${left} left today` : `${left} left today`;
  }
  if (job === 'returns' || job === 'kiosk' || job === 'popup' || job === 'listings') return `${Math.floor(s.goods)} goods in stash`;
  if (job === 'score') return s.score ? `${s.score.name} · ${s.score.usesLeft} left tonight` : 'Check back tomorrow';
  if (job === 'tinker') return `${Math.floor(s.parts)} parts in stash`;
  if (JOB[job].spot) return `${MAX_PER_SPOT} Bats at most`;
  return null;
}

export function jobEstimate(s: GameState, c: Crew, job: JobId): JobEstimate {
  const def = JOB[job];
  return {
    yields: yieldText(s, c, job, 60 / baseCycle(s, c, job)),
    limit: limitText(s, job),
    risk: def.risk,
    stat: { name: def.stat.toUpperCase(), value: stat(s, c, def.stat) },
    blocked: job === 'rest' ? null : jobUnavailable(s, c, job),
  };
}
