import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newGame } from '../src/game/create';
import { execute, preview, type Command } from '../src/game/commands';
import { tick } from '../src/game/sim';
import { runtime } from '../src/game/engine/runtime';
import { replay, type Input } from '../src/game/replay';
import { serializeGame, deserializeGame, forkGame } from '../src/game/serialization';
import { getDerived } from '../src/game/world';
import { idx } from '../src/game/layout';
import { crewCaught, updateCrew } from '../src/game/crew';
import { addCrew, makeCandidate } from '../src/game/recruit';
import { kingdomTrial } from '../src/dev/kingdom';

function checkImports() {
  const game = fileURLToPath(new URL('../src/game/', import.meta.url));
  for (const file of readdirSync(game, { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.ts')) continue;
    const path = join(game, file);
    const source = readFileSync(path, 'utf8');
    for (const [, spec] of source.matchAll(
      /(?:^(?:import|export)\s+(?:type\s+)?(?:[^;'"]+?\s+from\s+)?|\bimport\(\s*)['"]([^'"]+)['"]/gm,
    )) {
      assert(spec.startsWith('.') && resolve(path, '..', spec).startsWith(game), `${file} imports ${spec} outside the simulation`);
    }
    assert.doesNotMatch(source, /\b(?:window|document|localStorage|sessionStorage)\s*\./, file);
  }
}

function opening(seed = 7) {
  const s = newGame({ name: 'Ada' }, 'normal', seed);
  assert.equal(execute(s, { type: 'resolveChoice', modalId: s.modals[0].id, choice: 'ok' }), null);
  return s;
}

function checkRefundRank() {
  const a = opening();
  Object.assign(a, { time: 750, totalEarned: 4000, goods: 10 });
  Object.assign(a.crew[0], { dayJob: 'returns', state: 'working', layer: 0, activeJob: 'returns', workTimer: 0.1, charm: 1 });
  const b = forkGame(a);
  b.crew[0].xp.charm = 680;
  for (const s of [a, b]) updateCrew(s, s.crew[0], 0.5);
  assert.equal(a.crew[0].charm, 1);
  assert.equal(b.crew[0].charm, 2);
  assert(a.crew[0].earned > 0);
  assert.equal(b.crew[0].earned, a.crew[0].earned, 'a level earned on this return affects the next refund');
}

export function checkArchitecture() {
  checkRefundRank();
  checkImports();
  const solo = opening();
  tick(solo, 120);
  const a = opening(), b = opening(8);
  for (let i = 0; i < 480; i++) {
    tick(a, 0.25);
    tick(b, 0.25);
  }
  assert.deepEqual(a, solo, 'interleaving games and splitting steps preserves state');
  assert.deepEqual(runtime(a).crewDanger, runtime(solo).crewDanger);
  assert.notEqual(runtime(a).sfxQueue, runtime(b).sfxQueue);
  const frames = opening();
  for (let i = 0; i < 1440; i++) tick(frames, 5 / 60);
  assert.deepEqual(frames, solo, '60 Hz agrees with headless time');

  const s = opening();
  const cached = getDerived(s);
  const build: Command = { type: 'build', item: 'deck', x: 10, y: 3 };
  const before = serializeGame(s);
  const result = preview(s, build);
  assert.equal(result.error, null);
  assert.equal(serializeGame(s), before);
  assert.equal(getDerived(s), cached);
  assert.equal(execute(s, build), null);
  assert.deepEqual(s, result.state);
  assert.notEqual(getDerived(s), cached);
  assert.equal(s.deck[idx(10, 3)], 1);
  const inputs: Input[] = [
    build,
    { type: 'assignJob', crewId: s.crew[0].id, shift: 'night', job: 'fountain' },
    { type: 'advance', minutes: 42.25 },
  ];
  const one = replay(opening(), inputs);
  const two = replay(opening(), JSON.parse(JSON.stringify(inputs)));
  assert.deepEqual(one, two);
  assert.throws(() => replay(s, [build]), /Input 0/);

  const crew = opening();
  for (let i = 0; i < 2; i++) addCrew(crew, makeCandidate(crew));
  for (const c of crew.crew) c.nightJob = 'rest';
  const assign = (id: number) => execute(crew, { type: 'assignJob', shift: 'night', job: 'fountain', crewId: id });
  assert.equal(assign(crew.crew[0].id), null);
  assert.equal(assign(crew.crew[1].id), null);
  assert.equal(assign(crew.crew[2].id), 'Full');
  assert.equal(crew.crew[2].nightJob, 'rest');
  assert.equal(execute(crew, { type: 'assignJob', shift: 'day', job: 'fountain', crewId: crew.crew[0].id }), 'Unavailable');

  const trial = kingdomTrial();
  tick(trial, 365.75);
  const loaded = deserializeGame(serializeGame(trial))!;
  assert(loaded);
  const branch = forkGame(trial);
  for (const game of [trial, loaded, branch]) tick(game, 121.25);
  assert.deepEqual(JSON.parse(serializeGame(trial)), JSON.parse(serializeGame(loaded)), 'mid-shift save/load');
  assert.deepEqual(trial, branch, 'fork preserves sampled fields');

  const caught = opening();
  caught.cash = 1000;
  crewCaught(caught, caught.crew[0], 'Gary');
  const raw = serializeGame(caught);
  const copy = deserializeGame(raw)!;
  const modal = copy.modals[0];
  assert.deepEqual(modal.choices[0].action, caught.modals[0].choices[0].action);
  const legacy = JSON.parse(raw);
  delete legacy.sampled;
  legacy.modals[0].choices[0].action = legacy.modals[0].choices[0].action.split(':').slice(0, 3).join(':');
  const old = deserializeGame(JSON.stringify(legacy))!;
  assert.equal(execute(old, { type: 'resolveChoice', modalId: modal.id, choice: old.modals[0].choices[0].action }), null);
  assert.equal(old.crew[0].awayUntil, old.time + 8 * 60);
  const time = copy.time;
  tick(copy, 30);
  assert.equal(copy.time, time);
  assert(execute(copy, { type: 'resolveChoice', modalId: modal.id, choice: { type: 'bail', cash: 0, crewId: copy.crew[0].id } }));
  assert.equal(copy.cash, 1000);
  assert.equal(execute(copy, { type: 'resolveChoice', modalId: modal.id, choice: modal.choices[0].action }), null);
  assert(copy.cash < 1000);

  const bagged = JSON.parse(serializeGame(opening()));
  const { objects, cash } = structuredClone(bagged);
  bagged.objects.push({ id: bagged.nextId++, type: 'out_of_order', x: 12, y: 12, powered: true, supplyLoad: 0, tapRoom: -1, usedUntil: 0 });
  const refunded = deserializeGame(JSON.stringify(bagged))!;
  assert.deepEqual([refunded.objects, refunded.cash], [objects, cash + 20], 'saves with a retired item still load');
  console.log('ok  simulation isolation, replay, commands, saves and imports');
}
