// Dev-only autopilot: plays the game in a given style so you can reach realistic states fast.
// 'good' follows the same plan as scripts/bot.ts (the balance bot).
import { BUILD, BUILDS, KIOSK_LEVEL, POPUP_LEVEL, type BuildId, type JobId } from '../game/defs';
import { jobBlocked } from '../game/crew';
import { recruitBlocked, resolveModal, showVisitor } from '../game/events';
import { forecastInspection } from '../game/inspect';
import { N, W, idx, inBounds } from '../game/layout';
import { levelOf, rand } from '../game/ops';
import { buyFood, demolishAt, leaseKiosk, openPopup, placeObject, tick } from '../game/sim';
import type { GameState } from '../game/state';
import { dayOf, minuteOfDay } from '../game/time';
import { getDerived } from '../game/world';

export type Playstyle = 'good' | 'bad' | 'chaotic';

export const PLAYSTYLES: { id: Playstyle; name: string; desc: string }[] = [
  { id: 'good', name: 'Good', desc: 'The balance bot: quiet build, feeds the crew, rotates jobs, dodges inspections.' },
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
const DAY_JOBS: JobId[] = ['busk', 'tinker', 'kiosk', 'popup', 'samples', 'busk', 'tinker', 'returns'];
const RISKY_NIGHT: JobId[] = ['zalez', 'lostfound', 'arcade', 'radiohut', 'stockroom', 'fountain'];
const RISKY_DAY: JobId[] = ['returns', 'busk', 'samples'];
const ALL_JOBS: JobId[] = [...new Set([...NIGHT_JOBS, ...DAY_JOBS, ...RISKY_NIGHT, 'scrap', 'rig', 'listings', 'boundaries', 'rest'] as JobId[])];

/** Answer every open modal the way this playstyle would. */
export function resolveModals(s: GameState, style: Playstyle) {
  for (let guard = 0; s.modals.length && guard < 20; guard++) {
    const m = s.modals[0];
    const open = m.choices.filter((c) => !c.disabled);
    const choice =
      style === 'good'
        ? (open.find((c) => c.action !== 'gary_insider') ?? open[0])
        : style === 'bad'
          ? // takes on mouths it can't feed, leaves jailed Bats to rot, otherwise the last (usually worst) option
            (open.find((c) => c.action.startsWith('recruit:') || c.action.startsWith('wait:')) ?? open[open.length - 1])
          : pick(open.length ? open : m.choices);
    resolveModal(s, m.id, (choice ?? m.choices[0]).action);
  }
}

function reactToInspections(s: GameState) {
  const d = getDerived(s);
  for (const ins of s.inspections) {
    if (ins.state !== 'scheduled') continue;
    const inZone = (x: number, y: number) => Math.max(Math.abs(x - ins.x), Math.abs(y - ins.y)) <= ins.radius;
    if (!forecastInspection(s, ins).confiscated.length) continue;
    if (levelOf(s) >= 5 && s.cash >= 45 && !s.objects.some((o) => o.type === 'raccoon' && inZone(o.x, o.y))) {
      for (let y = ins.y - 1; y <= ins.y + 1; y++)
        for (let x = ins.x - 1; x <= ins.x + 1; x++)
          if (!s.objects.some((o) => o.type === 'raccoon' && inZone(o.x, o.y)) && s.deck[y * W + x] && !d.objAt.has(y * W + x)) placeObject(s, 'raccoon', x, y);
    }
    for (const o of forecastInspection(s, ins).confiscated) demolishAt(s, o.x, o.y);
  }
}

function manageGood(s: GameState) {
  const r = levelOf(s);
  reactToInspections(s);
  if (s.food < 8) buyFood(s, 10);
  const reserve = s.crew.length < 3 ? 60 : 20;
  for (const [x, y] of DECK_PLAN) if (s.cash > reserve) placeObject(s, 'deck', x, y);
  const threatened = new Set(s.inspections.filter((i) => i.state === 'scheduled').flatMap((i) => OBJ_PLAN.filter((o) => Math.max(Math.abs(o.x - i.x), Math.abs(o.y - i.y)) <= i.radius)));
  for (const o of OBJ_PLAN) {
    if (threatened.has(o) || r < BUILD[o.type].level || s.cash < o.minCash + reserve) continue;
    if (s.objects.some((p) => p.x === o.x && p.y === o.y)) continue;
    placeObject(s, o.type, o.x, o.y);
  }
  if (r >= KIOSK_LEVEL && s.cash > 1500 && !s.business.kiosk) leaseKiosk(s);
  if (r >= POPUP_LEVEL && s.cash > 4000 && s.business.popupRoom < 0) {
    const vacant = s.rooms.findIndex((x) => x.vacant && !x.popup);
    if (vacant >= 0) openPopup(s, vacant);
  }
  const rotation = Math.floor(dayOf(s.time) / 4);
  s.crew.forEach((c, i) => {
    const open = (jobs: JobId[]) => jobs.filter((j) => !jobBlocked(s, c, j));
    const nights = open(NIGHT_JOBS);
    const days = open(DAY_JOBS);
    const night = nights[(i + rotation) % nights.length] ?? 'rest';
    const day = days[(i + rotation) % days.length] ?? 'rest';
    const lyingLow = s.suspicion > 45 && i >= 2;
    const m = minuteOfDay(s.time);
    c.nightJob = lyingLow || (c.energy < 25 && m < 20 * 60 && m > 8 * 60) ? 'rest' : night;
    c.dayJob = c.energy < 35 || c.heat > 70 ? 'rest' : day;
  });
  for (const v of [...s.ladder]) if (!recruitBlocked(s)) showVisitor(s, v);
}

const BAD_BUILDS: BuildId[] = ['sleeping_bag', 'splice', 'lamp', 'crate', 'splice', 'tv', 'hot_plate', 'workbench', 'arcade'];

function manageBad(s: GameState) {
  // A short strip of deck, one bed, then loud toys wherever they fit. No food runs, no inspection prep.
  for (const [x, y] of DECK_PLAN.slice(0, 24)) if (s.cash > 10) placeObject(s, 'deck', x, y);
  const r = levelOf(s);
  for (const type of BAD_BUILDS) {
    if (r < BUILD[type].level || s.cash < BUILD[type].cost) continue;
    if (type !== 'splice' && s.objects.some((o) => o.type === type)) continue;
    placeAnywhere(s, type, 6);
  }
  for (const v of [...s.ladder]) if (!recruitBlocked(s)) showVisitor(s, v);
  for (const c of s.crew) {
    c.nightJob = RISKY_NIGHT.find((j) => !jobBlocked(s, c, j)) ?? 'fountain';
    c.dayJob = RISKY_DAY.find((j) => !jobBlocked(s, c, j)) ?? 'busk';
  }
}

function manageChaotic(s: GameState) {
  const r = levelOf(s);
  for (let i = 0; i < 4; i++) growDeck(s);
  const buildable = BUILDS.filter((b) => b.level <= r && !b.gift && b.id !== 'deck');
  for (let i = 0; i < 2; i++) if (chance(0.6)) placeAnywhere(s, pick(buildable).id, 4);
  if (chance(0.06) && s.objects.length) {
    const o = pick(s.objects);
    demolishAt(s, o.x, o.y, BUILD[o.type].floor ? 0 : 1);
  }
  if (chance(0.3)) buyFood(s, Math.floor(Math.random() * 15));
  if (chance(0.2)) reactToInspections(s);
  for (const c of s.crew) {
    if (chance(0.5)) c.nightJob = pick(ALL_JOBS.filter((j) => !jobBlocked(s, c, j))) ?? 'rest';
    if (chance(0.5)) c.dayJob = pick(ALL_JOBS.filter((j) => !jobBlocked(s, c, j))) ?? 'rest';
  }
  for (const v of [...s.ladder]) if (chance(0.3)) showVisitor(s, v);
}

function deckTiles(s: GameState): number[] {
  const out: number[] = [];
  for (let i = 0; i < N; i++) if (s.deck[i]) out.push(i);
  return out;
}

function growDeck(s: GameState) {
  const tiles = deckTiles(s);
  if (!tiles.length) {
    for (const [x, y] of DECK_PLAN.slice(0, 4)) placeObject(s, 'deck', x, y);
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
  if (inBounds(x, y) && !s.deck[idx(x, y)]) placeObject(s, 'deck', x, y);
}

function placeAnywhere(s: GameState, type: BuildId, tries: number): boolean {
  const floor = !!BUILD[type].floor;
  const tiles = deckTiles(s);
  if (!floor && !tiles.length) return false;
  for (let i = 0; i < tries; i++) {
    const t = floor ? idx(1 + Math.floor(Math.random() * (W - 2)), 4 + Math.floor(Math.random() * 18)) : pick(tiles);
    const x = t % W;
    const y = Math.floor(t / W);
    if (placeObject(s, type, x, y, chance(0.5)) === null) return true;
  }
  return false;
}

/** One planning pass. Call about once per game hour. */
export function manage(s: GameState, style: Playstyle) {
  if (style === 'good') manageGood(s);
  else if (style === 'bad') manageBad(s);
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
export async function simulate(s: GameState, minutes: number, style: Playstyle | null, onProgress?: (done: number) => void, until?: (s: GameState) => boolean): Promise<SimResult> {
  const start = s.time;
  let lastHour = -1;
  let sinceYield = 0;
  while (s.time - start < minutes) {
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
    tick(s, Math.min(5, minutes - (s.time - start)));
    if (s.time === before && s.modals.length) return { minutes: s.time - start, stopped: s.modals[0].title };
    sinceYield += 5;
    if (sinceYield >= 720) {
      sinceYield = 0;
      onProgress?.((s.time - start) / minutes);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  s.rng = rand.state;
  return { minutes: s.time - start };
}
