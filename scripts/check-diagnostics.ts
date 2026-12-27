import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import * as autopilot from '../src/dev/autopilot';
import { execute, executeDrag, preview, type Command } from '../src/game/commands';
import { newGame } from '../src/game/create';
import { updateCrew } from '../src/game/crew';
import { replay } from '../src/game/replay';
import { deserializeGame, forkGame, serializeGame } from '../src/game/serialization';
import { tick } from '../src/game/sim';
import { traceCrew, type CrewDecision } from '../src/game/trace';
import { assertInvariants } from './invariants';
import { seededPlayer } from './play';

function opening() {
  const s = newGame({ name: 'Ada' }, 'normal', 7);
  return replay(s, [{ type: 'resolveChoice', modalId: s.modals[0].id, choice: 'ok' }]);
}

function construction() {
  const tiles: [number, number][] = Array.from({ length: 6 }, (_, i) => [10 + i, 3]);
  const drag: Command = { type: 'buildArea', item: 'deck', tiles };
  const s = opening();
  const predicted = preview(s, drag);
  assert.equal(predicted.error, null);
  assert.equal(s.objective, 0);
  assert.equal(predicted.state.objective, 1);
  assert.equal(predicted.state.cash, 84);
  assert.deepEqual(replay(s, [drag]), predicted.state);
  const singles = opening();
  for (const [x, y] of tiles) assert.equal(execute(singles, { type: 'build', item: 'deck', x, y }), null);
  assert.deepEqual(singles, s);
  assert(execute(s, drag));
  assert.equal(s.cash, 84);
  assert.equal(execute(s, { type: 'build', item: 'sleeping_bag', x: 10, y: 3 }), null);
  assert.equal(s.cash, 74);
  assert.equal(s.objective, 2);
  const before = serializeGame(s);
  assert.throws(() => replay(s, [{ type: 'demolishArea', layer: 1, tiles: [[10, 3], [10, 3]] }]), /Invalid drag/);
  assert.equal(serializeGame(s), before);

  const limited = opening();
  limited.cash = 36;
  const seven: Command = { ...drag, tiles: [...tiles, [16, 3]] };
  assert.deepEqual(executeDrag(limited, seven), { count: 6, short: true, error: null });
  assert.equal(limited.cash, 10);
  assert.equal(executeDrag(limited, { type: 'demolishArea', tiles: tiles.slice().reverse(), layer: 1 }).count, 6);
  assert.equal(limited.deck.some(Boolean), false);
}

function decisions() {
  const s = opening();
  s.time = 1400;
  Object.assign(s.crew[0], { nightJob: 'fountain', x: 38.5, y: 15.5 });
  const trace: CrewDecision[] = [];
  const stop = traceCrew(s, (e) => trace.push(e));
  const copy = forkGame(s);
  for (const state of [s, copy]) {
    updateCrew(state, state.crew[0], 0.5);
    tick(state, 120);
  }
  assert.equal(trace[0].blocked, 'No route to job');
  assert.equal(trace[0].retryAt, 1445);
  assert.equal(trace[1].blocked, "Can't get there right now");
  assert.equal(serializeGame(s), serializeGame(copy));
  stop();
  const count = trace.length;
  tick(s, 120);
  assert.equal(trace.length, count);
}

function corruptStates() {
  const s = opening();
  s.cash = NaN;
  assert.throws(() => assertInvariants(s), /cash/);
  s.cash = 110;
  replay(s, [{ type: 'build', item: 'deck', x: 10, y: 3 }, { type: 'build', item: 'sleeping_bag', x: 10, y: 3 }]);
  s.objects.push({ ...s.objects[0], id: s.nextId++ });
  assert.throws(() => assertInvariants(s), /overlaps/);
  s.objects.pop();
  s.crew[0].state = 'hauling';
  assert.throws(() => assertInvariants(s), /without an object/);
  Object.assign(s.crew[0], { state: 'working', activeJob: 'tinker', useObj: s.objects[0].id });
  assert.throws(() => assertInvariants(s), /workstation/);
}

