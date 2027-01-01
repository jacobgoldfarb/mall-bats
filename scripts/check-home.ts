import assert from 'node:assert/strict';
import { updateBandit } from '../src/game/bandit';
import { execute, preview } from '../src/game/commands';
import { furnitureView, openingDeck, suggestFurnishing } from '../src/render/placement';
import { newGame } from '../src/game/create';
import { crewThought, updateCrew } from '../src/game/crew';
import { homeActivity, idleThought, pastime } from '../src/game/downtime';
import { BUILD, JOB, levelInfo } from '../src/game/defs';
import { CARPET_FADE, clockReset, exposedStash, homeMinute } from '../src/game/homeDetails';
import { revealInspection, scheduleInspection } from '../src/game/inspect';
import { idx, LAYOUT } from '../src/game/layout';
import { moodReport, securityStress, serveMeal, trackWorkload } from '../src/game/needs';
import { addCrew, makeCandidate } from '../src/game/recruit';
import { deserializeGame, forkGame, serializeGame } from '../src/game/serialization';
import { demolishAt, moveObject, placeObject, powerProjectRatio, removalCash, tick } from '../src/game/sim';
import type { GameState } from '../src/game/state';
import { addObject, getDerived } from '../src/game/world';

function starterDeck(difficulty: 'hard' | 'normal') {
  const s = newGame({ name: 'Pat' }, difficulty, 7);
  s.modals = [];
  assert.equal(execute(s, { type: 'buildArea', item: 'deck', tiles: openingDeck }), null);
  return s;
}

function furnish(s: GameState, item: 'sleeping_bag' | 'splice' | 'lamp') {
  const tile = suggestFurnishing(s, item);
  assert(tile, item);
  assert.equal(execute(s, { type: 'build', item, ...tile }), null);
}

function settleIntoBed() {
  const s = starterDeck('normal');
  const bat = s.crew[0];
  furnish(s, 'sleeping_bag');
  const bag = s.objects.find((o) => o.type === 'sleeping_bag')!;
  assert.equal(bat.bedId, -1);
  assert.equal(bat.state, 'sleeping');
  assert.equal(execute(s, { type: 'assignJob', crewId: bat.id, shift: 'night', job: 'fountain' }), null);
  tick(s, 2);
  assert.equal(bat.bedId, bag.id);
  assert.equal(s.crew[0].state, 'toBed');
  assert(bat.moving);

  const resumed = deserializeGame(serializeGame(s))!;
  tick(resumed, 18);
  const rested = resumed.crew[0];
  assert.equal(rested.state, 'sleeping');
  assert.equal(rested.bedId, bag.id);
  assert.equal(Math.floor(rested.x), bag.x);
  assert.equal(Math.floor(rested.y), bag.y);
  tick(resumed, 40);
  assert.equal(rested.activeJob, 'fountain');
}

