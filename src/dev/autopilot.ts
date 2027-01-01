import { execute, offered, staffing } from '../game/commands';
// Dev-only autopilot: plays the game in a given style so you can reach realistic states fast.
// 'good' follows the same plan as scripts/bot.ts (the balance bot).
import { BUILD, BUILDS, JOB, inBuildCatalogue, upgradeBase, UPGRADES, KIOSK_LEVEL, POPUP_LEVEL, type BuildId, type JobId,
  type Rotation } from '../game/defs';
import { bedCapacity, HEAT_WANTED, jobBlocked, jobUnavailable, shiftNow } from '../game/crew';
import { FOOD_CHOICES, recruitBlocked } from '../game/events';
import { N, W, idx, inBounds } from '../game/layout';
import { FOOD_PRICE, MEAL_HOURS, canAffordFood, mealNeed, stat } from '../game/needs';
import { scheduledJob, hotTipTarget, type Shift } from '../game/orders';
import { floorExposure } from '../game/rules/familiarity';
import { nextCatch, nightRisk, watchedSpot } from '../game/security';
import { canPlace, getDerived } from '../game/world';
import { levelOf, suspicionLevel } from '../game/ops';
import { buildCost, tick } from '../game/sim';
import type { Crew, GameState } from '../game/state';
import { campaignDay, dayOf, mallHours, minuteOfDay } from '../game/time';

export type Playstyle = 'good' | 'bad' | 'chaotic';
export type OnChoice = (title: string, choice: string) => void;

export const PLAYSTYLES: { id: Playstyle; name: string; desc: string }[] = [
  { id: 'good', name: 'Good', desc: 'Plans each shift, stocks up for meals and lies low when security gets tight.' },
  { id: 'bad', name: 'Bad', desc: 'Careless: no food runs, few beds, everyone on the riskiest jobs, ignores inspections.' },
  { id: 'chaotic', name: 'Chaotic', desc: 'Random builds anywhere, random jobs every hour, random demolitions and modal picks.' },
];

// Autopilot decisions use Math.random so they don't shift the game's seeded RNG stream.
const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
const chance = (p: number) => Math.random() < p;

export const DECK_PLAN: [number, number][] = (() => {
  const plan: [number, number][] = [];
  for (let x = 8; x <= 40; x++) plan.push([x, 2], [x, 3]);
  for (let y = 4; y <= 10; y++) plan.push([12, y], [11, y]);
  plan.push([18, 4], [19, 4]);
  for (let x = 19; x <= 27; x++) plan.push([x, 5]);
  for (let y = 4; y <= 9; y++) for (const x of [32, 33, 35, 36]) plan.push([x, y]);
  plan.push([15, 4], [15, 5], [15, 6]);
  for (let y = 5; y <= 11; y++) plan.push([18, y]);
  plan.push([19, 11], [19, 12]);
  return plan;
})();

