import assert from 'node:assert/strict';
import { updateBandit } from '../src/game/bandit';
import { newGame } from '../src/game/create';
import { updateCrew } from '../src/game/crew';
import { BUILD, levelInfo } from '../src/game/defs';
import { CARPET_FADE, clockReset, homeMinute, screenSaver } from '../src/game/homeDetails';
import { revealInspection, scheduleInspection } from '../src/game/inspect';
import { idx, LAYOUT } from '../src/game/layout';
import { moodReport, securityStress, trackWorkload } from '../src/game/needs';
import { addCrew, makeCandidate } from '../src/game/recruit';
import { deserializeGame, forkGame, serializeGame } from '../src/game/serialization';
import { demolishAt, moveObject, placeObject, removalCash } from '../src/game/sim';
import { addObject } from '../src/game/world';

function livingStandards() {
  for (const campaignVersion of [1, 2] as const) {
    const s = newGame({ name: 'Pat' }, 'normal', 25);
    s.campaignVersion = campaignVersion;
    s.crew[0].traits = [];
    addObject(s, 'sleeping_bag', 10, 3);
    for (const [level, target] of [[1, 55], [3, 48], [5, 38], [7, 27], [9, 18]]) {
      s.totalEarned = levelInfo(s, level).earned;
      assert.equal(moodReport(s).target, target);
    }
    s.cash = 0;
    assert.equal(moodReport(s).target, 18, 'spending the auction fund does not lower expectations');
    s.totalEarned = (levelInfo(s, 5).earned + levelInfo(s, 7).earned) / 2;
    assert.equal(moodReport(s).target, 33, 'expectations rise gradually');
    addObject(s, 'futon', 11, 3);
    assert(moodReport(s).target > 33);
  }

  const home = newGame({ name: 'Pat' }, 'normal', 25);
  home.time = 62 * 1440;
  home.totalEarned = levelInfo(home, 10).earned;
  for (let i = 0; i < 5; i++) addCrew(home, makeCandidate(home));
  for (const bat of home.crew) bat.traits = [];
  const rows = [
    ['futon', 'futon', 'futon', 'futon', 'futon', 'hammock'],
    ['tv', 'lava_lamp', 'battery', 'heater', 'xmas', 'hot_tub'],
    ['ball_pit', 'arcade', 'disco_ball', 'battery'],
  ] as const;
  rows.forEach((row, y) => row.forEach((item, x) => addObject(home, item, 10 + x, 3 + y)));
  assert(moodReport(home).target >= 80, 'six Bats can thrive in December with good beds and recreation sets');
}

function downtime() {
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  const c = s.crew[0];
  addObject(s, 'sleeping_bag', 10, 3);
  const rested = moodReport(s).target;
  for (let day = 0; day < 7; day++) {
    c.state = 'working';
    trackWorkload(c, 16 * 60);
    c.state = 'sleeping';
    trackWorkload(c, 8 * 60);
  }
  const tired = moodReport(s).target;
  assert(tired < rested, 'a night of sleep after a week of double shifts leaves the crew tired');
  const copy = deserializeGame(serializeGame(s))!;
  assert.equal(moodReport(copy).target, tired);
  trackWorkload(copy.crew[0], 24 * 60);
  assert.equal(moodReport(copy).target, rested);

  addObject(s, 'splice', 11, 3);
  const tub = addObject(s, 'hot_tub', 12, 3);
  const table = addObject(s, 'card_table', 13, 3);
  Object.assign(c, { state: 'leisure', timer: 90, useObj: table.id });
  const spa = forkGame(s);
  spa.crew[0].useObj = tub.id;
  for (const home of [spa, s]) {
    for (let minute = 0; minute < 40; minute++) {
      home.time++;
      updateCrew(home, home.crew[0], 1);
    }
    assert(moodReport(home).lines.some((l) => l.label === 'Time to unwind'));
  }
  assert(spa.crew[0].workloadMinutes! < c.workloadMinutes!, 'using the hot tub speeds recovery');
  assert(moodReport(spa).target > moodReport(s).target);
  const saved = deserializeGame(serializeGame(spa))!;
  assert.equal(moodReport(saved).target, moodReport(spa).target);
}

