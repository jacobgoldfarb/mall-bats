import { strict as assert } from 'node:assert';
import { furniturePlan } from '../src/ui/furniture';
import { auctionProgress, auctionScale } from '../src/ui/auctionProgress';
import { newGame } from '../src/game/create';
import { execute, offered } from '../src/game/commands';
import { clearSave, loadGame, saveGame, saveOnExit } from '../src/platform/saves';
import { addCrew, agentNode, callAllHome, callOff, crewCaught, goTo, heatTick, jobBlocked, jobTarget, makeCandidate, planJob, shiftKey,
  startFlee, updateCrew } from '../src/game/crew';
import { BUILD, JOB, inBuildCatalogue, levelInfo, unlocksAt, upgradeBase, type BuildId } from '../src/game/defs';
import { leaseTenant, resolveAuction } from '../src/game/ending';
import { closeStore, resolveModal, rollNightScore, runScript } from '../src/game/events';
import { revealInspection, scheduleInspection, sweepCrew } from '../src/game/inspect';
import { blackoutPlan, jobEstimate } from '../src/game/jobs';
import { LAYOUT as L, N, idx } from '../src/game/layout';
import { hourlyMood, moodReport, serveMeal, stat } from '../src/game/needs';
import { detection, spawnNpc } from '../src/game/npc';
import { dayHeatLabel, floorExposure } from '../src/game/rules/familiarity';
import { goodwill } from '../src/game/rules/rewards';
import { deserializeGame, serializeGame } from '../src/game/serialization';
import { auctionBid, earn, levelOf, pressure } from '../src/game/ops';
import { scheduledJob, setAssignment } from '../src/game/orders';
import { demolishAt, moveBlocked, moveObject, placeObject, powerProjected, tick } from '../src/game/sim';
import type { Crew, GameState } from '../src/game/state';
import { campaignDay, dayOf, formatDate, guardShiftEnd } from '../src/game/time';
import { addObject, getDerived, inNook, revalidateRoutes, setDeckTile } from '../src/game/world';

