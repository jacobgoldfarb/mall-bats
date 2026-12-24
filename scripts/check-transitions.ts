import { strict as assert } from 'node:assert';
import { clearSave, loadGame, newGame, saveGame, saveOnExit } from '../src/game/create';
import { addCrew, agentNode, callAllHome, callOff, crewCaught, goTo, heatTick, jobBlocked, jobTarget, makeCandidate, planJob, shiftKey,
  startFlee, updateCrew } from '../src/game/crew';
import { JOB, type BuildId } from '../src/game/defs';
import { leaseTenant, resolveAuction } from '../src/game/ending';
import { closeStore, resolveModal, rollNightScore, runScript } from '../src/game/events';
import { revealInspection, scheduleInspection, sweepCrew } from '../src/game/inspect';
import { blackoutPlan } from '../src/game/jobs';
import { LAYOUT as L, N, idx } from '../src/game/layout';
import { serveMeal } from '../src/game/needs';
import { detection, spawnNpc } from '../src/game/npc';
import { auctionBid, clearFeedback, earn } from '../src/game/ops';
import { scheduledJob, setAssignment } from '../src/game/orders';
import { demolishAt, moveBlocked, moveObject, placeObject, powerProjected, tick } from '../src/game/sim';
import type { Crew, GameState } from '../src/game/state';
import { dayOf, guardShiftEnd } from '../src/game/time';
import { crewDanger, getDerived } from '../src/game/world';

function fixture(day = 15, minute = 1380) {
  clearFeedback();
  crewDanger.fill(0);
  const s = newGame({ name: 'Em' }, 'normal', 2004);
  Object.assign(s, { time: day * 1440 + minute, level: 10, totalEarned: 99999, cash: 3000, objective: 8, modals: [],
    flags: { auctionKnown: 1 } });
  s.lastDay = dayOf(s.time - 360);
  return s;
}

function put(s: GameState, type: BuildId, x: number, y = 3) {
  assert.equal(placeObject(s, type, x, y), null, type);
  return s.objects.at(-1)!;
}

function row(s: GameState, end = 13) {
  for (let x = 10; x <= end; x++) put(s, 'deck', x);
}

function downstairs(c: Crew, x: number, y: number) {
  Object.assign(c, { x: x + 0.5, y: y + 0.5, layer: 0, climb: 0 });
}

function calendar() {
  for (const affinity of [99, 100]) {
    const s = fixture(16, 359.5);
    s.gary.affinity = affinity;
    tick(s, 0.5);
    assert.equal(s.modals.some((m) => m.art === 'gary'), affinity === 100);
    assert.equal(s.achievements.includes('GARY'), affinity === 100);
  }

  const early = fixture(56, 239);
  assert.equal(guardShiftEnd(early.time), 240);
  tick(early, 16);
  const worker = early.crew[0];
  setAssignment(early, worker, 'night', 'breakers');
  tick(early, 105);
  assert.equal(scheduledJob(early, worker, 'night'), 'breakers');

  const sale = fixture(56, 359.5);
  const c = sale.crew[0];
  setAssignment(sale, c, 'day', 'doorbuster');
  downstairs(c, 13, 3);
  callOff(sale, c);
  earn(sale, 100);
  tick(sale, 0.5);
  assert.equal(c.calledOff, shiftKey(sale));
  assert.equal(planJob(sale, c), 'rest');
  setAssignment(sale, c, 'night', 'breakers');
  assert.equal(blackoutPlan(sale)?.worker, c);
  earn(sale, 900);
  assert(sale.achievements.includes('BLACK_FRIDAY'));

  const last = fixture(16, 359.5);
  Object.assign(last, { mood: 0, miserable: 20, missedMeals: 2, food: 0, cash: 0 });
  tick(last, 0.5);
  const choice = last.modals.find((m) => m.art === 'laststand')!;
  resolveModal(last, choice.id, 'laststand');
  for (let day = 17; day <= 23; day++) {
    last.time = day * 1440 + 359.5;
    last.miserable = 20;
    last.modals = [];
    tick(last, 0.5);
    assert.equal(last.crew.length, day < 23 ? 1 : 0);
  }

  const end = fixture(91, 719.5);
  end.cash = auctionBid(end);
  const ri = end.business.popupRoom = L.roomIndex.samgroovy;
  end.rooms[ri].vacant = end.rooms[ri].popup = true;
  end.goods = 10;
  tick(end, 0.5);
  assert.equal(end.over?.won, false);
  assert.equal(end.cash, auctionBid(end));
  assert.equal(end.goods, 10, 'the noon sale cannot settle after the auction');
}