export const OBJ_PLAN: { type: BuildId; x: number; y: number; minCash: number }[] = [
  ...[10, 13, 16, 19, 22, 25, 28, 31, 34, 37, 40].map((x) => ({ type: 'foam' as BuildId, x, y: 3, minCash: 40 })),
  { type: 'sleeping_bag', x: 10, y: 2, minCash: 0 },
  { type: 'splice', x: 12, y: 2, minCash: 0 },
  { type: 'lamp', x: 11, y: 2, minCash: 0 },
  { type: 'cooler', x: 13, y: 2, minCash: 30 },
  { type: 'sleeping_bag', x: 14, y: 2, minCash: 30 },
  { type: 'crate', x: 15, y: 2, minCash: 30 },
  { type: 'hot_plate', x: 26, y: 5, minCash: 60 },
  { type: 'splice', x: 25, y: 5, minCash: 60 },
  { type: 'sleeping_bag', x: 16, y: 2, minCash: 40 },
  { type: 'splice', x: 35, y: 6, minCash: 100 },
  { type: 'tv', x: 33, y: 6, minCash: 150 },
  { type: 'fridge', x: 17, y: 2, minCash: 150 },
  { type: 'futon', x: 18, y: 2, minCash: 150 },
  { type: 'lava_lamp', x: 32, y: 6, minCash: 100 },
  { type: 'futon', x: 19, y: 2, minCash: 200 },
  { type: 'crate', x: 20, y: 2, minCash: 60 },
  { type: 'rope', x: 15, y: 6, minCash: 80 },
  { type: 'rope', x: 19, y: 12, minCash: 80 },
  { type: 'rope', x: 35, y: 8, minCash: 80 },
  { type: 'workbench', x: 36, y: 8, minCash: 250 },
  { type: 'futon', x: 32, y: 7, minCash: 150 },
  { type: 'crate', x: 35, y: 7, minCash: 60 },
  { type: 'lamp', x: 36, y: 7, minCash: 60 },
  { type: 'splice', x: 12, y: 9, minCash: 200 },
  { type: 'pc', x: 12, y: 10, minCash: 400 },
  { type: 'raccoon', x: 33, y: 8, minCash: 300 },
  { type: 'bunk', x: 21, y: 2, minCash: 300 },
  { type: 'crate', x: 22, y: 2, minCash: 60 },
  { type: 'crate', x: 23, y: 2, minCash: 60 },
  { type: 'bunk', x: 24, y: 2, minCash: 400 },
  { type: 'xmas', x: 25, y: 2, minCash: 100 },
  { type: 'heater', x: 26, y: 2, minCash: 200 },
  { type: 'battery', x: 30, y: 2, minCash: 800 },
  { type: 'heater', x: 29, y: 2, minCash: 200 },
  { type: 'workbench', x: 32, y: 8, minCash: 500 },
  { type: 'crate', x: 31, y: 2, minCash: 60 },
  { type: 'crate', x: 31, y: 3, minCash: 60 },
];

const NIGHT_JOBS: JobId[] = ['fountain', 'radiohut', 'arcade', 'pallets', 'stockroom', 'dumpster', 'lostfound', 'gary'];
const DAY_JOBS: JobId[] = ['busk', 'tinker', 'kiosk', 'popup', 'samples', 'returns'];
const RISKY_NIGHT: JobId[] = ['zalez', 'lostfound', 'arcade', 'radiohut', 'stockroom', 'fountain'];
const RISKY_DAY: JobId[] = ['returns', 'busk', 'samples'];
const ALL_JOBS: JobId[] = [...new Set([...NIGHT_JOBS, ...DAY_JOBS, ...RISKY_NIGHT, 'rig', 'listings', 'boundaries', 'rest'] as JobId[])];

/** Answer every open modal the way this playstyle would. */
export function resolveModals(s: GameState, style: Playstyle, onChoice?: OnChoice) {
  for (let guard = 0; s.modals.length && guard < 20; guard++) {
    const m = s.modals[0];
    const open = m.choices.filter((c) => !c.disabled);
    const choice = style === 'good'
      ? open.find(({ action }) => {
        if (action === 'feast' || action === 'xmasgary') return canAffordFood(s, FOOD_CHOICES[action].cost + mealNeed(s));
        return action !== 'gary_insider';
      }) ?? open[0]
      : style === 'bad'
      // takes on mouths it can't feed, leaves jailed Bats to rot, otherwise the last (usually worst) option
      ? (open.find((c) => typeof c.action !== 'string' && (c.action.type === 'recruit' || c.action.type === 'wait'))
        ?? open[open.length - 1])
      : pick(open.length ? open : m.choices);
    const selected = choice ?? m.choices[0];
    onChoice?.(m.title, selected.label);
    const error = execute(s, { type: 'resolveChoice', modalId: m.id, choice: selected.action });
    if (error) throw new Error(error);
  }
}

const STARTER_DECK = DECK_PLAN.filter(([x, y]) => x >= 10 && x <= 12 && y <= 3);
const BEDS_FIRST = [...OBJ_PLAN].sort((a, b) => Number(!!BUILD[b.type].beds) - Number(!!BUILD[a.type].beds));

