import { traceCrew, type CrewDecision } from '../src/game/trace';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { newGame } from '../src/game/create';
import { deserializeGame, serializeGame } from '../src/game/serialization';
import { scheduleInspection } from '../src/game/inspect';
import { LAYOUT, idx } from '../src/game/layout';
import { replay, type Input } from '../src/game/replay';
import { kingdomTrial, daleTrial, scannerTrial } from '../src/dev/kingdom';
import type { GameState } from '../src/game/state';

const { positionals, values } = parseArgs({ allowPositionals: true, options: {
  seed: { type: 'string' },
  minutes: { type: 'string' },
  load: { type: 'string' },
  save: { type: 'string' },
  inputs: { type: 'string' },
  json: { type: 'boolean' },
  trace: { type: 'string' },
} });
const name = positionals[0] ?? 'opening';
const seed = Number(values.seed ?? 7);

function initial() {
  if (values.load) {
    if (positionals.length || values.seed) throw new Error('Use --load alone to choose the starting state');
    const saved = deserializeGame(readFileSync(values.load, 'utf8'));
    if (!saved) throw new Error('Invalid save');
    return saved;
  }
  if (!Number.isSafeInteger(seed)) throw new Error('Expected an integer seed');
  if (name === 'opening' || name === 'inspection') {
    const s = newGame({ name: 'Jace' }, 'normal', seed);
    replay(s, [{ type: 'resolveChoice', modalId: s.modals[0].id, choice: 'ok' }]);
    if (name === 'inspection') {
      replay(s, [{ type: 'build', item: 'deck', x: 10, y: 3 }, { type: 'build', item: 'sleeping_bag', x: 10, y: 3 }]);
      const visit = scheduleInspection(s, LAYOUT.roomAt[idx(10, 3)], 'complaint', 'Noise', { x: 10, y: 3 })!;
      visit.at = s.time + 1;
    }
    return s;
  }
  if (values.seed) throw new Error('December previews use their own seed');
  switch (name) {
    case 'kingdom':
      return kingdomTrial();
    case 'dale':
      return daleTrial();
    case 'scanner':
      return scannerTrial();
    default:
      throw new Error('Choose opening, inspection, kingdom, dale or scanner');
  }
}

function summary(s: GameState) {
  const { seed, time, pendingMinutes, cash, food, parts, goods, suspicion, mood, stats, over } = s;
  return { seed, time, pendingMinutes, cash, food, parts, goods, suspicion, mood, stats, over,
    crew: s.crew.map(({ id, name, state, dayJob, nightJob, energy }) => ({ id, name, state, dayJob, nightJob, energy })),
    inspections: s.inspections, decision: s.modals[0] };
}

const state = initial();
const before = summary(structuredClone(state));
const start = state.nextId;
const inputs: Input[] = values.inputs ? JSON.parse(readFileSync(values.inputs, 'utf8')) : [];
if (!Array.isArray(inputs)) throw new Error('Expected an array of commands and advances');
if (values.minutes) inputs.push({ type: 'advance', minutes: Number(values.minutes) });
const trace: CrewDecision[] | undefined = values.trace === undefined ? undefined : [];
if (trace) {
  const filter = values.trace!.toLowerCase();
  traceCrew(state, (e) => {
    if (filter === 'all' || String(e.crewId) === filter || e.name.toLowerCase() === filter) trace.push(e);
  });
}
replay(state, inputs);
const after = summary(state);
if (values.save) writeFileSync(values.save, serializeGame(state));
const events = state.log.filter((l) => l.id >= start);
if (values.json) console.log(JSON.stringify({ before, inputs, events, after, trace }));
else {
  for (const e of events) console.log(e.t, e.text);
  for (const d of trace ?? [])
    console.log(d.time, d.name, d.assigned, d.from, '->', d.to, d.blocked ?? '', d.thought, d.retryAt ? 'retry at ' + d.retryAt : '');
  console.log(after);
}
