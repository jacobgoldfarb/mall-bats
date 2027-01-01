// Dev-only state manipulation. No DOM here, so these can also be driven headless (bun) or from the console.
import { ARCHETYPES, BUILD, inBuildCatalogue, upgradeBase, levelInfo, MAX_LEVEL, type BuildId, type Stat } from '../game/defs';
import { addCrew, callOff, crewCaught, crewLeaves, makeCandidate, startFlee, updateCrew } from '../game/crew';
import { newGame } from '../game/create';
import { devEvents, offerCandidate } from '../game/events';
import { forceHijinx } from '../game/hijinx';
import { scheduleNear } from '../game/inspect';
import { LAYOUT } from '../game/layout';
import { OBJECTIVES } from '../game/objectives';
import { auctionBid, earn, updateCameras } from '../game/ops';
import { placeObject } from '../game/sim';
import type { Crew, Difficulty, GameState, InspectionKind } from '../game/state';
import { START_DATE, START_MONTH, START_YEAR, dayOf, minuteOfDay, phaseAt, type Phase } from '../game/time';
import { markDirty } from '../game/world';
import { DECK_PLAN, OBJ_PLAN, simulate, type Playstyle } from './autopilot';

// ---------- resources & meters ----------

export type Resource = 'cash' | 'food' | 'parts' | 'goods' | 'mood' | 'suspicion' | 'mallHealth' | 'miserable' | 'missedMeals';

export function setResource(s: GameState, key: Resource, value: number) {
  const clamp = (lo: number, hi: number) => Math.max(lo, Math.min(hi, value));
  if (key === 'suspicion') {
    s.suspicion = clamp(0, 100);
    updateCameras(s);
  } else if (key === 'mood') s.mood = clamp(0, 100);
  else if (key === 'mallHealth') s.mallHealth = clamp(0.1, 1);
  else s[key] = Math.max(0, Math.round(value));
}

export function setLevel(s: GameState, level: number) {
  const n = Math.max(1, Math.min(MAX_LEVEL, level));
  const target = levelInfo(s, n).earned;
  if (target > s.totalEarned) {
    // earn() is what fires the level-up log + banner; give the cash back so only the level moves.
    const { cash, todayIncome } = s;
    earn(s, target - s.totalEarned);
    s.cash = cash;
    s.todayIncome = todayIncome;
  } else {
    s.totalEarned = target;
    s.level = n;
  }
}

export function completeObjectives(s: GameState) {
  s.objective = OBJECTIVES.length;
  s.flags.firstHaul = 1;
  s.flags.auctionKnown = 1;
}

export const STAMPS: { name: string; desc: string; apply: (s: GameState) => void }[] = [
  { name: 'Rich', desc: '$50k cash', apply: (s) => (s.cash = 50000) },
  { name: 'Broke', desc: '$0, no stock', apply: (s) => Object.assign(s, { cash: 0, food: 0, parts: 0, goods: 0 }) },
  { name: 'Stocked', desc: 'Food, parts, goods to the brim', apply: (s) => Object.assign(s, { food: 60, parts: 150, goods: 80 }) },
  { name: 'Thriving', desc: 'Happy, rested, cool', apply: (s) => thriving(s) },
  { name: 'Miserable', desc: 'Starving, exhausted, hot', apply: (s) => miserable(s) },
];

function thriving(s: GameState) {
  Object.assign(s, { mood: 90, missedMeals: 0, miserable: 0 });
  setResource(s, 'suspicion', 0);
  for (const c of s.crew) Object.assign(c, { energy: 100, heat: 0 });
}

function miserable(s: GameState) {
  Object.assign(s, { food: 0, mood: 12, missedMeals: 3, miserable: 14 });
  for (const c of s.crew) Object.assign(c, { energy: 12, heat: 70 });
}

// ---------- time ----------