// A small extension and a few purchases per visit. Keep enough for the next
// meal even if the shift earns nothing.
function furnish(s: GameState) {
  const reserve = Math.max(20, mealNeed(s) * FOOD_PRICE);
  const beds = bedCapacity(s);
  const deckBudget = s.cash - reserve - (beds < s.crew.length ? BUILD.sleeping_bag.cost : 0);
  let boards = Math.min(8, Math.floor(deckBudget / BUILD.deck.cost));
  if (s.objective === 0 && boards >= STARTER_DECK.length) {
    execute(s, { type: 'buildArea', item: 'deck', tiles: STARTER_DECK });
    boards = 0;
  }
  for (const [x, y] of DECK_PLAN) {
    if (boards <= 0 || s.modals.length) break;
    if (canPlace(s, 'deck', x, y)) continue;
    if (!execute(s, { type: 'build', item: 'deck', x, y })) boards--;
  }
  const level = levelOf(s);
  let purchases = 0;
  const needsBed = beds < s.crew.length + Number(s.ladder.length > 0);
  const furniture = needsBed ? BEDS_FIRST : OBJ_PLAN;
  for (const { type, x, y, minCash } of furniture) {
    if (purchases >= 3 || s.modals.length) break;
    const base = upgradeBase(type);
    if (base) {
      const placed = getDerived(s).objAt.get(idx(x, y));
      if (placed?.type === base.id) {
        const cost = UPGRADES[base.id]!.cash;
        if (level >= BUILD[type].level && s.cash >= reserve + Math.max(minCash, cost)
          && !execute(s, { type: 'upgrade', objectId: placed.id })) purchases++;
        continue;
      }
    }
    const def = base ?? BUILD[type];
    if (type === 'lamp' && !s.objects.some((o) => o.type === 'splice')) continue;
    if (def.level > level || !inBuildCatalogue(s, def) || (def.parts ?? 0) > s.parts) continue;
    if (s.cash < reserve + Math.max(minCash, buildCost(s, def.id, x, y)) || canPlace(s, def.id, x, y)) continue;
    if (!execute(s, { type: 'build', item: def.id, x, y })) purchases++;
  }
  if (s.modals.length) return;
  if (level >= KIOSK_LEVEL && s.cash > 1500 && !s.business.kiosk) execute(s, { type: 'leaseKiosk' });
  if (level >= POPUP_LEVEL && s.cash > 4000 && s.business.popupRoom < 0) {
    const vacant = s.rooms.findIndex((x) => x.vacant && !x.popup);
    if (vacant >= 0) execute(s, { type: 'openPopup', room: vacant });
  }
}

const DAY_BOARD: JobId[] = ['doorbuster', 'busk', 'samples', 'returns', 'kiosk', 'popup', 'tinker', 'listings', 'boundaries'];
const NIGHT_BOARD: JobId[] = [...NIGHT_JOBS, 'vending', 'score'];

// Compare the visible choices on the board. A small advantage isn't worth
// breaking a routine, but repeated Heat or a watched spot can be.
function pickJob(s: GameState, c: Crew, shift: Shift, outside: number): JobId {
  const night = shift === 'night';
  const alert = suspicionLevel(s.suspicion);
  if (c.energy < 20) return 'rest';
  if (night && (alert >= 3 || (alert >= 2 && outside >= 2))) return 'rest';
  if (night && (c.heat >= HEAT_WANTED || nextCatch(s, c) === 'arrest')) return 'rest';
  const current = scheduledJob(s, c, shift);
  const lowFood = s.food < 3 * mealNeed(s);
  let best: JobId = 'rest';
  let bestScore = 0;
  for (const job of night ? NIGHT_BOARD : DAY_BOARD) {
    if (!offered(s, shift, job) || jobUnavailable(s, c, job)) continue;
    const { staff, unavailable } = staffing(s, c, shift, job);
    if (unavailable && current !== job) continue;
    const def = JOB[job];
    const others = staff.length - Number(current === job);
    const skill = job === 'score' && s.score ? s.score.stat : def.stat;
    let score = 4 + stat(s, c, skill) + (current === job ? 2 : 0) - 3 * others;
    if (night) {
      if (watchedSpot(s, job)) score -= 4;
      if (nightRisk(s, job) === 'high') score -= alert + 1;
    } else {
      if (c.heat >= HEAT_WANTED && def.heatPerHour) continue;
      score -= 3 * floorExposure(c, job, dayOf(s.time)).tier;
    }
    if (job === hotTipTarget(s) || job === 'doorbuster') score += 3;
    switch (job) {
      case 'samples':
      case 'dumpster':
        score += lowFood ? 3 : -5;
        break;
      case 'vending':
        score += lowFood ? 1 : -2;
        break;
      case 'gary':
        score -= lowFood ? 8 : 3;
        break;
      case 'boundaries':
        score += s.mood < 40 || c.heat >= HEAT_WANTED ? 1 : -6;
        break;
      case 'kiosk':
      case 'popup':
        score += 2;
        break;
    }
    if (score > bestScore) {
      best = job;
      bestScore = score;
    }
  }
  return best;
}