function starterMood() {
  const bare = starterDeck('normal');
  assert.equal(bare.mood, 40);
  const bed = forkGame(bare);
  furnish(bed, 'sleeping_bag');
  const lit = forkGame(bed);
  furnish(lit, 'splice');
  furnish(lit, 'lamp');
  const litTarget = moodReport(lit).target;
  lit.flags.blackoutUntil = lit.time + 1;
  assert.equal(moodReport(lit).target, moodReport(bed).target);
  delete lit.flags.blackoutUntil;
  assert.equal(moodReport(lit).target, litTarget);
  const lamp = lit.objects.find((o) => o.type === 'lamp')!;
  assert.equal(execute(lit, { type: 'move', objectId: lamp.id, x: 11, y: 3 }), null);
  assert.equal(execute(lit, { type: 'demolish', layer: 1, x: 11, y: 3 }), null);
  furnish(lit, 'lamp');
  assert.equal(lit.mood, bare.mood, 'changing furniture and power never awards immediate Mood');
  const breakfast = 15 * 1440 + 8 * 60;
  for (const s of [bare, bed, lit]) {
    tick(s, breakfast - s.time);
    assert.equal(s.time, breakfast);
  }
  assert(bare.mood < 40 && bed.mood > 40 && lit.mood > bed.mood + 2);

  const nextBreakfast = (home: GameState, read = false) => {
    const s = forkGame(home);
    s.flags.auctionKnown = 1;
    s.level = 2;
    s.totalEarned = levelInfo(s, 2).earned;
    const bat = s.crew[0];
    if (read) assert.equal(execute(s, { type: 'assignJob', crewId: bat.id, shift: 'day', job: 'boundaries' }), null);
    tick(s, 1440);
    assert.equal(s.time, breakfast + 1440);
    if (read) assert(bat.xp.charm >= 2 * JOB.boundaries.cycle, 'finished more than one book');
    return s.mood;
  };
  const reading = nextBreakfast(bare, true);
  assert(reading <= nextBreakfast(bare) + 3);
  assert(reading < nextBreakfast(lit), 'a day at Coles cannot replace a furnished home');

  const guest = addCrew(lit, makeCandidate(lit));
  guest.traits = [];
  assert.equal(moodReport(lit).missingBeds, 1);
  assert(moodReport(lit).target < litTarget);
  lit.time = 62 * 1440;
  assert(moodReport(lit).cold);
  addObject(lit, 'heater', 11, 3);
  assert(!moodReport(lit).cold);
  lit.flags.blackoutUntil = lit.time + 60;
  assert(moodReport(lit).cold);

  const hard = starterDeck('hard');
  furnish(hard, 'sleeping_bag');
  assert.equal(execute(hard, { type: 'assignJob', crewId: hard.crew[0].id, shift: 'night', job: 'fountain' }), null);
  for (let i = 0; i < 500 && !hard.stats.fountainCash; i++) tick(hard, 1);
  assert(hard.stats.fountainCash > 0);
  furnish(hard, 'splice');
  furnish(hard, 'lamp');
}

function west49Breakfast() {
  const start = starterDeck('normal');
  start.flags.auctionKnown = 1;
  for (const item of ['sleeping_bag', 'splice', 'lamp'] as const) furnish(start, item);
  Object.assign(start, { cash: 500, level: 3, totalEarned: 600, time: 15 * 1440 + 479, lastDay: 15 });
  function breakfast(y?: number) {
    const s = forkGame(start);
    if (y !== undefined) assert.equal(execute(s, { type: 'build', item: 'hot_plate', x: 11, y }), null);
    const west = s.rooms[LAYOUT.roomIndex.hotspot];
    let peak = 0;
    for (let minute = 480; minute <= 720; minute++) {
      tick(s, 1);
      peak = Math.max(peak, west.complaint);
      assert.equal(s.inspections.length, 0);
    }
    assert.equal(s.time, 15 * 1440 + 720);
    assert.equal(s.stats.inspections, 0);
    assert.equal(!!s.memories?.meal, y !== undefined);
    return { peak, mood: s.mood, west };
  }
  const cold = breakfast();
  const corridor = breakfast(3);
  const store = breakfast(4);
  assert(cold.peak < 1 && cold.peak < corridor.peak);
  assert(corridor.peak < 15 && store.peak >= 15, 'only breakfast over West 49 makes the smell traceable');
  assert(store.west.smellComplaint);
  assert.deepEqual([store.west.hotX, store.west.hotY], [11, 4]);
  assert.equal(store.mood, corridor.mood);
  assert(store.mood > cold.mood);
}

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