/** Game day index for a calendar date in the 2004 season (month is 1-based). */
export const dayFor = (month: number, date: number) =>
  Math.round((new Date(START_YEAR, month - 1, date).getTime() - new Date(START_YEAR, START_MONTH, START_DATE).getTime()) / 86400000);

function homeBat(c: Crew) {
  if (c.state === 'away') return;
  Object.assign(c, { layer: 1, x: LAYOUT.hatch.x + 0.5, y: LAYOUT.hatch.y + 0.5, path: [], pathI: 0, goal: -1, state: 'idle', timer: 0,
    useObj: -1, hiding: false, detect: 0, climb: 0, moving: false, thought: 'At the hatch' });
  delete c.resumeThought;
  delete c.bubble;
}

export function homeAll(s: GameState) {
  s.crew.forEach(homeBat);
}

/**
 * Jump instantly to a game time. Skipped scripted events don't fire, except store closures,
 * which are replayed so the mall and the developer bid look right for the date.
 */
export function warpTo(s: GameState, t: number) {
  const toDay = dayOf(t);
  const skipped = toDay - dayOf(s.time);
  for (const e of devEvents.scripted(s)) {
    const passed = e.day < toDay || (e.day === toDay && e.hour * 60 <= minuteOfDay(t));
    if (!passed || s.flags[`ev_${e.key}`]) continue;
    if (e.key.startsWith('close')) devEvents.fireScripted(s, e.key);
    else s.flags[`ev_${e.key}`] = 1;
    if (e.key === 'auction') s.flags.auctionKnown = 1;
  }
  if (skipped > 0) s.mallHealth = Math.max(0.1, s.mallHealth - 0.0035 * skipped);
  s.inspections = s.inspections.filter((i) => i.state !== 'scheduled' || i.at >= t);
  s.npcs = s.npcs.filter((n) => n.kind !== 'shopper' && n.kind !== 'clerk');
  homeAll(s);
  s.pendingMinutes = 0;
  s.time = t;
  s.lastDay = dayOf(t - 360) - 1; // newDay() runs on the next tick: pools refill, the day gets planned
  markDirty(s);
}

export const warpToDay = (s: GameState, day: number, hour = 22) => warpTo(s, day * 1440 + hour * 60);

/** Simulate forward to the next start of a phase (not instant: the world actually runs). */
export function skipToPhase(s: GameState, phase: Phase, style: Playstyle | null) {
  let left = phaseAt(s.time) !== phase;
  return simulate(s, 2 * 1440, style, undefined, (x) => {
    if (phaseAt(x.time) !== phase) left = true;
    return left && phaseAt(x.time) === phase;
  });
}

export const DATES: { name: string; day: number; hour: number }[] = [
  { name: 'Halloween', day: dayFor(10, 31), hour: 10 },
  { name: 'First cold', day: dayFor(11, 20), hour: 22 },
  { name: 'Black Friday', day: dayFor(11, 26), hour: 4 },
  { name: 'Christmas Eve', day: dayFor(12, 24), hour: 8 },
  { name: 'Boxing Day', day: dayFor(12, 26), hour: 7 },
  { name: 'Auction day', day: dayFor(12, 31), hour: 11 },
];

// ---------- crew ----------

export const ARCHETYPE_IDS = ARCHETYPES.map((a) => a.id);

export function addBat(s: GameState, archetype?: string) {
  return addCrew(s, makeCandidate(s, archetype || undefined));
}

export function removeBat(s: GameState, id: number) {
  const c = s.crew.find((x) => x.id === id);
  if (c) crewLeaves(s, c, 'Removed with dev tools.');
}

type BatStat = 'heat' | 'energy' | 'detect' | Stat;

export function setBatStat(c: Crew, key: BatStat, value: number) {
  if (!Number.isFinite(value)) return;
  if (key === 'detect') c.detect = Math.max(0, Math.min(1, value));
  else if (key === 'heat' || key === 'energy') c[key] = Math.max(0, Math.min(100, value));
  else c[key] = Math.max(1, Math.min(5, Math.round(value)));
}