function balancePlayer() {
  const s = opening();
  const bat = s.crew[0];
  const play = seededPlayer(autopilot, 'good', 7);
  s.time = 14 * 1440 + 22 * 60;
  assert.deepEqual(play(s), { shift: 'night', changed: 1, kept: 0 });
  assert.equal(s.deck.filter(Boolean).length, 6);
  assert(s.objects.some((o) => o.type === 'sleeping_bag'));
  assert.equal(bat.nightJob, 'fountain');
  assert.equal(bat.dayJob, 'rest');
  assert.equal(play(s), undefined, 'a second planning pass in the same hour would reset the shift');

  s.time = 15 * 1440 + 7 * 60;
  s.food = 0;
  play(s);
  assert(s.food >= 2, 'stock up before breakfast');
  const copy = forkGame(s);
  s.time = copy.time = 15 * 1440 + 10 * 60;
  assert.equal(play(s)?.shift, 'day');
  seededPlayer(autopilot, 'good', 7)(copy);
  assert.equal(serializeGame(s), serializeGame(copy), 'a reloaded game plans the same shift');
  assert.equal(bat.dayJob, 'busk');
  assert.equal(bat.nightJob, 'fountain');

  s.time += 60;
  bat.energy = 5;
  const midday = serializeGame(s);
  assert.equal(play(s), undefined);
  assert.equal(serializeGame(s), midday, 'leave the roster alone during work');
  s.time = 15 * 1440 + 21 * 60;
  assert.equal(play(s)?.shift, 'night');
  assert.equal(bat.nightJob, 'rest');
  assert.equal(bat.dayJob, 'busk');

  bat.energy = 90;
  s.time = 16 * 1440 + 10 * 60;
  assert.equal(play(s), undefined, 'Sunday opens late');
  s.time += 60;
  assert.deepEqual(play(s), { shift: 'day', changed: 0, kept: 1 });
  s.time = 16 * 1440 + 18 * 60;
  bat.guardRecord = { at: s.time, offences: 2 };
  assert.equal(play(s)?.shift, 'night');
  assert.equal(bat.nightJob, 'rest', 'avoid a third run-in');

  const watched = opening();
  watched.time = 15 * 1440 + 21 * 60;
  watched.crew[0].nightJob = 'fountain';
  watched.raids = { fountain: { last: 14, previous: 13 } };
  watched.food = 1;
  autopilot.manage(watched, 'good');
  assert.equal(watched.crew[0].nightJob, 'dumpster', 'leave a watched fountain for a food run');

  const alarm = opening();
  alarm.time = 17 * 1440 + 60;
  alarm.suspicion = 60;
  Object.assign(alarm.crew[0], { state: 'working', layer: 0, x: 10.5, y: 3.5, nightJob: 'fountain' });
  autopilot.manage(alarm, 'good');
  assert.equal(alarm.crew[0].calledOff, '16:night');
  assert.equal(alarm.crew[0].nightJob, 'fountain', 'recall keeps the next night’s routine');
}

function randomizedRuns() {
  const stepsPerHour = 60 / 5;
  for (const [i, difficulty] of (['easy', 'normal', 'hard'] as const).entries()) {
    const seed = [17, 93, 531][i];
    const s = newGame({ name: 'Ada' }, difficulty, seed);
    const play = seededPlayer(autopilot, 'chaotic', seed);
    for (let step = 0; step < 3 * 24 * stepsPerHour && !s.over; step++) {
      play(s);
      assertInvariants(s);
      const checkpoint = step % (6 * stepsPerHour) === 0 ? deserializeGame(serializeGame(s)) : undefined;
      assert.notEqual(checkpoint, null, `seed ${seed}: invalid save at ${s.time}`);
      tick(s, 5);
      assertInvariants(s);
      if (checkpoint) {
        tick(checkpoint, 5);
        assert(isDeepStrictEqual(JSON.parse(serializeGame(s)), JSON.parse(serializeGame(checkpoint))),
          `seed ${seed}: reload diverged at ${s.time}`);
      }
    }
  }
}

function compareIdenticalGames() {
  const repo = fileURLToPath(new URL('../', import.meta.url));
  const args = ['scripts/compare.ts', '--baseline-dir', repo, '--styles', 'good,bad,chaotic', '--minutes', '180', '--seeds', '1', '--json'];
  const output = execFileSync(process.execPath, args, { cwd: repo, encoding: 'utf8' });
  const { reports } = JSON.parse(output);
  assert.equal(reports.length, 3);
  for (const { baseline, current, pairs } of reports) {
    assert.deepEqual(current, baseline);
    assert.equal(current.winPercent, null, 'unfinished games do not count as losses');
    assert.equal(current.medianCash, pairs[0].current.cash);
    assert.equal(pairs[0].first, null);
  }
}

export function checkDiagnostics() {
  construction();
  decisions();
  corruptStates();
  balancePlayer();
  randomizedRuns();
  compareIdenticalGames();
  console.log('ok  construction rewards, crew traces and randomized simulation invariants');
}