function sharedGames() {
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  const host = s.crew[0];
  const guest = addCrew(s, makeCandidate(s, 'skater'));
  const table = addObject(s, 'card_table', 11, 3);
  addObject(s, 'splice', 11, 4);
  const tv = addObject(s, 'tv', 12, 4);
  const seat = addObject(s, 'bean_bag', 12, 3);
  getDerived(s);
  Object.assign(host, { x: 10.5, y: 3.5, state: 'leisure', timer: 32, useObj: table.id });
  Object.assign(guest, { x: 12.5, y: 3.5, state: 'leisure', timer: 30, useObj: -1 });
  const before = serializeGame(s);
  assert.equal(crewThought(s, host), `Playing cards with ${guest.name}`);
  assert.equal(crewThought(s, guest), 'Playing cards with Pat');
  assert.equal(homeActivity(s, guest)?.item, 'cards');
  assert.equal(serializeGame(s), before, 'joining a card game changes neither work nor the next roll');
  const loaded = deserializeGame(before)!;
  assert.equal(crewThought(loaded, loaded.crew[1]), 'Playing cards with Pat');
  guest.state = 'toWork';
  assert.equal(crewThought(s, host), 'Playing solitaire');
  assert.equal(homeActivity(s, guest), undefined);
  Object.assign(host, { x: 13.5, y: 4.5, useObj: tv.id });
  Object.assign(guest, { state: 'leisure', useObj: seat.id });
  assert.equal(homeActivity(s, host)?.item, 'controller');
  assert.equal(crewThought(s, guest), 'Watching Pat play');
  s.flags.blackoutUntil = s.time + 60;
  getDerived(s);
  assert.equal(homeActivity(s, host), undefined);
  assert.equal(homeActivity(s, guest)?.item, pastime(guest).item);
  assert.equal(pastime(guest).item, 'board');
  guest.guardRecord = { at: s.time, offences: 1 };
  s.rng = 2;
  assert.equal(idleThought(s, guest), 'Listening for keys');
  s.time += 2 * 1440;
  s.rng = 2;
  assert.equal(idleThought(s, guest), 'Listening to the muzak below');
  s.flags.photoAt = s.time;
  s.flags.mascot = guest.id;
  s.rng = 2;
  assert.equal(idleThought(s, guest), 'Practising that pose');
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

function furnitureRotation() {
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  s.modals = [];
  s.cash = 2000;
  s.totalEarned = levelInfo(s, 6).earned;
  for (let x = 10; x <= 14; x++) assert.equal(placeObject(s, 'deck', x, 3), null);
  assert.equal(execute(s, { type: 'build', item: 'sleeping_bag', x: 10, y: 3, rotation: 2 }), null);
  const bag = s.objects[0];
  const rotate = { type: 'rotate', objectId: bag.id } as const;
  const cash = s.cash;
  assert.equal(preview(s, rotate).state.objects[0].rotation, 3);
  assert.equal(bag.rotation, 2);
  for (const rotation of [3, 0, 1, 2]) {
    assert.equal(execute(s, rotate), null);
    assert.equal(bag.rotation, rotation);
    assert.equal(deserializeGame(serializeGame(s))!.objects[0].rotation, rotation);
  }
  assert.equal(s.cash, cash);
  const move = { type: 'move', objectId: bag.id, x: 11, y: 3 } as const;
  assert.equal(execute(s, move), null);
  assert.equal(bag.rotation, 2);
  assert.ok(execute(s, { ...move, x: 9, rotation: 1 }));
  assert.equal(bag.rotation, 2);
  assert.equal(execute(s, { ...move, rotation: 3 }), null);
  assert.equal(bag.rotation, 3);
  assert.equal(execute(s, { type: 'buildArea', item: 'foam', tiles: [[12, 3], [13, 3]], rotation: 2 }), null);
  assert.deepEqual(s.objects.slice(1).map((o) => o.rotation), [2, 2]);
  const splice = addObject(s, 'splice', 14, 3);
  assert.ok(execute(s, { type: 'rotate', objectId: splice.id }));
  assert.equal(splice.rotation, 0);

  // The originals look in opposite directions. Both legacy mirrors must still show the front.
  for (const type of ['tv', 'pc'] as const) {
    const old = JSON.parse(serializeGame(s));
    old.objects[0].type = type;
    delete old.objects[0].rotation;
    old.objects[0].flipped = true;
    const loaded = deserializeGame(JSON.stringify(old))!;
    const item = loaded.objects[0];
    assert.deepEqual(furnitureView(type, item.rotation), { mirror: true, rear: false });
    const views = new Set<string>();
    for (let i = 0; i < 4; i++) {
      assert.equal(execute(loaded, rotate), null);
      views.add(JSON.stringify(furnitureView(type, item.rotation)));
    }
    assert.equal(views.size, 4);
  }
}

function acousticPanels() {
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  s.modals = [];
  const panels = addObject(s, 'pod', 10, 3);
  addObject(s, 'foam', 12, 5);
  assert.equal(execute(s, { type: 'rotate', objectId: panels.id }), null);
  const loaded = deserializeGame(serializeGame(s))!;
  const { insulation } = getDerived(loaded);
  assert.equal(insulation[idx(10, 3)], Math.fround(0.15));
  assert.equal(insulation[idx(12, 5)], Math.fround(0.15));
  assert.equal(insulation[idx(13, 3)], 1);
}

function hidePrices() {
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  s.modals = [];
  s.totalEarned = levelInfo(s, 8).earned;
  s.cash = 5000;
  s.parts = 100;
  assert.equal(execute(s, { type: 'buildArea', item: 'deck', tiles: [[10, 3], [11, 3]] }), null);
  const before = s.cash;
  assert.equal(execute(s, { type: 'build', item: 'periscope', x: 10, y: 3 }), null);
  const scope = s.objects[0];
  assert.equal(s.cash, before - 500);
  assert.equal(s.parts, 85);
  s.time += 10;
  assert.equal(execute(s, { type: 'move', objectId: scope.id, x: 11, y: 3 }), null);
  assert.equal(scope.haul?.fee, 50);
  assert.equal(scope.x, 10);
  assert.ok(getDerived(s).periscopeAt[idx(4, 3)]);
  const oldSign = addObject(s, 'asbestos', 12, 3);
  oldSign.catalogueCost = 40;
  oldSign.deterred = 1;
  assert.equal(removalCash(oldSign), 12);
  delete oldSign.catalogueCost;
  assert.equal(removalCash(oldSign), 12);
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

function furnitureUpgrades() {
  const s = starterDeck('normal');
  s.cash = 3000;
  s.parts = 50;
  const bed = addObject(s, 'sleeping_bag', 11, 3, 3);
  addObject(s, 'bunk', 10, 3);
  const foam = addObject(s, 'foam', 10, 4);
  addObject(s, 'battery', 11, 4);
  const screen = addObject(s, 'crt', 12, 4);
  addObject(s, 'lava_lamp', 12, 3);
  const sleeper = s.crew[0];
  Object.assign(sleeper, { bedId: bed.id, state: 'sleeping', wish: 'futon', wishDone: false });
  const command = (objectId: number) => ({ type: 'upgrade', objectId } as const);
  const sets = () => [...getDerived(s).nookSet].sort();
  assert.deepEqual(sets(), ['bunkroom']);
  const before = serializeGame(s);
  assert.equal(execute(s, command(bed.id)), 'Unlocks at Level 4');
  assert.equal(serializeGame(s), before);
  s.totalEarned = levelInfo(s, 4).earned;
  assert.equal(preview(s, command(bed.id)).state.objects[0].type, 'futon');
  assert.equal(bed.type, 'sleeping_bag');
  assert.equal(execute(s, command(bed.id)), null);
  assert.deepEqual([s.cash, s.parts, bed.type, bed.rotation, sleeper.bedId, sleeper.state, sleeper.wishDone], [
    2835,
    50,
    'futon',
    3,
    bed.id,
    'sleeping',
    true,
  ]);
  assert.deepEqual(sets(), ['bunkroom', 'movie']);
  assert.equal(execute(s, command(bed.id)), 'Cannot be upgraded');
  const player = addCrew(s, makeCandidate(s, 'skater'));
  Object.assign(player, { state: 'leisure', useObj: screen.id, thought: BUILD.crt.hangout });
  assert.equal(homeActivity(s, player)?.item, undefined);
  assert(!player.wishDone);
  assert.equal(execute(s, command(screen.id)), 'Unlocks at Level 5');
  s.totalEarned = levelInfo(s, 5).earned;
  assert.equal(execute(s, command(screen.id)), null);
  assert.equal(homeActivity(s, player)?.item, 'controller');
  assert.equal(crewThought(s, player), BUILD.tv.hangout);
  assert(player.wishDone);
  assert.deepEqual(sets(), ['bunkroom', 'movie']);
  s.totalEarned = levelInfo(s, 8).earned;
  assert.equal(execute(s, command(foam.id)), 'Needs 45 parts');
  assert.deepEqual([s.cash, s.parts, foam.type], [2535, 40, 'foam']);
  s.parts = 45;
  assert.equal(execute(s, command(foam.id)), null);
  assert.deepEqual([s.cash, s.parts, foam.type], [1720, 0, 'pod']);
  const saved = deserializeGame(serializeGame(s))!;
  assert.deepEqual([...getDerived(saved).nookSet].sort(), ['bunkroom', 'movie']);
  assert.equal(getDerived(saved).insulation[idx(12, 4)], Math.fround(0.15));
  assert.equal(removalCash(saved.objects[0]), removalCash('futon'));
  assert.equal(homeActivity(saved, saved.crew[1])?.item, 'controller');
}

function coolerUpgrade() {
  const s = starterDeck('normal');
  Object.assign(s, { totalEarned: levelInfo(s, 3).earned, cash: 232, parts: 15, food: 30 });
  const cooler = addObject(s, 'cooler', 11, 3);
  const upgrade = { type: 'upgrade', objectId: cooler.id } as const;
  assert.equal(execute(s, upgrade), 'Needs 20W');
  addObject(s, 'splice', 10, 4);
  const tight = forkGame(s);
  addObject(tight, 'hot_tub', 10, 3);
  addObject(tight, 'fridge', 12, 3);
  addObject(tight, 'lamp', 12, 4);
  assert.equal(execute(tight, upgrade), 'Would cut power to Desk Lamp');
  assert.equal(tight.cash, 232);
  addObject(s, 'hot_tub', 11, 4);
  addObject(s, 'tv', 12, 3);
  const lamp = addObject(s, 'lamp', 12, 4);
  assert.equal(execute(s, upgrade), 'Needs 20W');
  assert.deepEqual([cooler.type, s.food, s.cash, s.parts, lamp.powered], ['cooler', 30, 232, 15, true]);
  addObject(s, 'battery', 10, 3);
  assert.equal(execute(s, upgrade), null);
  assert.deepEqual([cooler.type, s.food, s.cash, s.parts, getDerived(s).foodCap], ['fridge', 30, 0, 0, 72]);
  assert(getDerived(s).fridge);
}

function tubSmell() {
  const s = starterDeck('normal');
  s.crew[0].traits = [];
  addObject(s, 'splice', 10, 4);
  addObject(s, 'hot_tub', 11, 3);
  const tile = idx(11, 3);
  const dark = forkGame(s);
  dark.flags.blackoutUntil = s.time + 61;
  tick(dark, 60);
  assert.equal(dark.smell[tile], 0);
  const bare = forkGame(s);
  tick(bare, 60);
  assert(bare.smell[tile] > 25, 'an idle powered tub smells of chlorine');
  const fan = addObject(s, 'fan', 12, 3);
  const ordinary = forkGame(s);
  tick(ordinary, 60);
  s.totalEarned = levelInfo(s, 6).earned;
  s.cash = 150;
  assert.equal(getDerived(s).fanAt[tile], 1);
  assert.equal(execute(s, { type: 'upgrade', objectId: fan.id }), null);
  assert.equal(getDerived(s).fanAt[tile], 2);
  const filtered = deserializeGame(serializeGame(s))!;
  tick(filtered, 60);
  assert(filtered.smell[tile] < ordinary.smell[tile] && ordinary.smell[tile] < bare.smell[tile]);
}

function secondJoystick() {
  const s = starterDeck('normal');
  const cabinet = addObject(s, 'arcade', 11, 3);
  addObject(s, 'splice', 11, 4);
  addCrew(s, makeCandidate(s, 'goth'));
  addCrew(s, makeCandidate(s, 'techie'));
  const [one, two, three] = s.crew;
  function play(bat: typeof one) {
    Object.assign(bat, { state: 'idle', energy: 100, timer: 0, useObj: -1, x: 10.5, y: 3.5, layer: 1, moving: false });
    s.rng = 1;
    updateCrew(s, bat, 0.5);
    return bat.useObj;
  }
  assert.equal(play(one), cabinet.id);
  assert.notEqual(play(two), cabinet.id);
  Object.assign(s, { totalEarned: levelInfo(s, 10).earned, cash: 350, parts: 20 });
  assert.equal(execute(s, { type: 'upgrade', objectId: cabinet.id }), null);
  assert.equal(play(two), cabinet.id);
  assert.notEqual(two.goal, one.goal);
  assert.notEqual(play(three), cabinet.id);
  const loaded = deserializeGame(serializeGame(s))!;
  for (let i = 0; i < 24; i++) for (const bat of loaded.crew.slice(0, 2)) updateCrew(loaded, bat, 0.5);
  assert.equal(crewThought(loaded, loaded.crew[0]), 'Playing against ' + two.name);
  assert.equal(crewThought(loaded, loaded.crew[1]), 'Playing against ' + one.name);
}

function homeEquipment() {
  const s = starterDeck('normal');
  Object.assign(s, { cash: 1000, parts: 50, totalEarned: levelInfo(s, 8).earned });
  const crate = addObject(s, 'crate', 10, 3);
  addObject(s, 'battery', 10, 4);
  const plate = addObject(s, 'hot_plate', 11, 3);
  addObject(s, 'card_table', 11, 4);
  addObject(s, 'fridge', 12, 3);
  const computer = addObject(s, 'pc', 12, 4);
  const d = getDerived(s);
  assert(d.nookSet.has('kitchen'));
  for (const o of [crate, plate, computer]) {
    assert.equal(execute(s, { type: 'upgrade', objectId: o.id }), null);
    assert.equal(execute(s, { type: 'upgrade', objectId: o.id }), 'Already upgraded');
  }
  assert.deepEqual([s.cash, s.parts], [205, 10]);
  assert.equal(getDerived(s).partsCap - d.partsCap, 75);
  assert.equal(getDerived(s).goodsCap - d.goodsCap, 40);
  serveMeal(s);
  assert.equal(plate.usedUntil, s.time + 15);
  assert.equal(s.memories?.meal.value, 6);
  const loaded = deserializeGame(serializeGame(s))!;
  assert.equal(getDerived(loaded).partsCap, getDerived(s).partsCap);
  for (const [x, minutes] of [[12, 150], [28, 114]]) {
    const run = forkGame(loaded);
    const pc = run.objects.find((o) => o.type === 'pc')!;
    pc.x = x;
    if (x === 28) addObject(run, 'battery', x + 1, 4);
    run.goods = 5;
    run.ebayTimer = minutes - 2;
    tick(run, 1);
    assert.equal(run.goods, 5);
    tick(run, 1);
    assert.equal(run.goods, 0);
  }
}

function equipmentUpgrades() {
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  s.modals = [];
  s.cash = 75;
  s.parts = 65;
  const splice = addObject(s, 'splice', 10, 4);
  const siphon = addObject(s, 'siphon', 11, 4);
  getDerived(s);
  const room = splice.tapRoom;
  s.rooms[room].power = 1.5;
  const before = powerProjectRatio(s, room);
  const projected = powerProjectRatio(s, room, [{ ...splice, upgraded: true }, siphon]);
  assert.ok(projected < before);
  assert.equal(execute(s, { type: 'upgrade', objectId: splice.id }), null);
  assert.equal(powerProjectRatio(s, room), projected);
  assert.equal(s.rooms[room].power, 1.5);
  assert.equal(splice.supplyLoad, BUILD.siphon.power);
  assert.deepEqual([s.cash, s.parts], [50, 40]);

  siphon.jammed = true;
  assert.equal(execute(s, { type: 'clearJam', objectId: siphon.id }), null);
  assert.ok(!siphon.jammed && !siphon.upgraded);
  assert.deepEqual([s.cash, s.parts], [50, 35]);
  assert.equal(execute(s, { type: 'upgrade', objectId: siphon.id }), null);
  assert.deepEqual([s.cash, s.parts], [0, 0]);
  const loaded = deserializeGame(serializeGame(s))!;
  assert.ok(loaded.objects.find((o) => o.id === siphon.id)?.upgraded);
  assert.equal(execute(loaded, { type: 'upgrade', objectId: siphon.id }), 'Already upgraded');
}

function plywoodDate() {
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  const first = idx(LAYOUT.hatch.x, LAYOUT.hatch.y + 1);
  assert.equal(s.flags.firstBoard, first);
  assert.equal(s.flags.boardDay, 14);
  s.time += 1440;
  assert.equal(placeObject(s, 'deck', 10, 3), null);
  assert.equal(s.flags.firstBoard, first);
  assert.equal(s.flags.boardDay, 14);

  // A pre-fix save recorded the first purchase the next evening.
  s.flags.firstBoard = idx(10, 3);
  s.flags.boardDay = 15;
  const restored = deserializeGame(serializeGame(s))!;
  assert.equal(restored.flags.firstBoard, first);
  assert.equal(restored.flags.boardDay, 14);
  delete s.flags.starterBoard;
  const legacy = deserializeGame(serializeGame(s))!;
  assert.equal(legacy.flags.firstBoard, idx(10, 3));
  assert.equal(legacy.flags.boardDay, 15);
}

export function checkHomeDetails() {
  plywoodDate();
  settleIntoBed();
  starterMood();
  west49Breakfast();
  equipmentUpgrades();
  furnitureUpgrades();
  coolerUpgrade();
  tubSmell();
  secondJoystick();
  homeEquipment();
  livingStandards();
  downtime();
  sharedGames();
  securityMemories();
  furnitureRotation();
  hidePrices();
  furnishingPrices();
  acousticPanels();
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  s.level = 10;
  s.parts = 100;
  s.cash = 1500;
  assert.equal(placeObject(s, 'deck', 10, 3), null);
  for (let x = 11; x <= 13; x++) assert.equal(placeObject(s, 'carpet', x, 3), null);
  assert.equal(placeObject(s, 'crate', 11, 3), null);
  const crate = s.objects[0];
  s.flags.ferret = 1;
  updateBandit(s, 0.5);
  homeMinute(s);
  assert.equal(s.flags.stashBehind, crate.id);
  assert.equal(exposedStash(s), undefined);
  assert.equal(s.flags.stashTile, undefined);
  s.time += 30 * 1440;
  assert.equal(moveObject(s, crate, 12, 3), null);
  assert.equal(s.flags.stashTile, idx(11, 3));
  assert.equal(exposedStash(deserializeGame(serializeGame(s))!), idx(11, 3));
  assert.equal(s.carpetMarks?.[idx(11, 3)], s.time + CARPET_FADE);
  assert.equal(moveObject(s, crate, 13, 3), null);
  assert.equal(s.flags.stashTile, idx(11, 3));
  assert.equal(s.carpetMarks?.[idx(12, 3)], undefined);
  s.time = Math.ceil((s.time + CARPET_FADE) / 60) * 60;
  homeMinute(s);
  assert.equal(s.carpetMarks, undefined);

  assert.equal(placeObject(s, 'splice', 10, 3), null);
  assert.equal(placeObject(s, 'pc', 11, 3), null);
  assert.equal(exposedStash(s), undefined);
  const pc = s.objects.find((o) => o.type === 'pc')!;
  assert.ok(!clockReset(s, pc));
  s.flags.blackoutUntil = s.time + 180;
  homeMinute(s);
  assert.equal(s.flags.outageStart, s.time);
  s.time = s.flags.blackoutUntil;
  assert.ok(clockReset(s, pc));
  pc.usedUntil = s.time + 2;
  s.time += 10;
  assert.ok(!clockReset(s, pc));
}