function fixture(day = 15, minute = 1380) {
  const s = newGame({ name: 'Em' }, 'normal', 2004);
  setDeckTile(s, s.flags.starterBoard!, 0);
  revalidateRoutes(s);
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

function furniturePacing() {
  function homeAt(level: number) {
    return unlocksAt(level).flatMap((u) => u.kind === 'item' && u.sprite && BUILD[u.sprite].category === 'living' ? [u.sprite] : []);
  }
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(homeAt), [
    ['sleeping_bag', 'crate', 'lamp'],
    [],
    ['lava_lamp', 'bean_bag'],
    ['crt', 'card_table'],
    [],
    ['bunk', 'heater'],
  ]);

  const old = fixture(22);
  Object.assign(old, { level: 3, totalEarned: 600, parts: 30 });
  row(old);
  const table = put(old, 'card_table', 10);
  const loaded = deserializeGame(serializeGame(old))!;
  assert.equal(execute(loaded, { type: 'move', objectId: table.id, x: 11, y: 3 }), null);
  const buy = { type: 'build', item: 'card_table', x: 10, y: 3 } as const;
  assert.equal(execute(loaded, buy), 'Unavailable');
  loaded.totalEarned = 1500;
  assert.equal(execute(loaded, buy), null);
  for (const [base, target] of [['sleeping_bag', 'futon'], ['crt', 'tv'], ['cooler', 'fridge'], ['foam', 'pod']] as const) {
    const s = fixture(22);
    row(s);
    s.parts = 100;
    const def = BUILD[target];
    assert.equal(upgradeBase(target)?.id, base);
    assert(inBuildCatalogue(s, BUILD[base]));
    assert(!inBuildCatalogue(s, def));
    const unlocks = unlocksAt(def.level).filter((u) => 'sprite' in u && u.sprite === target);
    assert.deepEqual(unlocks, [{ kind: 'upgrade', name: BUILD[base].name + ' → ' + def.name, sprite: target }]);
    const { cash, parts } = s;
    assert.equal(execute(s, { type: 'build', item: target, x: 10, y: 3 }), 'Unavailable');
    assert.deepEqual([s.cash, s.parts, s.objects.length], [cash, parts, 0]);
    const first = furniturePlan(s, target);
    assert.deepEqual([first.item.id, first.existing, first.cost, first.parts], [base, undefined, def.cost, def.parts]);
    const legacy = put(s, target, 10);
    const saved = deserializeGame(serializeGame(s))!;
    assert.equal(saved.objects[0].type, target);
    assert.equal(execute(saved, { type: 'move', objectId: legacy.id, x: 11, y: 3 }), null);

    const fresh = fixture(22);
    row(fresh);
    fresh.parts = 100;
    put(fresh, 'splice', 10);
    const start = [fresh.cash, fresh.parts];
    assert.equal(execute(fresh, { type: 'build', item: base, x: 11, y: 3 }), null);
    const plan = furniturePlan(fresh, target);
    assert.equal(plan.existing, fresh.objects[1]);
    const remaining = [fresh.cash - plan.cost, fresh.parts - (plan.parts ?? 0)];
    assert.equal(execute(fresh, { type: 'upgrade', objectId: plan.existing!.id }), null);
    assert.equal(fresh.objects[1].type, target);
    assert.deepEqual([fresh.cash, fresh.parts], remaining);
    assert.deepEqual(remaining, [start[0] - def.cost, start[1] - (def.parts ?? 0)]);
  }

  for (const [item, level] of [['hot_plate', 2], ['fan', 3], ['lava_lamp', 3], ['bean_bag', 3], ['crt', 4]] as const) {
    const s = fixture(22);
    row(s, 10);
    s.totalEarned = levelInfo(s, level).earned - 1;
    const order = { type: 'build', item, x: 10, y: 3 } as const;
    assert.equal(execute(s, order), 'Unavailable', item);
    s.totalEarned++;
    const { cash, parts } = s;
    assert.equal(execute(s, order), null, item);
    if (item === 'hot_plate') {
      assert.deepEqual([cash - s.cash, parts - s.parts], [85, 5]);
      put(s, 'deck', 10, 4);
      s.time += 60;
      const beforeMove = s.cash;
      assert.equal(execute(s, { type: 'move', objectId: s.objects[0].id, x: 10, y: 4 }), null);
      assert.equal(s.cash, beforeMove);
      assert.equal(s.objects[0].y, 4);
    }
  }

  const santa = fixture(48, 12 * 60 - 1);
  row(santa, 10);
  const lights = { type: 'build', item: 'xmas', x: 10, y: 3 } as const;
  assert.equal(execute(santa, lights), 'Unavailable');
  santa.time++;
  assert.equal(execute(santa, lights), null);
}