function planningShift(s: GameState, hour: number): Shift | null {
  // The first game begins during closing. On holidays the mall never opens.
  if (campaignDay(s) === 0) return s.objective === 0 ? 'night' : null;
  const hours = mallHours(dayOf(s.time));
  if (!hours) return hour === 18 ? 'night' : null;
  if (hour * 60 === hours.open) return 'day';
  if (hour * 60 === hours.close) return 'night';
  return null;
}

function manageGood(s: GameState, onChoice?: OnChoice) {
  const hour = Math.floor(minuteOfDay(s.time) / 60);
  const shift = planningShift(s, hour);
  if (MEAL_HOURS.includes(hour + 1)) {
    const meal = mealNeed(s);
    if (s.food < 2 * meal && s.cash >= FOOD_PRICE) execute(s, { type: 'buyFood', quantity: Math.max(5, 3 * meal - s.food) });
  }
  if (!shift) {
    if (suspicionLevel(s.suspicion) >= 3 && shiftNow(s) === 'night'
      && s.crew.some((c) => c.layer === 0 && (c.state === 'working' || c.state === 'toWork')))
      execute(s, { type: 'callAllHome' });
    return;
  }
  furnish(s);
  if (s.modals.length) resolveModals(s, 'good', onChoice);
  const visitor = s.ladder[0];
  if (visitor && !recruitBlocked(s) && bedCapacity(s) > s.crew.length) {
    execute(s, { type: 'visit', visitorId: visitor.id });
    resolveModals(s, 'good', onChoice);
  }
  const plan = { shift, changed: 0, kept: 0 };
  let outside = 0;
  for (const c of s.crew) {
    if (c.state === 'away') continue;
    const job = pickJob(s, c, shift, outside);
    if (job === scheduledJob(s, c, shift)) plan.kept++;
    else if (!execute(s, { type: 'assignJob', crewId: c.id, shift, job })) plan.changed++;
    if (scheduledJob(s, c, shift) !== 'rest') outside++;
  }
  return plan;
}

const BAD_BUILDS: BuildId[] = ['sleeping_bag', 'splice', 'lamp', 'crate', 'splice', 'crt', 'hot_plate', 'workbench', 'arcade'];

function manageBad(s: GameState) {
  // A short strip of deck, one bed, then loud toys wherever they fit. No food runs, no inspection prep.
  for (const [x, y] of DECK_PLAN.slice(0, 24)) if (s.cash > 10) execute(s, { type: 'build', item: 'deck', x, y });
  const r = levelOf(s);
  for (const type of BAD_BUILDS) {
    if (r < BUILD[type].level || s.cash < BUILD[type].cost) continue;
    if (type !== 'splice' && s.objects.some((o) => o.type === type)) continue;
    placeAnywhere(s, type, 6);
  }
  for (const c of s.crew) {
    execute(s, { type: 'assignJob', crewId: c.id, shift: 'night', job: RISKY_NIGHT.find((j) => !jobBlocked(s, c, j)) ?? 'fountain' });
    execute(s, { type: 'assignJob', crewId: c.id, shift: 'day', job: RISKY_DAY.find((j) => !jobBlocked(s, c, j)) ?? 'busk' });
  }
  for (const v of [...s.ladder]) if (!recruitBlocked(s)) execute(s, { type: 'visit', visitorId: v.id });
}