function securityMemories() {
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  const base = moodReport(s).target;
  function inspect(type: 'workbench' | 'futon') {
    const visit = scheduleInspection(s, LAYOUT.roomIndex.boundaries, 'complaint', 'Noise')!;
    visit.findings = [type];
    revealInspection(s, visit);
  }
  inspect('workbench');
  assert.equal(moodReport(s).target, base);
  inspect('futon');
  assert.equal(moodReport(s).target, base - 4);
  s.time += 1440;
  securityStress(s, 'Arrest', 10);
  securityStress(s, 'Another visit', 3);
  assert.equal(moodReport(s).target, base - 15, 'security incidents stack to a limit');
  s.time += 1440;
  assert.equal(moodReport(s).target, base - 13, 'the first incident expires separately');
  s.time += 1440;
  assert.equal(moodReport(s).target, base);
}

function furnishingPrices() {
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  s.level = 10;
  s.cash = 3006;
  s.parts = 85;
  assert.equal(BUILD.hot_tub.cost, 3000);
  assert.equal(placeObject(s, 'deck', 10, 3), null);
  assert.equal(placeObject(s, 'hot_tub', 10, 3), null);
  assert.deepEqual([s.cash, s.parts], [0, 0]);
  for (const refund of [1800, 132]) {
    const loaded = deserializeGame(serializeGame(s))!;
    assert.equal(removalCash(loaded.objects[0]), refund);
    assert.equal(demolishAt(loaded, 10, 3), null);
    assert.equal(loaded.cash, refund, 'refund matches the catalogue at purchase');
    delete s.objects[0].catalogueCost;
  }
}

export function checkHomeDetails() {
  livingStandards();
  downtime();
  securityMemories();
  furnishingPrices();
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  s.level = 10;
  s.parts = 100;
  s.cash = 1500;
  assert.equal(placeObject(s, 'deck', 10, 3), null);
  for (let x = 11; x <= 13; x++) assert.equal(placeObject(s, 'carpet', x, 3), null);
  assert.equal(s.flags.firstBoard, idx(10, 3));
  assert.equal(s.flags.boardDay, 14);
  assert.equal(placeObject(s, 'crate', 11, 3), null);
  const crate = s.objects[0];
  s.flags.ferret = 1;
  updateBandit(s, 0.5);
  homeMinute(s);
  assert.equal(s.flags.stashBehind, crate.id);
  assert.equal(s.flags.stashTile, undefined);
  s.time += 30 * 1440;
  assert.equal(moveObject(s, crate, 12, 3), null);
  assert.equal(s.flags.stashTile, idx(11, 3));
  assert.equal(s.carpetMarks?.[idx(11, 3)], s.time + CARPET_FADE);
  assert.equal(moveObject(s, crate, 13, 3), null);
  assert.equal(s.flags.stashTile, idx(11, 3));
  assert.equal(s.carpetMarks?.[idx(12, 3)], undefined);
  s.time = Math.ceil((s.time + CARPET_FADE) / 60) * 60;
  homeMinute(s);
  assert.equal(s.carpetMarks, undefined);

  assert.equal(placeObject(s, 'splice', 10, 3), null);
  assert.equal(placeObject(s, 'pc', 11, 3), null);
  const pc = s.objects.find((o) => o.type === 'pc')!;
  const c = s.crew[0];
  c.state = 'leisure';
  const start = s.time;
  while (!screenSaver(s, pc).corner && s.time < start + 1440) s.time++;
  const corner = screenSaver(s, pc);
  assert.ok(corner.corner && (corner.x === 0 || corner.x === 1) && (corner.y === 0 || corner.y === 1));
  homeMinute(s);
  assert.equal(c.bubble?.tone, 'happy');
  s.flags.blackoutUntil = s.time + 180;
  homeMinute(s);
  assert.equal(s.flags.outageStart, s.time);
  s.time = s.flags.blackoutUntil;
  assert.ok(clockReset(s, pc));
  pc.usedUntil = s.time + 2;
  s.time += 10;
  assert.ok(!clockReset(s, pc));
}