function campaignPacing() {
  const opening = newGame({ name: 'Em' }, 'normal', 2004);
  assert.equal(formatDate(dayOf(opening.time)), 'Fri, Oct 15, 2004');
  assert.equal(campaignDay(opening), 0);
  assert.equal(opening.lastDay, 14);
  const current = deserializeGame(serializeGame(opening))!;
  const firstId = opening.nextId;
  const entries = opening.log.length;
  earn(opening, levelInfo(opening, 6).earned);
  assert.equal(opening.log.length - entries, 5, 'one entry per level without extra warnings');
  assert.equal(opening.nextId, firstId + 8, 'retiring three warnings preserves later IDs in replays');
  assert.equal(current.campaignVersion, 2);
  current.modals = [];
  runScript(current, 16, 11);
  assert.equal(current.ladder.length, 1);
  runScript(current, 25, 15);
  assert.equal(current.ladder.length, 2);
  current.totalEarned = 34000;
  assert.equal(levelOf(current), 8);
  const tub = BUILD.hot_tub;
  const preview = unlocksAt(tub.level, tub.level - 1);
  const joystick = { kind: 'upgrade', name: 'Second joystick', sprite: 'arcade' };
  assert.deepEqual(preview, [{ kind: 'item', name: '?????', sprite: null }, joystick]);
  assert.deepEqual(unlocksAt(tub.level), [{ kind: 'item', name: tub.name, sprite: tub.id }, joystick]);
  assert.deepEqual(unlocksAt(5, 3), []);
  assert.deepEqual(unlocksAt(3).filter((u) => u.kind !== 'item'), [
    { kind: 'upgrade', name: 'Igloo Cooler → Mini-Fridge', sprite: 'fridge' },
    { kind: 'job', name: JOB.returns.name, shift: 'day' },
    { kind: 'job', name: JOB.stockroom.name, shift: 'night' },
    { kind: 'tip', name: 'Hot Tips' },
  ]);
  assert(unlocksAt(4, 3).some((u) => u.kind === 'job' && u.name === JOB.tinker.name && u.shift === 'both'));
  assert(unlocksAt(6).some((u) => u.kind === 'lease' && u.name === 'Kiosk lease'));
  assert(unlocksAt(9).some((u) => u.kind === 'lease' && u.name === 'Pop-up lease'));
  current.totalEarned = 12000;
  assert(pressure(current, 6, 8) < 1);

  const before = fixture(51);
  before.cash = 28000;
  before.totalEarned = 34000;
  before.gary.recruited = before.gary.replaced = true;
  before.crew[0].nightJob = 'gary';
  setAssignment(before, before.crew[0], 'night', 'breakers');
  addCrew(before, makeCandidate(before, 'gary')).stealth = 4;
  const raw = JSON.parse(serializeGame(before));
  delete raw.campaignVersion;
  raw.mood = 62.5;
  const original = deserializeGame(JSON.stringify(raw))!;
  assert.equal(original.mood, 62.5);
  assert.equal(original.campaignVersion, 1);
  assert.equal(campaignDay(original), 51);
  assert.equal(original.cash, 28000);
  assert.equal(levelOf(original), 10);
  assert(original.gary.recruited);
  assert.equal(original.crew[0].nightJob, 'rest');
  assert.equal(scheduledJob(original, original.crew[0], 'night'), 'breakers');
  assert.equal(original.crew.find((c) => c.archetype === 'gary')?.stealth, 6);
  assert.equal(deserializeGame(serializeGame(original))?.campaignVersion, 1);
  original.totalEarned = 12000;
  assert.equal(pressure(original, 6, 8), 1);
  runScript(original, 9, 15);
  assert.equal(original.ladder.length, 1);

  const bat = current.crew[0];
  bat.charm = 3;
  assert.equal(goodwill(original, bat), 12);
  const first = goodwill(current, bat);
  current.gary.affinity = 80;
  assert(goodwill(current, bat) < first);
  current.gary.affinity = 99;
  assert.equal(goodwill(current, bat), 1);
}

function readingAtColes() {
  const s = fixture(15, 11 * 60);
  s.totalEarned = levelInfo(s, 2).earned;
  s.level = 2;
  const first = s.crew[0];
  const second = addCrew(s, makeCandidate(s, 'skater'));
  for (const c of s.crew) {
    c.traits = [];
    downstairs(c, 12, 18);
    Object.assign(c, { energy: 95, heat: 22, charm: 3, handy: 2, stealth: 2 });
    assert.equal(execute(s, { type: 'assignJob', crewId: c.id, shift: 'day', job: 'boundaries' }), null);
  }
  addObject(s, 'bunk', 10, 3);
  const base = moodReport(s).target;
  const mood = s.mood;
  assert.doesNotMatch(jobEstimate(s, first, 'boundaries').yields, /mood|\/hr/i);
  assert.equal(dayHeatLabel(first, 'boundaries', s.time), '↓ Heat');
  function finishBook(c: Crew) {
    Object.assign(c, { state: 'working', activeJob: 'boundaries', workTimer: 0.5 });
    updateCrew(s, c, 0.5);
    assert.equal(s.mood, mood);
    assert.equal(moodReport(s).target, base + 3);
    assert.equal(s.memories?.reading.until, s.time + 6 * 60);
  }
  finishBook(first);
  assert.equal(first.heat, 19);
  assert.equal(first.xp.stealth + first.xp.charm + first.xp.handy, JOB.boundaries.cycle + 45);
  finishBook(second);
  s.time += 60;
  finishBook(first);
  const saved = deserializeGame(serializeGame(s))!;
  saved.time += 6 * 60 - 1;
  assert.equal(moodReport(saved).target, base + 3);
  saved.time++;
  hourlyMood(saved);
  assert.equal(saved.memories?.reading, undefined);
  assert.equal(moodReport(saved).target, base);
  s.food = s.cash = 0;
  serveMeal(s);
  const hungry = s.mood;
  hourlyMood(s);
  assert.equal(s.mood, hungry);
}

