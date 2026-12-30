import { log, pressure } from './ops';
import type { Candidate, Crew, GameState } from './state';
import { dayOf, isCold, minuteOfDay } from './time';
import { NOOKS } from './defs';
import { getDerived, inNook } from './world';

export const FOOD_PRICE = 2;
export const MEALTIME_PRICE = 3;
export const MEAL_HOURS = [8, 20];
export const LOW_MOOD = 30;
export const GREAT_MOOD = 80;

export const moodRestMult = (s: GameState) => 1 + Math.max(0, s.mood - 50) * 0.003;
export const moodSalesMult = (s: GameState) => 1 + Math.max(0, s.mood - 50) * 0.004;

export function remember(s: GameState, key: string, label: string, value: number, days = 2) {
  (s.memories ??= {})[key] = { label, value, until: s.time + days * 1440 };
}

const MAX_SECURITY_STRESS = 15;

export function securityStress(s: GameState, label: string, loss: number) {
  // Each incident ages out independently, even when the crew is already shaken.
  remember(s, 'security-' + s.nextId++, label, -loss);
}

const SINGLE_SHIFT_MINUTES = 13 * 60;
const MAX_WORKLOAD_MINUTES = 40 * 60;
const RELAXED_MINUTES = 12 * 60;

// A shift followed by equal time off is sustainable. Long double shifts carry over.
export function trackWorkload(c: Crew, dt: number) {
  const working = c.state === 'working' || c.state === 'toWork';
  c.workloadMinutes = Math.max(0, Math.min(MAX_WORKLOAD_MINUTES, (c.workloadMinutes ?? 0) + (working ? dt : -dt)));
}

export function unwind(s: GameState, c: Crew, comfort: number, dt: number) {
  const quality = Math.min(10, comfort);
  c.workloadMinutes = Math.max(0, (c.workloadMinutes ?? 0) - dt * quality / 4);
  c.relaxedUntil = Math.min(s.time + RELAXED_MINUTES, Math.max(s.time, c.relaxedUntil ?? 0) + dt * (6 + quality));
}

function livingStandards(s: GameState) {
  return 7 * pressure(s, 1, 3) + 10 * pressure(s, 3, 5) + 11 * pressure(s, 5, 7) + 9 * pressure(s, 7, 9);
}

type StatId = 'stealth' | 'charm' | 'handy';
const STAT_IDS: StatId[] = ['stealth', 'charm', 'handy'];

export const bestStat = (c: Crew): StatId => STAT_IDS.reduce((best, k) => (c[k] > c[best] ? k : best));

export function moodStatBonus(s: GameState, c: Crew, k: StatId): number {
  if (s.mood < LOW_MOOD) return -1;
  if (s.mood < GREAT_MOOD) return 0;
  return getDerived(s).hasThrone || k === bestStat(c) ? 1 : 0;
}

export function statWithMood(base: number, bonus: number) {
  const ceiling = Math.max(5, base);
  return Math.max(1, Math.min(ceiling, base + bonus));
}

export const stat = (s: GameState, c: Crew, k: StatId) => statWithMood(c[k], moodStatBonus(s, c, k));

export const TIRED_MOOD_ENERGY = 20;

const present = (s: GameState) => s.crew.filter((c) => c.state !== 'away');
const portions = (c: Pick<Candidate, 'traits'>) => (c.traits.includes('glutton') ? 1.5 : 1);
export const portionLabel = (count: number) => `${count} ${count === 1 ? 'portion' : 'portions'}`;

export function mealNeed(s: GameState, extra?: Candidate): number {
  return Math.ceil(present(s).reduce((sum, c) => sum + portions(c), extra ? portions(extra) : 0));
}

export function addMood(s: GameState, amount: number) {
  if (amount > 0 && s.missedMeals) return;
  s.mood = Math.max(0, Math.min(100, s.mood + amount));
}

export function addSharedMood(s: GameState, amount: number) {
  addMood(s, amount / Math.max(1, present(s).length));
}

export const moodWorkMult = (mood: number) => 0.6 + (0.6 * mood) / 100;

export function workMult(s: GameState): number {
  return moodWorkMult(s.mood) * (s.missedMeals > 0 ? 0.95 : 1);
}

function foodBill(s: GameState, amount: number) {
  return Math.max(0, amount - s.food) * FOOD_PRICE;
}

export function canAffordFood(s: GameState, amount: number) {
  return s.cash >= foodBill(s, amount);
}

// Optional costs are all-or-nothing. Food bought for immediate use never
// needs a free storage slot.
export function spendFood(s: GameState, amount: number) {
  const bill = foodBill(s, amount);
  if (s.cash < bill) return false;
  s.food = Math.max(0, s.food - amount);
  s.cash -= bill;
  return true;
}

export function nextMeal(s: GameState) {
  const now = minuteOfDay(s.time);
  const hour = MEAL_HOURS.find((h) => h * 60 > now) ?? MEAL_HOURS[0];
  const need = mealNeed(s);
  const fromStash = Math.min(need, s.food);
  const bought = Math.min(need - fromStash, Math.floor(s.cash / MEALTIME_PRICE));
  return { hour, need, fromStash, bought, missing: need - fromStash - bought };
}