export type BatAction = 'home' | 'recall' | 'flee' | 'caught' | 'release';

export function setBatState(s: GameState, c: Crew, action: BatAction) {
  if (action === 'release') {
    if (c.state !== 'away') return 'Already free';
    if (c.awayUntil === Infinity) return 'Resolve the bail decision first';
    c.awayUntil = s.time;
    updateCrew(s, c, 0);
    return;
  }
  if (c.state === 'away') return 'Release this Bat first';
  switch (action) {
    case 'home':
      return homeBat(c);
    case 'recall':
      return callOff(s, c);
    case 'flee':
      if (c.layer !== 0) return 'Already upstairs';
      return startFlee(s, c);
    case 'caught':
      return crewCaught(s, c, 'Gary');
  }
}

export function setAllCrew(s: GameState, patch: { energy?: number; heat?: number }) {
  for (const c of s.crew) Object.assign(c, patch);
}

export function releaseAll(s: GameState) {
  for (const c of s.crew) if (c.state === 'away') c.awayUntil = s.time;
}

// ---------- situations ----------

export const INSPECTION_KINDS: InspectionKind[] = ['complaint', 'power', 'pest', 'fire', 'sweep'];

/** Schedule an inspection over the home. `now` makes the inspector start walking immediately. */
export function triggerInspection(s: GameState, kind: InspectionKind, now: boolean) {
  const before = new Set(s.inspections.map((i) => i.id));
  for (let k = 0; k < 15 && s.inspections.every((i) => before.has(i.id)); k++) scheduleNear(s, kind, 'Sent by dev tools.', 1);
  const ins = s.inspections.find((i) => !before.has(i.id));
  if (ins && now) ins.at = s.time;
  return ins ?? null;
}

export const closableStores = (s: GameState) =>
  LAYOUT.rooms.map((r, i) => ({ id: r.id, name: r.name, i })).filter((r) => LAYOUT.rooms[r.i].closable && !s.rooms[r.i].vacant);

export const SITUATIONS: { name: string; desc: string; run: (s: GameState) => string | void }[] = [
  {
    name: 'Bat caught',
    desc: 'A Bat gets arrested: the bail modal',
    run: (s) => {
      const c = s.crew.find((x) => x.layer === 0 && x.state !== 'away') ?? s.crew.find((x) => x.state !== 'away');
      if (!c) return 'No Bat to catch';
      crewCaught(s, c, 'Gary');
    },
  },
  { name: 'Visitor at ladder', desc: 'A recruit shows up',
    run: (s) => offerCandidate(s, makeCandidate(s), 'Someone is waiting at the bottom of your ladder. (dev tools)') },
  { name: 'Starving', desc: 'No food, 2 missed meals', run: (s) => void Object.assign(s, { food: 0, missedMeals: 2 }) },
  { name: 'About to quit', desc: 'Misery one day from someone leaving', run: (s) => void Object.assign(s, { miserable: 17, mood: 8 }) },
  {
    name: 'Dana closing in',
    desc: 'Hottest Bat at 96 Heat',
    run: (s) => {
      const c = [...s.crew].filter((x) => x.state !== 'away').sort((a, b) => b.heat - a.heat)[0];
      if (!c) return 'No Bat';
      c.heat = 96;
    },
  },
  { name: 'Edge of eviction', desc: 'Suspicion 97', run: (s) => setResource(s, 'suspicion', 97) },
  { name: "Gary's friend", desc: 'Gary affinity 100: his offer arrives next morning', run: (s) => void (s.gary.affinity = 100) },
  { name: 'Auction: win', desc: 'Auction morning, cash = bid + $1.5k', run: (s) => auctionSetup(s, 1500) },
  { name: 'Auction: lose', desc: 'Auction morning, cash = bid − $1.5k', run: (s) => auctionSetup(s, -1500) },
];