function calendar() {
  for (const affinity of [99, 100]) {
    const s = fixture(16, 359.5);
    const assignFries = () => execute(s, { type: 'assignJob', crewId: s.crew[0].id, shift: 'night', job: 'gary' });
    assert.equal(assignFries(), null);
    s.gary.affinity = affinity;
    tick(s, 0.5);
    assert.equal(s.modals.some((m) => m.art === 'gary'), affinity === 100);
    assert.equal(s.achievements.includes('GARY'), affinity === 100);
    assert(offered(s, 'night', 'gary'));
    if (affinity !== 100) continue;
    assert(resolveModal(s, s.modals[0].id, 'gary_join'));
    assert(!offered(s, 'night', 'gary'));
    assert.equal(scheduledJob(s, s.crew[0], 'night'), 'rest');
    assert.equal(assignFries(), 'Unavailable');
    const gary = s.crew.find((c) => c.archetype === 'gary')!;
    assert.equal(gary.stealth, 6);
    s.mood = 50;
    assert.equal(stat(s, gary, 'stealth'), 6);
    s.mood = 90;
    assert.equal(stat(s, gary, 'stealth'), 6);
    assert.equal(stat(s, addCrew(s, makeCandidate(s, 'goth')), 'stealth'), 5);
    s.mood = 20;
    assert.equal(stat(s, gary, 'stealth'), 5);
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

function auctionHistory() {
  const scale = auctionScale([{ day: 1, cash: 0 }, { day: 2, cash: 100, bid: 49500 }]);
  assert.deepEqual(scale.ticks, [0, 1, 10, 100, 1000, 10000, 100000]);
  assert.equal(scale.position(0), 0);
  assert(scale.position(1) > scale.position(0));
  assert.equal(scale.position(100), 0.5);
  assert.equal(scale.position(100000), 1);
  const late = auctionScale([{ day: 80, cash: 35000, bid: 40000 }]);
  assert.deepEqual(late.ticks, [10000, 20000, 50000, 100000]);
  assert(late.position(35000) < late.position(40000));

  const s = fixture(60, 359.5);
  const legacy = JSON.parse(serializeGame(s));
  delete legacy.auctionHistory;
  legacy.morningBalances = [400, 1300, 1800, 2100, 2400, 2800, 2850, 2900];
  const restored = deserializeGame(JSON.stringify(legacy))!;
  assert.deepEqual(restored.auctionHistory[0], { day: 52, cash: 400 });
  assert.equal(auctionProgress(restored).recent?.net, 2500);
  restored.business.kiosk = true;
  tick(restored, 0.5);
  assert.deepEqual(restored.auctionHistory.at(-1), { day: 60, cash: 2980, bid: auctionBid(restored) });
  assert.deepEqual(deserializeGame(serializeGame(restored))?.auctionHistory, restored.auctionHistory);
  const november = auctionProgress(restored);
  assert.equal(november.recent?.net, 1680);
  assert(!november.december);
  restored.time = 61 * 1440 + 720;
  assert(auctionProgress(restored).december);
  assert.equal(auctionProgress(restored).recent?.net, november.recent?.net);
  const december = fixture(91, 719);
  december.cash = auctionBid(december) + 0.99;
  assert.equal(auctionProgress(december).cushion, -1);
  december.cash = auctionBid(december) + 1;
  assert.equal(auctionProgress(december).cushion, 0);

  const opening = fixture(54, 599.5);
  tick(opening, 0.5);
  assert(opening.log.some((l) => l.kind === 'pa' && l.text.includes('Black Friday')));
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

function holidayVisits() {
  const s = fixture(70, 9 * 60);
  runScript(s, 70, 9);
  const visits = s.inspections.filter((i) => i.kind === 'pest');
  assert.equal(visits.length, 3);
  for (const visit of visits) {
    const page = s.pager!.find((p) => p.id === visit.pageId)!;
    assert.match(page.text, /pest control/i);
    assert(page.text.includes(L.rooms[visit.room].name));
    assert(page.text.includes(formatDate(dayOf(visit.at)).slice(0, -6)));
    assert.doesNotMatch(page.text, /holiday schedule/i);
  }
}

function popupBills() {
  const s = fixture(35, 479.5); // Friday, November 5
  const room = L.roomIndex.blockbusted;
  closeStore(s, 'blockbusted', true);
  assert.equal(execute(s, { type: 'openPopup', room }), null);
  addObject(s, 'scanner', 16, 18);
  addObject(s, 'splice', 17, 18);
  s.rooms[room].power = L.rooms[room].powerCap * 2;
  tick(s, 0.5);
  assert.match(s.radio?.maintenance?.text ?? '', /Santa's Surplus/);
  assert(s.log.some((l) => l.text.includes("electric bills at Santa's Surplus")));

  s.time = 38 * 1440 + 479.5; // Monday review
  s.lastDay = 38;
  tick(s, 0.5);
  assert.match(s.radio?.maintenance?.text ?? '', /electrician to Santa's Surplus/);
  assert(s.log.some((l) => l.text.includes("flagged the bill at Santa's Surplus")));
  const visit = s.inspections.find((i) => i.kind === 'power' && i.room === room)!;
  assert.match(s.pager?.find((p) => p.id === visit.pageId)?.text ?? '', /electrician.*Santa's Surplus.*\d+% of budget/);
  revealInspection(s, visit);
  assert(s.log.some((l) => l.text.includes("power splice above Santa's Surplus")));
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
    const legacy = JSON.parse(serializeGame(food));
    legacy.version = 6;
    legacy.crew[0].carrying = { cash: 0, food: 3, parts: 0, goods: 0 };
    const restored = deserializeGame(JSON.stringify(legacy))!;
    assert.equal(restored.food, food.food + 3, 'a blackout does not erase food already collected in a legacy save');
    tick(food, 0.5);
    assert.equal(food.food, outage ? 46 : 72, 'morning gifts use available storage and preserve stock during an outage');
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

function familiarity() {
  const s = fixture(15, 730);
  const c = s.crew[0];
  c.traits = [];
  downstairs(c, L.spots.busk.x, L.spots.busk.y);
  const other = addCrew(s, makeCandidate(s, 'techie'));
  for (const job of ['busk', 'samples', 'returns'] as const) {
    const rates: number[] = [];
    for (let shift = 1; shift <= 5; shift++) {
      s.time = (14 + shift) * 1440 + 730;
      s.food = 0;
      s.pools.samples = 20;
      s.goods = 10;
      setAssignment(s, c, 'day', job);
      Object.assign(c, { state: 'working', activeJob: job, workTimer: 3, heat: 0, energy: 95 });
      const day = dayOf(s.time);
      const arrows = '↑'.repeat(Math.ceil(shift / 2));
      assert.equal(dayHeatLabel(c, job, s.time), arrows + ' Heat');
      assert.equal(dayHeatLabel(other, job, s.time), '↑ Heat');
      const quote = floorExposure(c, job, day);
      detection(s, 60);
      assert.equal(c.heat, quote.perHour);
      rates.push(c.heat);
      for (let i = 0; i < 2; i++) {
        c.workTimer = 0.1;
        updateCrew(s, c, 0.5);
        assert.equal(c.floorShifts?.[job]?.count, shift);
      }
      assert.equal(c.heat, quote.perHour + 2 * quote.perRefund);
      setAssignment(s, c, 'day', 'rest');
      assert.equal(dayHeatLabel(c, job, s.time), arrows + ' Heat');
    }
    assert(rates[0] < rates[2] && rates[2] < rates[4]);
    assert.equal(dayHeatLabel(c, job, s.time + 3 * 1440), '↑↑ Heat');
    assert.equal(dayHeatLabel(c, job, s.time + 5 * 1440), '↑ Heat');
  }
  assert.deepEqual(deserializeGame(serializeGame(s))!.crew[0].floorShifts, c.floorShifts);
  assert.equal(dayHeatLabel(c, 'kiosk', s.time), '↓ Heat');
  assert.equal(dayHeatLabel(c, 'listings', s.time), '↓ Heat');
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
  assert(inNook(getDerived(meal), kitchen.id, 'kitchen'));
  serveMeal(meal);
  assert(kitchen.usedUntil > meal.time && !plain.usedUntil);

  const tv = fixture(15, 700);
  row(tv);
  put(tv, 'splice', 10);
  const screen = put(tv, 'tv', 11);
  Object.assign(tv.crew[0], { state: 'leisure', useObj: screen.id, timer: 60, x: 12.5 });
  demolishAt(tv, 10, 3);
  tick(tv, 1);
  assert(!screen.powered && !tv.crew[0].relaxedUntil);
}

export function checkTransitions() {
  readingAtColes();
  campaignPacing();
  furniturePacing();
  calendar();
  auctionHistory();
  winningSave();
  holidayVisits();
  popupBills();
  storesAndStorage();
  routes();
  familiarity();
  security();
  appliances();
  console.log('ok  calendar, save, store, route, security and appliance transitions');
}