function winningSave() {
  const s = fixture(91, 720);
  s.cash = auctionBid(s) + 1001;
  assert(saveGame(s, 1));
  resolveAuction(s);
  const write = localStorage.setItem;
  try {
    localStorage.setItem = () => {
      throw new Error('quota');
    };
    assert(!saveOnExit(s, 1));
    assert(s.over?.endless && !s.flags.owner);
    assert.equal(loadGame(1)?.cash, auctionBid(s) + 1001);
  } finally {
    localStorage.setItem = write;
  }
  assert(saveOnExit(s, 1));
  assert(saveGame(newGame({ name: 'Other' }, 'normal', 12), 2));
  const winner = loadGame(1)!;
  assert(winner.flags.owner && !winner.over && winner.cash === 1000);
  clearSave(1);
  clearSave(2);
}

function storesAndStorage() {
  const s = fixture(70, 360);
  for (let i = 0; i < 500 && s.score?.id !== 'kbstock'; i++) {
    s.score = null;
    delete s.flags.lastScoreDay;
    rollNightScore(s);
  }
  assert.equal(s.score?.id, 'kbstock');
  s.time += 179.5;
  tick(s, 0.5);
  assert(s.rooms[L.roomIndex.kbtoyz].vacant && !s.score);

  s.flags.owner = 1;
  closeStore(s, 'boundaries', true);
  assert.equal(leaseTenant(s, L.roomIndex.boundaries, 'donuts'), null);
  assert(jobBlocked(s, s.crew[0], 'boundaries'));

  const bill = fixture(17, 479.5);
  const ri = L.roomIndex.hotspot;
  bill.rooms[ri].power = L.rooms[ri].powerCap + 2;
  closeStore(bill, 'hotspot', true);
  assert.equal(powerProjected(bill, ri), 0);
  tick(bill, 0.5);
  assert(!bill.inspections.some((i) => i.kind === 'power' && i.room === ri));

  for (const raid of [false, true]) {
    const stash = fixture(15, 700);
    row(stash);
    put(stash, 'crate', 10);
    stash.parts = 115;
    stash.goods = 65;
    if (raid) {
      downstairs(stash.crew[0], 15, 4);
      revealInspection(stash, scheduleInspection(stash, L.roomIndex.corridor, 'sweep', 'test', { x: 10, y: 3 })!);
    } else assert.equal(demolishAt(stash, 10, 3), null);
    assert.deepEqual([stash.parts, stash.goods], [50, 30]);
  }

  for (const outage of [false, true]) {
    const food = fixture(16, 359.5);
    row(food);
    put(food, 'splice', 10);
    put(food, 'fridge', 11);
    food.flags.ventOfferingsUntil = 16;
    food.flags.ferret = 1;
    if (outage) food.flags.blackoutUntil = food.time + 100;
    food.food = outage ? 50 : 69;
    downstairs(food.crew[0], 15, 4);
    food.crew[0].carrying.food = 3;
    tick(food, 0.5);
    assert.equal(food.food, outage ? 46 : 69, 'protect outage stock and incoming reservations');
  }
}