function auctionSetup(s: GameState, margin: number) {
  warpToDay(s, dayFor(12, 31), 11);
  completeObjectives(s);
  s.cash = Math.max(0, auctionBid(s) + margin);
}

export const fireScripted = (s: GameState, key: string) => devEvents.fireScripted(s, key);
export const fireRandom = (s: GameState, key: string) => devEvents.fireRandom(s, key, Math.floor(minuteOfDay(s.time) / 60));
export const fireHijinx = (s: GameState, key: string) => forceHijinx(s, key);

// ---------- scenarios ----------

export type StageId = 'fresh' | 'early' | 'mid' | 'late' | 'endgame';

// Instant stages start at 11 PM so the mall is always closed and Gary is on his rounds.
export const STAGES: { id: StageId; name: string; desc: string; day: number; hour: number; level: number; crew: number; cash: number;
  decks: number }[] = [
    { id: 'fresh', name: 'Fresh', desc: 'Night one, intro skipped', day: 0, hour: 21, level: 1, crew: 1, cash: 110, decks: 0 },
    { id: 'early', name: 'Early', desc: 'Day 5 · Lv 2 · 2 Bats', day: 5, hour: 23, level: 2, crew: 2, cash: 180, decks: 40 },
    { id: 'mid', name: 'Mid', desc: 'Day 30 (Halloween) · Lv 5 · 4 Bats', day: 30, hour: 23, level: 5, crew: 4, cash: 1400, decks: 90 },
    { id: 'late', name: 'Late', desc: 'Day 60 (Holiday rush) · Lv 8 · 6 Bats', day: 60, hour: 23, level: 8, crew: 6, cash: 6000,
      decks: Infinity },
    { id: 'endgame', name: 'Endgame', desc: 'Dec 30 · Lv 10 · 6 Bats', day: dayFor(12, 30), hour: 23, level: 10, crew: 6, cash: 20000,
      decks: Infinity },
  ];

export interface ScenarioOptions {
  stage: StageId;
  difficulty: Difficulty;
  /** 'instant' fakes the build-out; 'simulate' actually plays every day with the playstyle. */
  mode: 'instant' | 'simulate';
  style: Playstyle;
  seed?: number;
  name?: string;
}

function freePlace(s: GameState, type: BuildId, x: number, y: number) {
  const { cash, parts } = s;
  s.cash = 1e9;
  s.parts = 1e6;
  placeObject(s, type, x, y);
  s.cash = cash;
  s.parts = parts;
}

export async function buildScenario(o: ScenarioOptions, onProgress?: (p: number) => void): Promise<{ state: GameState; stopped?: string }> {
  const stage = STAGES.find((x) => x.id === o.stage)!;
  const s = newGame({ name: o.name ?? 'Dev', sprite: 'char.crew.drifter' }, o.difficulty, o.seed);
  s.modals = [];
  if (o.stage === 'fresh') return { state: s };

  const time = stage.day * 1440 + stage.hour * 60;
  if (o.mode === 'simulate') {
    const r = await simulate(s, time - s.time, o.style, onProgress);
    return { state: s, stopped: r.stopped };
  }

  setLevel(s, stage.level);
  for (const [x, y] of DECK_PLAN.slice(0, stage.decks)) freePlace(s, 'deck', x, y);
  for (const p of OBJ_PLAN) {
    const item = BUILD[p.type];
    if (item.level <= stage.level && inBuildCatalogue({ time }, upgradeBase(item.id) ?? item)) freePlace(s, p.type, p.x, p.y);
  }
  while (s.crew.length < stage.crew) addBat(s);
  completeObjectives(s);
  warpToDay(s, stage.day, stage.hour);
  Object.assign(s, { cash: stage.cash, food: 30, parts: 40, goods: 15, mood: 65 });
  s.log = [];
  s.modals = [];
  return { state: s };
}