function manageChaotic(s: GameState) {
  const r = levelOf(s);
  for (let i = 0; i < 4; i++) growDeck(s);
  const buildable = BUILDS.filter((b) => b.level <= r && inBuildCatalogue(s, b) && b.id !== 'deck');
  for (let i = 0; i < 2; i++) if (chance(0.6)) placeAnywhere(s, pick(buildable).id, 4);
  if (chance(0.06) && s.objects.length) {
    const o = pick(s.objects);
    execute(s, { type: 'demolish', x: o.x, y: o.y, layer: BUILD[o.type].floor ? 0 : 1 });
  }
  if (chance(0.3)) execute(s, { type: 'buyFood', quantity: Math.floor(Math.random() * 15) });
  for (const c of s.crew) {
    if (chance(0.5))
      execute(s, { type: 'assignJob', crewId: c.id, shift: 'night', job: pick(ALL_JOBS.filter((j) => !jobBlocked(s, c, j))) ?? 'rest' });
    if (chance(0.5))
      execute(s, { type: 'assignJob', crewId: c.id, shift: 'day', job: pick(ALL_JOBS.filter((j) => !jobBlocked(s, c, j))) ?? 'rest' });
  }
  for (const v of [...s.ladder]) if (chance(0.3)) execute(s, { type: 'visit', visitorId: v.id });
}

function deckTiles(s: GameState): number[] {
  const out: number[] = [];
  for (let i = 0; i < N; i++) if (s.deck[i]) out.push(i);
  return out;
}

function growDeck(s: GameState) {
  const tiles = deckTiles(s);
  if (!tiles.length) {
    for (const [x, y] of DECK_PLAN.slice(0, 4)) execute(s, { type: 'build', item: 'deck', x, y });
    return;
  }
  const t = pick(tiles);
  const [dx, dy] = pick([
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]);
  const x = (t % W) + dx;
  const y = Math.floor(t / W) + dy;
  if (inBounds(x, y) && !s.deck[idx(x, y)]) execute(s, { type: 'build', item: 'deck', x, y });
}

function placeAnywhere(s: GameState, type: BuildId, tries: number): boolean {
  const floor = !!BUILD[type].floor;
  const tiles = deckTiles(s);
  if (!floor && !tiles.length) return false;
  for (let i = 0; i < tries; i++) {
    const t = floor ? idx(1 + Math.floor(Math.random() * (W - 2)), 4 + Math.floor(Math.random() * 18)) : pick(tiles);
    const x = t % W;
    const y = Math.floor(t / W);
    if (execute(s, { type: 'build', item: type, x, y, rotation: pick<Rotation>([0, 1, 2, 3]) }) === null) return true;
  }
  return false;
}

/** One planning pass. Call about once per game hour. */
export function manage(s: GameState, style: Playstyle, onChoice?: OnChoice) {
  if (style === 'good') return manageGood(s, onChoice);
  if (style === 'bad') manageBad(s);
  else manageChaotic(s);
}

export interface SimResult {
  minutes: number;
  stopped?: string;
}

/**
 * Advance the sim. With a playstyle, modals are answered and the autopilot manages every hour.
 * Without one, it stops at the first modal so you can answer it yourself.
 * Yields to the browser every half day so the page stays responsive.
 */
export async function simulate(s: GameState, minutes: number, style: Playstyle | null, onProgress?: (done: number) => void,
  until?: (s: GameState) => boolean): Promise<SimResult>
{
  const start = s.time;
  const target = start + (s.pendingMinutes ?? 0) + minutes;
  let lastHour = -1;
  let sinceYield = 0;
  while (target - s.time - (s.pendingMinutes ?? 0) > 1e-9) {
    if (s.over) return { minutes: s.time - start, stopped: s.over.title };
    if (until?.(s)) break;
    if (s.modals.length) {
      if (!style) return { minutes: s.time - start, stopped: s.modals[0].title };
      resolveModals(s, style);
    }
    const hour = Math.floor(s.time / 60);
    if (style && hour !== lastHour) {
      lastHour = hour;
      manage(s, style);
      if (s.modals.length) resolveModals(s, style);
    }
    const before = s.time;
    tick(s, Math.min(5, target - s.time - (s.pendingMinutes ?? 0)));
    if (s.time === before && s.modals.length) return { minutes: s.time - start, stopped: s.modals[0].title };
    sinceYield += 5;
    if (sinceYield >= 720) {
      sinceYield = 0;
      onProgress?.((s.time - start) / minutes);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  return { minutes: s.time - start };
}