function routes() {
  const queue = fixture(15, 700);
  const impossible = put(queue, 'wet_floor', 14, 22);
  const nearby = put(queue, 'wet_floor', 10);
  tick(queue, 75);
  assert(!impossible.delivered && nearby.delivered);
  const recall = fixture(15, 700);
  const sign = put(recall, 'wet_floor', 13);
  tick(recall, 2);
  assert.equal(callAllHome(recall), 1);
  tick(recall, 60);
  assert(!sign.delivered && recall.crew[0].layer === 1);

  const trip = fixture();
  const bat = trip.crew[0];
  setAssignment(trip, bat, 'night', 'fountain');
  updateCrew(trip, bat, 0.5);
  setAssignment(trip, bat, 'night', 'rest');
  updateCrew(trip, bat, 0.5);
  assert.equal(bat.layer, 1);

  const rope = fixture();
  row(rope);
  put(rope, 'rope', 13);
  put(rope, 'wet_floor', 13);
  const runner = rope.crew[0];
  updateCrew(rope, runner, 0.5);
  assert(runner.path.includes(idx(13, 3)));
  assert.equal(demolishAt(rope, 13, 3), null);
  for (let i = 0; i < 42 && runner.layer === 1; i++) updateCrew(rope, runner, 0.5);
  assert.equal(agentNode(runner), idx(L.hatch.x, L.hatch.y), 'reroute through the hatch');

  const deck = fixture();
  row(deck);
  const walker = deck.crew[0];
  assert(goTo(deck, walker, [N + idx(13, 3)]));
  walker.state = 'toLeisure';
  assert.equal(demolishAt(deck, 13, 3), null);
  tick(deck, 20);
  assert.notEqual(agentNode(walker), N + idx(13, 3));

  const shortcut = fixture();
  row(shortcut, 25);
  put(shortcut, 'rope', 25);
  put(shortcut, 'crate', 10);
  const bed = put(shortcut, 'futon', 22);
  const mover = shortcut.crew[0];
  mover.energy = 20;
  tick(shortcut, 1);
  assert.equal(mover.state, 'toBed');
  assert(mover.layer === 1 && mover.path.every((n) => n >= N));
  shortcut.time += 11;
  Object.assign(mover, { state: 'leisure', timer: 70, energy: 90 });
  assert.equal(moveObject(shortcut, bed, 24, 3), null);
  tick(shortcut, 55);
  assert.equal(bed.x, 24);
  assert(!bed.haul && !mover.thought.includes('Carrying Futon'));

  for (const job of ['vending', 'stockroom'] as const) {
    const s = fixture();
    const spot = L.spots[JOB[job].spot!];
    const goal = idx(spot.x, spot.y);
    Object.assign(addCrew(s, makeCandidate(s, 'techie')), { state: 'working', activeJob: job, goal });
    const targets = jobTarget(s, s.crew[0], job)!;
    assert(targets.length && targets.every((n) => n !== goal && L.roomAt[n] === L.roomAt[goal]));
  }
}

function security() {
  for (const halloween of [false, true]) {
    const s = fixture(halloween ? 30 : 15, 700);
    const c = s.crew[0];
    if (halloween) runScript(s, 30, 9);
    s.goods = 5;
    downstairs(c, L.spots.returns.x, L.spots.returns.y);
    setAssignment(s, c, 'day', 'returns');
    Object.assign(c, { state: 'working', activeJob: 'returns', workTimer: 0.2, heat: halloween ? 0 : 95 });
    tick(s, 0.5);
    assert.equal(s.goods, 0);
    if (halloween) assert.equal(c.heat, 0);
    else assert.equal(c.state, 'away');
  }

  const s = fixture(15, 700);
  const c = s.crew[0];
  const b = addCrew(s, makeCandidate(s, 'techie'));
  downstairs(c, 15, 4);
  c.heat = 99.99;
  heatTick(s, c, 1, 1);
  assert(c.state === 'away' && !s.spottedTonight);
  s.modals = [];
  s.time = 15 * 1440 + 1380;
  downstairs(b, 39, 19);
  b.moving = true;
  const before = s.suspicion;
  detection(s, 0.5);
  assert(s.spottedTonight && s.suspicion > before);
  crewCaught(s, b, 'Gary');
  assert.equal(s.stats.spotted, 1, 'a sighting counts even without an escape');

  const escape = fixture();
  const runner = escape.crew[0];
  downstairs(runner, L.hatch.x, L.hatch.y);
  row(escape, 10);
  const bench = put(escape, 'workbench', 10);
  startFlee(escape, runner);
  const guard = spawnNpc(escape, 'guard', 14, 3, { state: 'chase', chaseId: runner.id, timer: 0.5 });
  updateCrew(escape, runner, 0.5);
  assert(guard.state === 'search' && guard.timer === 20 && guard.chaseId === -1);
  escape.time += 20;
  put(escape, 'deck', 11);
  assert.equal(moveBlocked(escape, bench, 11, 3), null);

  const beam = fixture();
  row(beam);
  const visit = scheduleInspection(beam, L.roomIndex.corridor, 'complaint', 'test', { x: 10, y: 3 })!;
  visit.state = 'climbing';
  beam.crew[0].x = 10.5;
  for (let i = 0; i < 14; i++) sweepCrew(beam, visit, 50 - i / 2, 0.5);
  assert.equal(visit.exposure?.[beam.crew[0].id], 7);
  put(beam, 'raccoon', 11);
  sweepCrew(beam, visit, 43, 0.5);
  put(beam, 'futon', 10);
  for (let i = 0; i < 15; i++) sweepCrew(beam, visit, 42.5 - i / 2, 0.5);
  assert(!visit.seen?.length);
  sweepCrew(beam, visit, 35, 0.5);
  assert.deepEqual(visit.seen, [beam.crew[0].id]);

  const raid = fixture();
  row(raid, 16);
  const resident = raid.crew[0];
  resident.x = 16.5;
  const sweep = scheduleInspection(raid, L.roomAt[idx(16, 3)], 'sweep', 'test', { x: 16, y: 3 })!;
  sweep.state = 'climbing';
  updateCrew(raid, resident, 0.5);
  assert(resident.x < 16.5);
  revealInspection(raid, sweep);
  assert.equal(agentNode(resident), N + idx(L.hatch.x, L.hatch.y));

  const split = fixture(15, 700);
  row(split, 16);
  put(split, 'futon', 16);
  split.crew[0].energy = 20;
  revealInspection(split, scheduleInspection(split, L.roomIndex.corridor, 'sweep', 'test', { x: 10, y: 3 })!);
  updateCrew(split, split.crew[0], 0.5);
  assert.equal(split.crew[0].bedId, -1);
}

