import assert from 'node:assert/strict';
import { newGame } from '../src/game/create';
import { counterTalk, homeLine, overheardRoom, updateHomeTalk } from '../src/game/dialogue';
import { LAYOUT } from '../src/game/layout';
import { hourlyMood, moodReport, nextMeal, serveMeal } from '../src/game/needs';
import { spawnNpc } from '../src/game/npc';
import { addCrew, makeCandidate } from '../src/game/recruit';
import { finishSale, startVisit } from '../src/game/retail';
import { deserializeGame, forkGame, serializeGame } from '../src/game/serialization';
import { tick } from '../src/game/sim';
import { addObject } from '../src/game/world';

function home() {
  const s = newGame({ name: 'Pat' }, 'normal', 25);
  s.modals = [];
  s.flags.auctionKnown = 1;
  s.time = 780;
  addCrew(s, makeCandidate(s));
  for (const c of s.crew) {
    c.traits = [];
    c.state = 'idle';
  }
  addObject(s, 'sleeping_bag', 10, 3);
  return s;
}

function conversation() {
  const s = home();
  const rng = s.rng;
  updateHomeTalk(s);
  const first = s.homeTalk!.line!;
  assert.equal(first.topic, 'beds');
  assert(first.reply && first.reply.bat !== first.bat);
  assert.equal(s.rng, rng, 'conversation leaves the simulation rolls alone');
  assert.equal(homeLine(s, s.crew.find((c) => c.id === first.bat)!), first.text);
  const resumed = deserializeGame(serializeGame(s))!;
  resumed.time = first.until;
  updateHomeTalk(resumed);
  assert.equal(resumed.homeTalk?.line?.text, first.reply.text);
  assert.equal(resumed.homeTalk?.line?.bat, first.reply.bat);
  for (const change of [{ state: 'sleeping' }, { layer: 0 }, { x: 40 }, { bubble: { text: '!', until: first.until + 1 } }]) {
    const interrupted = forkGame(s);
    Object.assign(interrupted.crew.find((c) => c.id === first.reply!.bat)!, change);
    interrupted.time = first.until;
    updateHomeTalk(interrupted);
    assert.equal(interrupted.homeTalk?.line, undefined, 'a reply needs an available neighbour');
  }
  resumed.time = 820;
  updateHomeTalk(resumed);
  updateHomeTalk(resumed);
  assert.equal(!!resumed.homeTalk?.line, false, 'an ongoing shortage does not repeat');
  addObject(resumed, 'sleeping_bag', 11, 3);
  updateHomeTalk(resumed);
  assert.equal(resumed.homeTalk?.line?.topic, 'settled');

  const shift = home();
  addObject(shift, 'sleeping_bag', 11, 3);
  const worker = shift.crew[1];
  worker.layer = 0;
  worker.state = 'toHome';
  worker.workloadMinutes = 18 * 60;
  worker.energy = 5;
  const { lines } = moodReport(shift);
  for (const name of ['Tired', 'Overworked']) assert.deepEqual(lines.find((l) => l.label === name)?.link, [worker]);
  updateHomeTalk(shift);
  assert.equal(shift.homeTalk?.line?.bat, worker.id);
  assert.equal(shift.homeTalk?.line?.topic, 'overtime');
  assert(homeLine(shift, worker));
  assert(!shift.homeTalk?.line?.reply, 'no replies from a different floor');
  worker.bubble = { text: '+10', until: shift.time + 8 };
  assert.equal(homeLine(shift, worker), undefined);
  updateHomeTalk(shift);
  assert.equal(shift.homeTalk?.line, undefined);
}

function meals() {
  const s = home();
  addObject(s, 'splice', 11, 3);
  const plate = addObject(s, 'hot_plate', 12, 3);
  s.time = 479;
  s.cash = 3;
  s.food = 0;
  assert.deepEqual(nextMeal(s), { hour: 8, need: 2, fromStash: 0, bought: 1, missing: 1 });
  s.time++;
  serveMeal(s);
  assert.equal(s.cash, 0);
  assert.equal(s.lastMeal?.eaten, 1);
  assert.equal(s.lastMeal?.loss, 15);
  assert.equal(s.memories?.meal, undefined);
  assert(!s.flags.lesson_meal);
  assert.match(s.log.at(-1)!.text, /1 portion for \$3/);
  const hungry = s.mood;
  hourlyMood(s);
  assert.equal(s.mood, hungry);
  assert.equal(nextMeal(s).hour, 20);
  updateHomeTalk(s);
  assert.equal(s.homeTalk?.line?.topic, 'hungry');
  for (let i = 0; i < 40; i++) {
    s.time++;
    updateHomeTalk(s);
  }
  s.time = 1200;
  s.food = 2;
  const cold = forkGame(s);
  cold.flags.blackoutUntil = cold.time + 10;
  serveMeal(cold);
  assert.equal(cold.memories?.meal, undefined);
  assert(!cold.flags.lesson_meal);
  serveMeal(s);
  assert.equal(s.missedMeals, 0);
  assert.equal(s.lastMeal?.loss, 0);
  assert.equal(plate.usedUntil, s.time + 30);
  assert.equal(s.flags.lesson_meal, 1);
  assert(moodReport(s).lines.some((l) => l.label === 'Hot meals' && l.link === 'food'));
  updateHomeTalk(s);
  assert.equal(s.homeTalk?.line?.topic, 'fed');
  assert.equal(nextMeal(s).hour, 8);
}

function breakfastAfterSpoilage() {
  const s = home();
  Object.assign(s, { time: 15 * 1440 + 359, lastDay: 14, cash: 3, food: 2 });
  assert.equal(nextMeal(s).fromStash, 2);
  tick(s, 1);
  assert.deepEqual(nextMeal(s), { hour: 8, need: 2, fromStash: 1, bought: 1, missing: 0 });
  const empty = forkGame(s);
  empty.cash = empty.food = 0;
  addObject(empty, 'splice', 11, 3);
  addObject(empty, 'hot_plate', 12, 3);
  serveMeal(empty);
  assert.equal(empty.lastMeal?.eaten, 0);
  assert.equal(empty.memories?.meal, undefined);
  tick(s, 120);
  assert.equal(s.lastMeal?.eaten, 2);
  assert.deepEqual([s.food, s.cash, s.missedMeals], [0, 0, 0]);
}

function storeConversation() {
  const s = home();
  s.seed = 29;
  const ri = LAYOUT.roomIndex.boundaries;
  const clerk = spawnNpc(s, 'clerk', 13, 21, { state: 'tending', route: ri });
  const buyer = spawnNpc(s, 'shopper', 12, 21);
  const room = s.rooms[ri];
  Object.assign(room, { complaint: 45, complaintCause: 'noises', complaintRate: 12 });
  const exchange = counterTalk(room, buyer, s.seed);
  assert(exchange);
  assert.equal(counterTalk({ ...room, complaintRate: -1 }, buyer, s.seed), undefined);
  assert.equal(counterTalk({ ...room, complaint: 20 }, buyer, s.seed), undefined);
  startVisit(s, buyer);
  assert.equal(clerk.bubble?.text, exchange[0]);
  assert.equal(overheardRoom(clerk), ri);
  s.time += 9;
  finishSale(s, buyer, 9);
  assert.equal(buyer.bubble?.text, exchange[1]);
  assert.equal(overheardRoom(buyer), ri);
  buyer.x = 30;
  assert.equal(overheardRoom(buyer), undefined);
}

export function checkDialogue() {
  conversation();
  meals();
  breakfastAfterSpoilage();
  storeConversation();
}
