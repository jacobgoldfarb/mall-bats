import { LOT, COSTUMES, JOB, type JobId, type TraitId } from '../defs';
import { stat, moodSalesMult } from '../needs';
import { hotTipTarget } from '../orders';
import { dayOf, md } from '../time';
import { storefront } from '../storefronts';
import type { GameState, Crew, NightScore } from '../state';

export const has = (c: Crew, t: TraitId) => c.traits.includes(t);

export const costumeOf = (c: Crew) => (c.costume ? COSTUMES[c.costume.id] : null);

export function saleTerms(s: GameState, c: Crew, job: 'kiosk' | 'popup', crowd: number) {
  const [m, d] = md(dayOf(s.time));
  const bf = m === 11 && d === 26;
  const popup = job === 'popup';
  const bonus = popup && s.business.popupRoom >= 0 ? storefront(s.business.popupRoom).salesBonus : 0;
  const chance = (popup ? 0.45 : 0.3) + stat(s, c, 'charm') * 0.08;
  return {
    chance: Math.min(0.95, chance * Math.min(1.5, crowd) * (has(c, 'salesman') ? 1.5 : 1)),
    attempts: (popup ? (m === 12 ? 3 : 2) : 1) * (bf ? 2 : 1),
    low: popup ? 62 : 42,
    high: popup ? 88 : 62,
    multiplier: moodSalesMult(s) * (bf ? 1.3 : 1) * (1 + bonus / 100),
  };
}

// The board and the simulation share the same skill effects. Keep a useful
// baseline for rookies and cap gains through the existing daily stock pools.
export function jobSkill(s: GameState, c: Crew, job: JobId) {
  const key = job === 'score' && s.score ? s.score.stat : JOB[job].stat;
  const rank = stat(s, c, key);
  return {
    key,
    rank,
    samples: 3 + Math.ceil(rank / 2),
    salvage: 0.2 + rank * 0.08,
    jiggle: rank - 2,
    pallets: rank - 2,
    reading: 9 + rank,
    refund: 0.86 + rank * 0.05,
    blackout: 150 + 10 * rank,
  };
}

function roll(min: number, max: number) {
  return { min, max, mean: (min + max) / 2 };
}

export const DUMPSTER = { food: roll(2, 4), parts: 5 };
export const VENDING = { food: 2, cash: roll(3, 6) };
export const RADIO_BONUS = { goods: 5, chance: 0.2 };
export const PALLET_PARTS = roll(5, 10);
export const ZELLERS_RETURN_PARTS = 50;
const CHARITY_COIN_MULTIPLIER = 4;
export const STOCKROOM_GOODS = 2;
export const TINKER_PARTS = 2 * LOT;
export const GARY_FOOD = 2;
export const BREAKER_SUSPICION = 6;
export const LOST_FOUND = { goods: 5, parts: 10, minCash: 20, maxCash: 90 };
export const charmValue = (s: GameState, c: Crew) => 1600 + stat(s, c, 'stealth') * 250;

export const rigSavings = (s: GameState, c: Crew) => 2.5 + stat(s, c, 'handy') * 0.7;
export const radioParts = (s: GameState, c: Crew) => stat(s, c, 'stealth') >= 4 ? 15 : 10;
export function goodwill(s: GameState, c: Crew) {
  const charm = stat(s, c, 'charm');
  if (s.campaignVersion === 1) return 6 + charm * 2;
  // The first few dinners go further. Even at Charm 1 a gift beats the morning decay.
  const gain = Math.round((2 + charm) * (1.25 - 0.5 * s.gary.affinity / 100));
  return Math.min(100 - s.gary.affinity, gain);
}
export const scoreCash = (s: GameState, c: Crew, sc: NightScore) => sc.cash * (0.85 + stat(s, c, sc.stat) * 0.08);

export type CashJob = 'fountain' | 'arcade' | 'busk' | 'returns' | 'listings' | 'doorbuster' | 'zalez';
export function cashTerms(s: GameState, c: Crew, job: CashJob, crowd: number, skill: ReturnType<typeof jobSkill>) {
  switch (job) {
    case 'fountain': {
      const coins = 2.5 + stat(s, c, 'handy') * 1.2;
      return { base: hotTipTarget(s) === 'fountain' ? coins * CHARITY_COIN_MULTIPLIER : coins, low: 0.7, high: 1.3 };
    }
    case 'arcade':
      return { base: 4 + stat(s, c, 'handy') * 2.2, low: 0.8, high: 1.2 };
    case 'busk':
      return {
        base: (1 + stat(s, c, 'charm')) * Math.min(1.6, crowd) * (has(c, 'performer') ? 1.6 : 1) * (costumeOf(c)?.busk ?? 1)
          * moodSalesMult(s),
        low: 0.6,
        high: 1.4,
      };
    case 'returns': {
      const [month, date] = md(dayOf(s.time));
      const base = skill.refund * (has(c, 'returnspro') ? 1.4 : 1) * (month === 12 && date === 26 ? 1.8 : 1);
      return { base, low: 50, high: 80 };
    }
    case 'listings':
      return { base: (1.05 + stat(s, c, 'charm') * 0.12) * moodSalesMult(s), low: 36, high: 58 };
    case 'doorbuster':
      return { base: (3 + stat(s, c, 'charm') * 2) * moodSalesMult(s), low: 0.7, high: 1.3 };
    case 'zalez':
      return { base: charmValue(s, c), low: 0.9, high: 1.1 };
  }
}