function appliances() {
  const bench = fixture(15, 700);
  row(bench);
  bench.parts = 45;
  put(bench, 'splice', 10);
  put(bench, 'workbench', 11);
  const c = bench.crew[0];
  setAssignment(bench, c, 'day', 'tinker');
  tick(bench, 4);
  assert.equal(c.state, 'working');
  c.workTimer = 0.1;
  bench.parts = 0;
  tick(bench, 0.5);
  assert.equal(c.xp.handy, 0);
  assert.equal(bench.stats.goodsCrafted, 0);

  const sale = fixture();
  row(sale);
  sale.parts = 50;
  put(sale, 'splice', 10);
  const pc = put(sale, 'pc', 11);
  sale.parts = 50;
  put(sale, 'battery', 12);
  sale.goods = 10;
  const seller = sale.crew[0];
  setAssignment(sale, seller, 'night', 'listings');
  tick(sale, 4);
  sale.flags.blackoutUntil = sale.time + 5.5;
  const timer = seller.workTimer;
  tick(sale, 5);
  assert(pc.powered && timer > 0 && seller.workTimer === timer);
  tick(sale, 1);
  assert(seller.workTimer < timer);

  const meal = fixture(15, 700);
  row(meal, 17);
  meal.parts = 50;
  put(meal, 'splice', 10);
  const plain = put(meal, 'hot_plate', 11);
  put(meal, 'splice', 14);
  const kitchen = put(meal, 'hot_plate', 15);
  put(meal, 'fridge', 16);
  put(meal, 'card_table', 17);
  assert.equal(getDerived(meal).nookOf.get(kitchen.id), 'kitchen');
  serveMeal(meal);
  assert(kitchen.usedUntil > meal.time && !plain.usedUntil);

  const tv = fixture(15, 700);
  row(tv);
  put(tv, 'splice', 10);
  const screen = put(tv, 'tv', 11);
  Object.assign(tv.crew[0], { state: 'leisure', useObj: screen.id, timer: 60, x: 12.5 });
  demolishAt(tv, 10, 3);
  tick(tv, 1);
  assert(!screen.powered && !tv.memories?.leisure);
}

export function checkTransitions() {
  calendar();
  winningSave();
  storesAndStorage();
  routes();
  security();
  appliances();
  clearFeedback();
  console.log('ok  calendar, save, store, route, security and appliance transitions');
}
