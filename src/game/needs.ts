import { log } from './ops';
import type { Candidate, Crew, GameState } from './state';
import { dayOf, isCold } from './time';
import { NOOKS } from './defs';
import { getDerived, type Derived } from './world';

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

type StatId = 'stealth' | 'charm' | 'handy';
const STAT_IDS: StatId[] = ['stealth', 'charm', 'handy'];

export const bestStat = (c: Crew): StatId => STAT_IDS.reduce((best, k) => (c[k] > c[best] ? k : best));

export function moodStatBonus(s: GameState, c: Crew, k: StatId): number {
  if (s.mood < LOW_MOOD) return -1;
  if (s.mood < GREAT_MOOD) return 0;
  return getDerived(s).hasThrone || k === bestStat(c) ? 1 : 0;
}

export const stat = (s: GameState, c: Crew, k: StatId) => Math.max(1, Math.min(5, c[k] + moodStatBonus(s, c, k)));

export const TIRED_MOOD_ENERGY = 20;

const present = (s: GameState) => s.crew.filter((c) => c.state !== 'away');
const portions = (c: Pick<Candidate, 'traits'>) => (c.traits.includes('glutton') ? 1.5 : 1);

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

export function serveMeal(s: GameState) {
  const need = mealNeed(s);
  if (!need) return;
  const fromStash = Math.min(need, s.food);
  const bought = Math.min(need - fromStash, Math.floor(s.cash / MEALTIME_PRICE));
  s.food -= fromStash;
  s.cash -= bought * MEALTIME_PRICE;
  const eaten = fromStash + bought;
  const d = getDerived(s);
  const plate = d.hotPlates.find((o) => d.nookOf.get(o.id) === 'kitchen') ?? d.hotPlates[0];
  const before = s.mood;
  if (eaten < need) {
    const loss = Math.round((s.missedMeals && s.lastMeal?.eaten === 0 ? 40 : 30) * (need - eaten) / need);
    s.missedMeals++;
    if (s.memories) delete s.memories.meal;
    addMood(s, -loss);
    log(s, `Only ${eaten}/${need} portions. The crew went hungry. −${Math.round(before - s.mood)} Mood.`, 'bad');
  } else {
    s.missedMeals = 0;
    if (plate) {
      plate.usedUntil = s.time + 30;
      remember(s, 'meal', 'Hot meals', d.nookOf.get(plate.id) === 'kitchen' ? 6 : 4, 0.5);
    }
    if (bought)
      log(s, `The stash ran short, so someone grabbed ${bought} burger${bought === 1 ? '' : 's'} at A&W for $${bought * MEALTIME_PRICE}.`,
        'warn');
  }
  s.lastMeal = { time: s.time, need, eaten, loss: Math.round(before - s.mood) };
  if (fromStash < need) freeFoodTip(s);
  for (const c of present(s)) {
    if (c.layer !== 1 || (c.state !== 'idle' && c.state !== 'leisure')) continue;
    c.state = 'eating';
    c.timer = 20;
    c.useObj = -1;
    c.thought = eaten < need ? 'Still hungry' : plate ? 'Ramen night' : 'Eating cold leftovers';
  }
}

// The first time the stash runs dry, whoever is best at talking to people remembers where food is free.
function freeFoodTip(s: GameState) {
  if (s.flags.foodTip || s.crew.some((c) => c.dayJob === 'samples' || c.nightJob === 'dumpster')) return;
  s.flags.foodTip = 1;
  const others = present(s).filter((c) => c !== s.crew[0]);
  const who = others.sort((a, b) => b.charm - a.charm)[0];
  const tip = 'Tan Tan Wok gives away chicken on toothpicks, and the food court dumps its leftovers on the dock every night.';
  log(s, who ? `${who.name} pointed out that ${tip}` : `You remembered that ${tip}`, 'info');
}

// Count each pair once. The shared mood bonus stays small even with a full crew.
type Roommate = Pick<Candidate, 'name' | 'traits'>;
export function roommateEffect(a: Roommate, b: Roommate) {
  const pair = (t: typeof a.traits[number], u: typeof a.traits[number]) =>
    (a.traits.includes(t) && b.traits.includes(u)) || (b.traits.includes(t) && a.traits.includes(u));
  if (pair('lightsleeper', 'snorer') || pair('lightsleeper', 'loud')) return { mood: -2, text: 'too noisy for a light sleeper' };
  if (pair('nightowl', 'earlybird')) return { mood: -2, text: 'opposite sleep schedules' };
  if (pair('gearhead', 'returnspro')) return { mood: 2, text: 'fixing returns together' };
  if (pair('quick', 'quick')) return { mood: 2, text: 'race each other to the hatch' };
  if (pair('nightowl', 'nightowl')) return { mood: 2, text: 'late-night company' };
  if (pair('performer', 'salesman')) return { mood: 2, text: 'rehearse sales pitches together' };
}

export function roommateMood(crew: Roommate[]) {
  let total = 0;
  for (let i = 1; i < crew.length; i++) for (let j = 0; j < i; j++) total += roommateEffect(crew[i], crew[j])?.mood ?? 0;
  return Math.max(-6, Math.min(6, total));
}

export function moodReport(s: GameState, d: Derived = getDerived(s), guest?: Candidate) {
  const crew = present(s);
  const residents = guest ? [...crew, guest] : crew;
  const count = Math.max(1, residents.length);
  const beds = d.beds.reduce((a, b) => a + b.slots, 0);
  const cold = isCold(dayOf(s.time)) && ![...d.objAt.values()].some((o) => o.type === 'heater' && o.powered);
  const lines: { label: string; value: number; until?: number }[] = [];
  const add = (label: string, value: number, until?: number) => {
    if (Math.round(value)) lines.push({ label, value: Math.round(value), until });
  };
  const base = 39;
  add(beds >= count ? 'A bed for everyone' : `${count - beds} without a bed`, beds >= count ? 7 : -16 * (count - beds) / count);
  const bedding = d.bedComfort.slice(0, count).reduce((sum, value) => sum + value, 0);
  add('Furnishings', Math.min(26, 3.5 * (d.comfort + bedding) / count));
  for (const n of NOOKS) if (d.nookSet.has(n.id)) add(n.name, n.comfort);
  add('Roommates', roommateMood(residents));
  if (residents.some((c) => c.traits.includes('jolly'))) add('Good company', 6);
  if (cold) add('Freezing ducts', -14);
  const tired = crew.filter((c) => c.energy < TIRED_MOOD_ENERGY);
  const fatigue = tired.reduce((v, c) => v + (1 - c.energy / TIRED_MOOD_ENERGY), 0);
  add('Tired crew', -22 * fatigue / count);
  const memories = Object.values(s.memories ?? {}).filter((m) => m.until > s.time);
  const total = memories.reduce((v, m) => v + m.value, 0);
  for (const m of memories) add(m.label, m.value, m.until);
  const adjustment = Math.abs(total) > 18 ? Math.round(Math.sign(total) * 18 - total) : 0;
  const normal = Math.max(0, Math.min(100, lines.reduce((v, l) => v + l.value, base) + adjustment));
  const target = s.missedMeals ? Math.min(s.mood, normal) : normal;
  return { lines, target, tired };
}

export const moodTarget = (s: GameState) => moodReport(s).target;

export function hourlyMood(s: GameState) {
  for (const [key, m] of Object.entries(s.memories ?? {})) if (m.until <= s.time) delete s.memories![key];
  s.mood += (moodTarget(s) - s.mood) * 0.1;
  if (s.mood < 12) s.miserable += 1;
  else s.miserable = Math.max(0, s.miserable - 0.5);
}