export function serveMeal(s: GameState) {
  const { need, fromStash, bought } = nextMeal(s);
  if (!need) return;
  s.food -= fromStash;
  const bill = bought * MEALTIME_PRICE;
  s.cash -= bill;
  const eaten = fromStash + bought;
  const purchase = bought ? `Bought ${portionLabel(bought)} for $${bill}.` : '';
  const d = getDerived(s);
  const kitchens = d.hotPlates.filter((o) => inNook(d, o.id, 'kitchen'));
  const stoves = kitchens.length ? kitchens : d.hotPlates;
  const plate = stoves.find((o) => o.upgraded) ?? stoves[0];
  const before = s.mood;
  if (eaten < need) {
    const loss = Math.round((s.missedMeals && s.lastMeal?.eaten === 0 ? 40 : 30) * (need - eaten) / need);
    s.missedMeals++;
    if (s.memories) delete s.memories.meal;
    addMood(s, -loss);
    const shortage = `The crew went hungry. ${eaten}/${portionLabel(need)} · −${Math.round(before - s.mood)} Mood.`;
    log(s, purchase ? `${purchase} ${shortage}` : shortage, 'bad');
  } else {
    s.missedMeals = 0;
    if (purchase) log(s, purchase);
    if (plate) {
      plate.usedUntil = s.time + (plate.upgraded ? 15 : 30);
      s.flags.lesson_meal = 1;
      remember(s, 'meal', 'Hot meals', inNook(d, plate.id, 'kitchen') ? 6 : 4, 0.5);
    }
  }
  s.lastMeal = { time: s.time, need, eaten, bill, loss: Math.round(before - s.mood) };
  for (const c of present(s)) {
    if (c.layer !== 1 || (c.state !== 'idle' && c.state !== 'leisure')) continue;
    c.state = 'eating';
    c.timer = 20;
    c.useObj = -1;
    c.thought = eaten < need ? 'Still hungry' : plate ? 'Ramen night' : 'Eating cold leftovers';
  }
}

interface MoodLine {
  label: string;
  value: number;
  until?: number;
  link?: 'living' | 'food' | Crew[];
}

export function moodReport(s: GameState) {
  const d = getDerived(s);
  const residents = present(s);
  const count = Math.max(1, residents.length);
  const beds = d.beds.reduce((a, b) => a + b.slots, 0);
  const cold = isCold(dayOf(s.time)) && ![...d.objAt.values()].some((o) => o.type === 'heater' && o.powered);
  const lines: MoodLine[] = [];
  const add = (label: string, value: number, link?: MoodLine['link'], until?: number) => {
    if (Math.round(value)) lines.push({ label, value: Math.round(value), link, until });
  };
  const base = 44;
  const missingBeds = Math.max(0, residents.length - beds);
  add(beds >= count ? 'A bed for everyone' : `${count - beds} without a bed`, beds >= count ? 7 : -16 * (count - beds) / count, 'living');
  // The first point is a basic sleeping bag. Better bedding carries a premium.
  const bedding = d.bedComfort.slice(0, count).reduce((sum, value) => sum + 4 + (value - 1) * 6, 0);
  const furnishings = Math.min(48, (4 * d.comfort + bedding) / count);
  const home = Math.round(furnishings - livingStandards(s));
  add(home < 0 ? 'Ready for a nicer place' : 'Furnishings', home, 'living');
  for (const n of NOOKS) if (d.nookSet.has(n.id)) add(n.name, n.comfort);
  if (residents.some((c) => c.traits.includes('jolly'))) add('Good company', 6);
  if (cold) add('Freezing ducts', -14, 'living');
  const tired = residents.filter((c) => c.energy < TIRED_MOOD_ENERGY);
  const fatigue = tired.reduce((v, c) => v + (1 - c.energy / TIRED_MOOD_ENERGY), 0);
  add('Tired', -22 * fatigue / count, tired);
  const overworked = residents.filter((c) => (c.workloadMinutes ?? 0) > SINGLE_SHIFT_MINUTES);
  const overtime = overworked.reduce((v, c) => v + c.workloadMinutes! - SINGLE_SHIFT_MINUTES, 0);
  add('Overworked', -14 * overtime / (MAX_WORKLOAD_MINUTES - SINGLE_SHIFT_MINUTES) / count, overworked);
  const relaxed = residents.reduce((v, c) => v + Math.max(0, (c.relaxedUntil ?? 0) - s.time), 0);
  add('Time to unwind', 7 * relaxed / RELAXED_MINUTES / count);
  let stressLeft = MAX_SECURITY_STRESS;
  let total = 0;
  for (const [key, m] of Object.entries(s.memories ?? {})) {
    if (m.until <= s.time) continue;
    let value = m.value;
    if (key.startsWith('security-') || key === 'arrest') {
      value = Math.max(-stressLeft, value);
      stressLeft += value;
    }
    add(m.label, value, key === 'meal' ? 'food' : undefined, m.until);
    total += value;
  }
  const adjustment = Math.abs(total) > 18 ? Math.round(Math.sign(total) * 18 - total) : 0;
  const normal = Math.max(0, Math.min(100, lines.reduce((v, l) => v + l.value, base) + adjustment));
  const target = s.missedMeals ? Math.min(s.mood, normal) : normal;
  return { lines, target, tired, overworked, beds, missingBeds, cold, wantsFurnishings: home < 0 };
}

export function hourlyMood(s: GameState) {
  for (const [key, m] of Object.entries(s.memories ?? {})) if (m.until <= s.time) delete s.memories![key];
  s.mood += (moodReport(s).target - s.mood) * 0.1;
  if (s.mood < 12) s.miserable += 1;
  else s.miserable = Math.max(0, s.miserable - 0.5);
}
