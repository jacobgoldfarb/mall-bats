import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as autopilot from '../src/dev/autopilot';
import * as create from '../src/game/create';
import * as sim from '../src/game/sim';
import type { GameState, Difficulty } from '../src/game/state';
import { assertInvariants } from './invariants';
import { seededPlayer } from './play';

const [root, difficulty, style, seedArg, limit] = process.argv.slice(2);
const seed = Number(seedArg);
const current = { create, sim, autopilot };
const load = (file: string) => import(pathToFileURL(join(root, 'src', file + '.ts')).href);
const baseline: typeof current = {
  create: await load('game/create'),
  sim: await load('game/sim'),
  autopilot: await load('dev/autopilot'),
};

function run(api: typeof current) {
  const state = api.create.newGame({ name: 'Jace' }, difficulty as Difficulty, seed);
  const play = seededPlayer(api.autopilot, style as autopilot.Playstyle, seed);
  const end = state.time + Number(limit);
  let morningCash: number | undefined;
  let firstProfitDay: number | null = null;
  const done = () => !!state.over || state.time >= end;
  function advance() {
    if (done()) return;
    const before = state.time;
    const day = state.lastDay;
    api.sim.tick(state, Math.min(5, end - before));
    if (state.time === before && !state.modals.length && !state.over) throw new Error(`Clock stuck at ${before}`);
    if (state.time >= 100 * 1440 && !state.over) throw new Error('No ending after 100 days');
    if (state.lastDay !== day) {
      if (morningCash !== undefined && state.cash > morningCash) firstProfitDay ??= state.lastDay;
      morningCash = state.cash;
    }
  }
  function result() {
    return { won: state.over?.won ?? null, cash: state.cash, arrests: state.stats.caught, inspections: state.stats.inspections,
      firstProfitDay };
  }
  return { state, done, plan: () => {
    if (!done()) play(state);
  }, advance, result };
}

function readings(s: GameState) {
  return { time: s.time, cash: s.cash, earned: s.totalEarned, objective: s.objective, food: s.food, parts: s.parts, goods: s.goods,
    crew: s.crew.length, objects: s.objects.length, mood: s.mood, suspicion: s.suspicion, arrests: s.stats.caught,
    inspections: s.stats.inspections, modal: s.modals[0]?.title ?? null, ending: s.over?.title ?? null, rng: s.rng };
}

function difference(stage: string, left: GameState, right: GameState) {
  const a = readings(left), b = readings(right);
  for (const key of Object.keys(a) as (keyof typeof a)[]) {
    if (a[key] !== b[key]) return { time: left.time, stage, field: key, baseline: a[key], current: b[key] };
  }
  return null;
}

const a = run(baseline), b = run(current);
let first = difference('start', a.state, b.state);
while (!a.done() || !b.done()) {
  a.plan();
  b.plan();
  first ??= difference('plan', a.state, b.state);
  a.advance();
  b.advance();
  assertInvariants(b.state);
  first ??= difference('tick', a.state, b.state);
}
const pair = { seed, style: style as autopilot.Playstyle, baseline: a.result(), current: b.result(), first };
export type Pair = typeof pair;
console.log(JSON.stringify(pair));
