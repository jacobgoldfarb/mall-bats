import assert from 'node:assert/strict';
import { newGame } from '../src/game/create';
import { loadGame, saveGame } from '../src/platform/saves';
import { execute, offered, staffing } from '../src/game/commands';
import { scheduledJob, hotTipTarget } from '../src/game/orders';
import { dailyCandidates, offerCandidate, recruitBlocked, runScript, planDay, randomHourly, rollNightScore } from '../src/game/events';
import { activeReturnsPageId, jobEstimate } from '../src/game/jobs';
import { JOB, levelInfo, MAX_BATS } from '../src/game/defs';
import { updateClerk } from '../src/game/retail';
import { deserializeGame, forkGame, serializeGame } from '../src/game/serialization';
import type { GameState } from '../src/game/state';
import { dayOf, MALL_SANTA } from '../src/game/time';
import { jobBlocked, planJob, updateCrew } from '../src/game/crew';
import { bedtime, lampAsleep, mailedParcel, mallEncounters, morningMail, shopperRole, tiptoeing } from '../src/game/encounters';
import { keepPlaying, resolveAuction } from '../src/game/ending';
import { forceHijinx, pretzelDelivery, HIJINX_KEYS, patrolNote, resolveHijinx, startHijinx, ventOfferings } from '../src/game/hijinx';
import { revealInspection } from '../src/game/inspect';
import { LAYOUT, idx, N } from '../src/game/layout';
import { spawnNpc, updateMallItems } from '../src/game/npc';
import { addCrew, makeCandidate } from '../src/game/recruit';
import { placeObject, tick } from '../src/game/sim';
import { addObject, getDerived, markDirty } from '../src/game/world';

function game() {
  const s = newGame({ name: 'Jess' }, 'normal', 56);
  s.modals = [];
  s.cash = s.totalEarned = 100000;
  s.level = 10;
  s.time = 1400;
  s.crew[0].state = 'idle';
  return s;
}

function fullHouse() {
  const s = game();
  for (let i = 0; i < 4; i++) addCrew(s, makeCandidate(s));
  assert(!s.achievements.includes('FULL_HOUSE'));
  offerCandidate(s, makeCandidate(s), 'Hey.');
  offerCandidate(s, makeCandidate(s), 'Hey.');
  const [sixth, waiting] = s.ladder;
  assert.equal(execute(s, { type: 'visit', visitorId: sixth.id }), null);
  const oldSave = deserializeGame(serializeGame(s))!;
  assert.equal(execute(s, { type: 'resolveChoice', modalId: s.modals[0].id, choice: { type: 'recruit', visitorId: sixth.id } }), null);
  assert.equal(s.crew.length, MAX_BATS);
  assert(s.achievements.includes('FULL_HOUSE'));
  assert.equal(recruitBlocked(s), 'Crew full');
  assert.equal(s.ladder.length, 0);
  assert(execute(s, { type: 'visit', visitorId: waiting.id }));

  const pages = s.pager?.length;
  offerCandidate(s, makeCandidate(s), 'Hey.');
  runScript(s, MALL_SANTA.day, MALL_SANTA.hour);
  s.gary.affinity = 100;
  dailyCandidates(s);
  assert.equal(s.ladder.length, 0);
  assert.equal(s.pager?.length, pages);
  assert.equal(s.modals.length, 1);
  const offer = deserializeGame(serializeGame(s))!;
  const modalId = s.modals[0].id;
  assert.equal(execute(offer, { type: 'resolveChoice', modalId, choice: 'gary_join' }), null);
  assert.equal(offer.crew.length, MAX_BATS + 1);
  assert.equal(offer.crew.at(-1)?.archetype, 'gary');
  assert(offer.gary.recruited && offer.gary.replaced && !offer.gary.insider);
  const joined = deserializeGame(serializeGame(offer))!;
  dailyCandidates(joined);
  offerCandidate(joined, makeCandidate(joined), 'Hey.');
  assert.equal(joined.crew.length, MAX_BATS + 1);
  assert.equal(joined.ladder.length, 0);
  assert.equal(joined.modals.length, 0);

  assert.equal(execute(s, { type: 'resolveChoice', modalId, choice: 'gary_insider' }), null);
  assert(s.gary.insider && !s.gary.recruited);
  assert.equal(s.crew.length, MAX_BATS);
  s.crew.pop();
  offerCandidate(s, makeCandidate(s), 'Hey.');
  assert.equal(s.ladder.length, 1);

  const { ladder, modals } = oldSave;
  for (let i = 0; i < 2; i++) addCrew(oldSave, makeCandidate(oldSave));
  Object.assign(oldSave, { ladder, modals, achievements: [] });
  const legacy = deserializeGame(serializeGame(oldSave))!;
  assert.equal(legacy.crew.length, 7);
  assert(legacy.achievements.includes('FULL_HOUSE'));
  assert.equal(legacy.ladder.length, 0);
  assert.equal(legacy.modals.length, 0);
}

function ebayReceipts() {
  const s = game();
  addObject(s, 'splice', 10, 3);
  addObject(s, 'pc', 11, 3);
  s.goods = 6;
  s.ebayTimer = 179;
  tick(s, 1);
  assert.equal(s.stats.ebaySold, 5);
  const loaded = deserializeGame(serializeGame(s))!;
  loaded.ebayTimer = 179;
  tick(loaded, 1);
  const receipts = loaded.log.filter((line) => line.text.startsWith('eBay ·'));
  assert.equal(receipts.length, 2);
  assert.match(receipts[0].text, /L@@K!! RARE.*×5/);
  assert.doesNotMatch(receipts[1].text, /L@@K|VINTAGE|RARE/);
  assert.match(receipts[1].text, /×1 sold for \$\d+/);
  assert.equal(loaded.stats.ebaySold, 6);
}

function callbacks() {
  const s = game();
  const c = s.crew[0];
  resolveHijinx(s, 'wallet', 0, c.id);
  assert.equal(s.flags.walletThanks, undefined);
  resolveHijinx(s, 'wallet', 1, c.id);
  resolveHijinx(s, 'pretzel', 1, c.id);
  s.flags.ferret = 1;
  mailedParcel(s);
  delete s.flags.ferret;
  assert(saveGame(s, 1));
  const later = loadGame(1)!;
  later.time += 2 * 1440;
  morningMail(later);
  assert.equal(later.flags.dogCard, undefined);
  const fisher = later.crew[0];
  Object.assign(fisher, { layer: 0, nightJob: 'fountain', state: 'working', activeJob: 'fountain', workTimer: 0 });
  later.pools.fountain = 100;
  updateCrew(later, fisher, 0.5);
  assert.equal(later.flags.pretzelWheel, undefined);
  assert(later.log.some((l) => l.text.includes('fished a wheel')));
  later.time += 1440;
  morningMail(later);
  morningMail(later);
  assert(later.log.some((l) => l.id === later.flags.dogCard && l.text.includes('Max')));
  assert.equal(later.log.filter((l) => l.text.includes('paw print')).length, 1);

  c.charm = 5;
  s.rng = 7;
  resolveHijinx(s, 'vent', 0, c.id);
  assert(s.flags.ventOfferingsUntil);
  s.time += 7 * 1440;
  ventOfferings(s);
  assert.equal(s.flags.ventOfferingsUntil, undefined);
  resolveAuction(s);
  assert(s.over?.scenes?.some((scene) => scene.text.includes('I told you.')));
  keepPlaying(s);
  assert(s.log.some((l) => l.text.includes('paper plates')));
  const other = game();
  resolveHijinx(other, 'vent', 1, other.crew[0].id);
  resolveAuction(other);
  assert(!other.over?.scenes?.some((scene) => scene.text.includes('I told you.')));
}

function reunions() {
  const s = game();
  s.time = 84 * 1440 + 720;
  const lou = addCrew(s, makeCandidate(s, 'santa'));
  const ex = addCrew(s, makeCandidate(s, 'searz'));
  Object.assign(lou, { layer: 0, x: 22.5, y: 15.5, state: 'working', activeJob: 'busk' });
  Object.assign(ex, { layer: 0, x: 4.5, y: 12.5, state: 'working', activeJob: 'returns' });
  const clerk = spawnNpc(s, 'clerk', 3, 12, { route: LAYOUT.roomIndex.searz, state: 'tending' });
  const kid = spawnNpc(s, 'shopper', 21, 15);
  while (shopperRole(kid) !== 'kid') kid.id = s.nextId++;
  Object.assign(s.crew[0], { layer: 0, x: 23.5, y: 6.5, costume: { id: 'hotdog', until: s.time + 60 }, state: 'working',
    activeJob: 'samples' });
  const shopper = spawnNpc(s, 'shopper', 22, 7);
  mallEncounters(s);
  assert(clerk.bubble?.text.includes(ex.name));
  assert.equal(kid.bubble?.text, 'Santa?');
  assert.equal(s.flags.photographer, shopper.id);
  assert.equal(s.flags.shushAt, s.time);
}

function housemates() {
  const s = game();
  const c = s.crew[0];
  for (let x = 10; x <= 14; x++) assert.equal(placeObject(s, 'deck', x, 3), null);
  const lamp = addObject(s, 'lamp', 12, 3);
  addObject(s, 'splice', 13, 3);
  const bed = addObject(s, 'sleeping_bag', 10, 3);
  const other = addObject(s, 'sleeping_bag', 11, 3);
  const lou = addCrew(s, makeCandidate(s, 'santa'));
  Object.assign(lou, { state: 'sleeping', x: 10.5, y: 3.5, bedId: bed.id, energy: 20 });
  Object.assign(c, { layer: 0, state: 'toHome', workedNight: 0, traits: ['lightsleeper'], bedId: other.id, energy: 20,
    path: [N + idx(LAYOUT.hatch.x, LAYOUT.hatch.y)], pathI: 0 });
  tick(s, 5.5);
  assert(tiptoeing(s, c));
  assert(lampAsleep(s, lamp) && lamp.powered);
  tick(s, 14);
  assert(s.flags.pillowAt && s.flags.pillowTo === idx(10, 3));
  lou.state = 'idle';
  bedtime(s);
  assert(!lampAsleep(s, lamp));

  const chairs = game();
  chairs.time = 720;
  const bat = chairs.crew[0];
  for (const x of [10, 11]) placeObject(chairs, 'deck', x, 3);
  addObject(chairs, 'bean_bag', 10, 3);
  const favourite = addObject(chairs, 'bean_bag', 11, 3);
  Object.assign(bat, { state: 'toLeisure', useObj: favourite.id, energy: 100 });
  updateCrew(chairs, bat, 0.5);
  assert.equal(bat.favouriteSeats?.bean_bag, favourite.id);
  bat.state = 'idle';
  bat.timer = 0;
  bat.useObj = -1;
  chairs.rng = 1;
  updateCrew(chairs, bat, 0.5);
  assert.equal(bat.useObj, favourite.id);
}

function decoys() {
  const s = game();
  const bucket = addObject(s, 'drip_bucket', 9, 8);
  const sign = addObject(s, 'wet_floor', 9, 8);
  sign.delivered = true;
  sign.expires = s.time;
  updateMallItems(s);
  assert(s.objects.includes(sign));
  bucket.x++;
  markDirty(s);
  updateMallItems(s);
  assert(!s.objects.includes(sign));
  const room = LAYOUT.roomIndex.samgroovy;
  for (const x of [8, 9]) addObject(s, 'raccoon', x, 6);
  getDerived(s);
  revealInspection(s, { kind: 'pest', id: 1, at: s.time, room, x: 8, y: 6, radius: 3, state: 'scheduled', npcId: -1, reason: 'check' });
  assert(s.log.some((l) => l.kind === 'pa' && l.text.includes('breeding pair')));
  assert.equal(s.objects.filter((o) => o.type === 'raccoon').length, 1);
}

function nightClosures() {
  const s = game();
  const day = 22;
  s.time = day * 1440 + 14 * 60;
  s.pools.arcade = s.pools.radiohut = 50;
  s.rooms[LAYOUT.roomIndex.radiohut].vacant = true;
  s.agenda = [{ key: 'inventory', hour: 14 }];
  randomHourly(s, 14);
  const galaxy = LAYOUT.roomIndex.funzone;
  assert.equal(s.flags.inventoryRoom, galaxy);
  assert(s.log.some((l) => l.kind === 'pa' && l.text.includes('Galaxy')));
  assert.equal(s.modals.length, 0);
  const clerk = spawnNpc(s, 'clerk', 34, 9, { route: galaxy, state: 'tending', timer: 15 });
  s.time = (day + 1) * 1440 + 30;
  updateClerk(s, clerk, 0.5, 'night');
  assert.equal(clerk.state, 'tending');
  s.crew[0].nightJob = 'arcade';
  assert.match(jobBlocked(s, s.crew[0], 'arcade')!, /Inventory/);
  assert.equal(planJob(s, s.crew[0]), 'rest');
  const dawn = (s: GameState, d: number) => {
    s.time = d * 1440 + 359.5;
    s.lastDay = d - 1;
    tick(s, 0.5);
  };
  dawn(s, day + 1);
  assert.equal(jobBlocked(s, s.crew[0], 'arcade'), null);
  assert.equal(s.crew[0].nightJob, 'arcade');
  s.time += 8 * 60;
  s.agenda = [{ key: 'maintenance', hour: 14 }];
  randomHourly(s, 14);
  assert.equal(s.flags.fountainUntil, undefined);
  s.time += 4 * 1440;
  s.score = null;
  s.agenda = [{ key: 'maintenance', hour: 14 }];
  randomHourly(s, 14);
  const loaded = deserializeGame(serializeGame(s))!;
  dawn(loaded, day + 6);
  assert.equal(loaded.pools.fountain, 0);
  assert.match(jobBlocked(loaded, loaded.crew[0], 'fountain')!, /Drained/);
  assert.notEqual(loaded.score?.id, 'charity');
  dawn(loaded, day + 7);
  assert.equal(jobBlocked(loaded, loaded.crew[0], 'fountain'), null);
  assert(loaded.pools.fountain > 0);
}

function tipRotation() {
  const s = game();
  s.time = 22 * 1440 + 360;
  s.rng = 0;
  rollNightScore(s);
  assert.equal(s.score?.id, 'docktruck');
  const tip = s.pager!.find((page) => page.id === s.score?.pageId)!;
  assert.match(tip.text, /Zellers.*unlocked/);
  assert(!tip.text.startsWith(s.score.name));
  s.score = null; // The crew finished both hauls before Receiving called.
  const returns = (s: GameState, day: number) => {
    s.time = day * 1440 + 20 * 60;
    s.agenda = [{ key: 'clearance', hour: 20 }];
    randomHourly(s, 20);
  };
  const pallets = s.pools.pallets;
  returns(s, 22);
  assert.equal(s.pools.pallets, pallets);
  returns(s, 23);
  assert.equal(s.pools.pallets, pallets + 50);
  const loaded = deserializeGame(serializeGame(s))!;
  returns(loaded, 29);
  assert.equal(loaded.pools.pallets, pallets + 50);
  returns(loaded, 30);
  assert.equal(loaded.pools.pallets, pallets + 100);
  loaded.rng = 0;
  rollNightScore(loaded);
  assert(loaded.score && loaded.score.id !== 'docktruck');

  const old = JSON.parse(serializeGame(s));
  old.pager.find((p: { id: number }) => p.id === tip.id).text =
    'Unattended Zellers Trailer. A driver left the dock trailer unlocked overnight.';
  delete old.recentScoreIds;
  delete old.flags.lastReturnsDay;
  delete old.flags.returnsPageId;
  const restored = deserializeGame(JSON.stringify(old))!;
  assert.deepEqual(restored.recentScoreIds, ['docktruck']);
  assert.equal(restored.flags.lastReturnsDay, 23);
  assert.equal(activeReturnsPageId(restored), restored.pager!.at(-1)!.id);
  const history = ['docktruck'];
  for (let day = 24; day < 70; day++) {
    restored.time = day * 1440 + 360;
    rollNightScore(restored);
    planDay(restored);
    if (day < 30 || restored.score?.id === 'docktruck') assert(!restored.agenda.some((a) => a.key === 'clearance'));
    if (!restored.score) continue;
    assert(!history.slice(-2).includes(restored.score.id));
    history.push(restored.score.id);
    assert.deepEqual(restored.recentScoreIds, history.slice(-2).reverse());
  }
  assert(history.length >= 12);
  const short = game();
  short.time = 30 * 1440 + 360;
  short.totalEarned = 600;
  short.flags.fountainUntil = short.time + 1440;
  for (const id of ['ebgamez', 'spenceleys']) short.rooms[LAYOUT.roomIndex[id]].vacant = true;
  short.recentScoreIds = ['safe', 'docktruck'];
  rollNightScore(short);
  assert.equal(short.score?.id, 'docktruck');
}

function charityFountain() {
  const s = newGame({ name: 'Ada' }, 'normal', 1);
  s.modals = [];
  s.time = 20 * 1440 + 360;
  s.totalEarned = levelInfo(s, 10).earned;
  s.level = 10;
  const bat = s.crew[0];
  const assign = (crewId: number) => execute(s, { type: 'assignJob', crewId, shift: 'night', job: 'fountain' });
  assert.equal(assign(bat.id), null);
  const normal = jobEstimate(s, bat, 'fountain');
  const before = s.pools.fountain;
  rollNightScore(s);
  assert.equal(s.score?.id, 'charity');
  assert.equal(hotTipTarget(s), 'fountain');
  assert(!offered(s, 'night', 'score'));
  assert.equal(execute(s, { type: 'assignJob', crewId: bat.id, shift: 'night', job: 'score' }), 'Unavailable');
  assert(s.pools.fountain > before);
  const boosted = jobEstimate(s, bat, 'fountain');
  assert.equal(boosted.limit, '$' + s.pools.fountain + ' left tonight');
  assert.deepEqual(boosted.stat, normal.stat);
  assert.notEqual(boosted.yields, normal.yields);
  assert.equal(assign(addCrew(s, makeCandidate(s)).id), null);
  assert.equal(assign(addCrew(s, makeCandidate(s)).id), 'Full');
  assert.equal(staffing(s, bat, 'night', 'fountain').once, false);

  s.time = 21 * 1440 + 30;
  Object.assign(bat, { layer: 0, state: 'working', activeJob: 'fountain', workTimer: 0 });
  const ordinary = forkGame(s);
  ordinary.score = null;
  const pool = s.pools.fountain;
  const cash = s.cash;
  updateCrew(ordinary, ordinary.crew[0], 0.5);
  updateCrew(s, bat, 0.5);
  const caught = Math.round((pool - ordinary.pools.fountain) * 4);
  assert.equal(s.cash - cash, caught);
  assert.equal(s.stats.fountainCash, caught);
  assert.equal(s.pools.fountain, pool - caught);
  assert.equal(s.raids?.fountain?.last, 20);
  const loaded = deserializeGame(serializeGame(s))!;
  assert.equal(loaded.pools.fountain, s.pools.fountain);
  assert.equal(hotTipTarget(loaded), 'fountain');
  loaded.pools.fountain = 1;
  loaded.crew[0].workTimer = 0;
  updateCrew(loaded, loaded.crew[0], 0.5);
  assert.equal(loaded.cash, s.cash + 1);
  assert.equal(loaded.score, null);
  assert.equal(loaded.crew[0].nightJob, 'fountain');
  assert.equal(jobBlocked(loaded, loaded.crew[0], 'fountain'), 'Picked clean');
  assert.equal(jobEstimate(loaded, loaded.crew[0], 'fountain').yields, normal.yields);

  // A save halfway through the former two-haul tip has one unclaimed payout.
  s.pools.fountain = 10;
  Object.assign(s.score!, { cash: 150, usesLeft: 1 });
  Object.assign(bat, { nightJob: 'arcade', nightOrder: { day: 20, job: 'score' }, activeJob: 'score' });
  const old = deserializeGame(serializeGame(s))!;
  assert.equal(old.pools.fountain, 160);
  assert.equal(old.crew[0].activeJob, 'fountain');
  assert.equal(scheduledJob(old, old.crew[0], 'night'), 'fountain');
  old.lastDay = 20;
  old.time = 21 * 1440 + 359.5;
  tick(old, 0.5);
  assert.equal(old.score, null);
  assert.equal(scheduledJob(old, old.crew[0], 'night'), 'arcade');
  assert.equal(scheduledJob(old, old.crew[1], 'night'), 'fountain');
}

function dockReturns() {
  const s = game();
  s.time = 22 * 1440 + 20 * 60;
  const deliver = () => {
    s.agenda = [{ key: 'clearance', hour: 20 }];
    randomHourly(s, 20);
  };
  s.totalEarned = levelInfo(s, JOB.pallets.level).earned - 1;
  deliver();
  assert.equal(s.flags.lastReturnsDay, undefined);
  s.totalEarned++;
  s.pools.pallets = 80;
  s.parts = getDerived(s).partsCap - 10;
  deliver();
  const page = s.pager!.at(-1)!;
  assert.equal(page.from, 'Receiving');
  assert.equal(activeReturnsPageId(s), page.id);
  const loaded = deserializeGame(serializeGame(s))!;
  loaded.time += 5 * 60;
  assert.equal(activeReturnsPageId(loaded), page.id);
  const bat = loaded.crew[0];
  assert.equal(jobEstimate(loaded, bat, 'pallets').limit, '130 parts left tonight');
  assert.equal(execute(loaded, { type: 'assignJob', crewId: bat.id, shift: 'night', job: 'pallets' }), null);
  assert.equal(bat.nightJob, 'pallets');
  loaded.pools.pallets = 1;
  assert.equal(jobEstimate(loaded, bat, 'pallets').limit, '1 part left tonight');
  Object.assign(bat, { layer: 0, state: 'working', activeJob: 'pallets', workTimer: 0 });
  updateCrew(loaded, bat, 0.5);
  assert.equal(loaded.pools.pallets, 0);
  assert.equal(activeReturnsPageId(loaded), undefined);
  assert.equal(jobEstimate(loaded, bat, 'pallets').limit, null);
  s.time = 23 * 1440 + 360;
  assert.equal(activeReturnsPageId(s), undefined);
  assert.equal(jobEstimate(s, s.crew[0], 'pallets').limit, '130 parts left tonight');
  s.time += 6 * 1440 + 14 * 60;
  deliver();
  assert.notEqual(activeReturnsPageId(s), page.id);
  assert.equal(activeReturnsPageId(s), s.pager!.at(-1)!.id);
}

function foodCosts() {
  const feast = game();
  feast.food = 4;
  feast.cash = 12;
  runScript(feast, 55, 12);
  const modal = feast.modals[0];
  assert.equal(modal.choices[0].disabled, undefined);
  assert.equal(modal.choices[0].label, 'Throw a feast (10 food)');
  const choice = { type: 'resolveChoice', modalId: modal.id, choice: 'feast' } as const;
  modal.choices[0].disabled = 'Not enough food';
  const saved = deserializeGame(serializeGame(feast))!;
  const mood = saved.mood;
  assert.equal(execute(saved, choice), null);
  assert.deepEqual([saved.food, saved.cash, saved.mood], [0, 0, mood + 25]);
  assert(execute(saved, choice), 'the same choice cannot be charged twice');

  const queue = game();
  queue.cash = 10;
  queue.food = 9;
  runScript(queue, 55, 12);
  runScript(queue, 85, 19);
  assert.equal(execute(queue, { ...choice, modalId: queue.modals[0].id }), null);
  const dinner = queue.modals[0];
  assert(dinner.choices[0].disabled);
  assert(execute(queue, { type: 'resolveChoice', modalId: dinner.id, choice: 'xmasgary' }));
  assert.deepEqual([queue.cash, queue.food, queue.gary.affinity], [8, 0, 0]);

  for (const [food, cash, remaining, balance] of [[0, 10, 0, 0], [7, 0, 2, 0]]) {
    const s = game();
    Object.assign(s, { food, cash });
    runScript(s, 85, 19);
    assert.equal(execute(s, { type: 'resolveChoice', modalId: s.modals[0].id, choice: 'xmasgary' }), null);
    assert.deepEqual([s.food, s.cash, s.gary.affinity], [remaining, balance, 40]);
  }

  const fries = game();
  const bat = fries.crew[0];
  fries.food = 1;
  fries.cash = 1;
  assert(jobBlocked(fries, bat, 'gary'));
  fries.cash = 2;
  assert.equal(jobBlocked(fries, bat, 'gary'), null);
  assert.equal(execute(fries, { type: 'assignJob', crewId: bat.id, shift: 'night', job: 'gary' }), null);
  assert.deepEqual([fries.food, fries.cash], [1, 2]);
  Object.assign(bat, { layer: 0, state: 'working', activeJob: 'gary', workTimer: 0 });
  updateCrew(fries, bat, 0.5);
  assert.deepEqual([fries.food, fries.cash], [0, 0]);
  assert(fries.gary.affinity > 0);
}

function eventChoices() {
  const s = game();
  const c = s.crew[0];
  const saturday = 22;
  s.time = saturday * 1440 + 13 * 60;
  assert.equal(placeObject(s, 'deck', 10, 3), null);
  assert.equal(placeObject(s, 'deck', 11, 3), null);
  const choose = (s: GameState, index = 0) => {
    const m = s.modals[0];
    assert.equal(execute(s, { type: 'resolveChoice', modalId: m.id, choice: m.choices[index].action }), null);
  };
  // Leave just one unseen scene to exercise the ordinary time, store and Bat checks.
  const draw = (key: string, hour = 13) => {
    for (const id of HIJINX_KEYS) if (id !== key) s.flags[`hjx_${id}`] = dayOf(s.time);
    startHijinx(s, hour);
    return s.modals[0]?.art;
  };
  assert.equal(draw('floorModel'), 'floorModel');
  const cash = s.cash;
  const salvage = deserializeGame(serializeGame(s))!;
  choose(salvage, 1);
  assert.equal(salvage.parts, s.parts + 8);
  assert.equal(salvage.objects.length, 0);
  choose(s);
  assert.equal(s.cash, cash);
  assert.equal(s.objects[0].type, 'futon');
  assert(c.wishDone);
  assert.equal(draw('floorModel'), undefined);
  s.modals = [];
  delete s.flags.hjx_workshop;
  c.handy = 1;
  c.xp.handy = 500;
  const energy = c.energy;
  assert.equal(draw('workshop'), 'workshop');
  assert.match(s.modals[0].choices[0].label, /20 Energy/);
  assert.doesNotMatch(s.modals[0].choices[0].label, /Handy/);
  choose(s);
  assert.equal(c.energy, energy - 20);
  assert.equal(c.handy, 2);
  assert.equal(c.xp.handy, 40);
  c.layer = 0;
  delete s.flags.hjx_openMic;
  c.charm = 2;
  assert.equal(draw('openMic', 18), 'openMic');
  assert.equal(s.modals[0].choices[0].label, 'Sing');
  const flop = deserializeGame(serializeGame(s))!;
  flop.rng = 4;
  s.rng = 7;
  choose(flop);
  choose(s);
  assert(s.cash > cash);
  assert.equal(flop.cash, cash);
  assert.equal(flop.mood, s.mood - 4);
  assert.doesNotMatch(flop.log.at(-1)!.text, /Mood/);
  assert.equal(flop.crew[0].xp.charm, 240);
  assert.equal(c.xp.charm, 240);
  for (let i = 0; i < 2; i++) {
    Object.assign(c, { layer: 0, dayJob: 'busk', state: 'working', activeJob: 'busk', workTimer: 0 });
    updateCrew(s, c, 0.5);
    assert.equal(!!c.regularOnFloor, i === 1);
    s.time += 1440;
  }
  delete s.flags.hjx_employee;
  c.heat = 0;
  c.sprite = 'char.crew.drifter.f';
  assert.equal(draw('employee'), 'employee');
  choose(s);
  assert.equal(c.heat, 15);
  const restored = deserializeGame(serializeGame(s))!;
  assert.equal(restored.objects.find((o) => o.type === 'portrait')?.portrait?.sprite, c.sprite);
}

function encounterRotation() {
  const s = game();
  s.time = 22 * 1440 + 13 * 60;
  for (const id of HIJINX_KEYS) s.flags[`hjx_${id}`] = 22;
  delete s.flags.hjx_hotdog;
  startHijinx(s, 13);
  assert.equal(s.modals.shift()?.art, 'hotdog');
  const resumed = deserializeGame(serializeGame(s))!;
  resumed.time += 20 * 1440;
  startHijinx(resumed, 13);
  assert.equal(resumed.modals.length, 0);
  resumed.time += 1440;
  for (const id of HIJINX_KEYS) if (!['hotdog', 'vent'].includes(id)) resumed.flags[`hjx_${id}`] = 43;
  startHijinx(resumed, 13);
  assert.equal(resumed.modals[0].art, 'vent');
  assert.match(resumed.modals[0].body, /friend/);
  resumed.modals = [];
  startHijinx(resumed, 13);
  assert.equal(resumed.modals.length, 0);
  const later = deserializeGame(serializeGame(resumed))!;
  later.time += 21 * 1440;
  for (const id of HIJINX_KEYS) if (!['hotdog', 'vent'].includes(id)) later.flags[`hjx_${id}`] = 64;
  startHijinx(later, 13);
  assert.equal(later.modals.length, 0);
  later.flags.owner = 1;
  startHijinx(later, 13);
  assert.equal(later.modals[0].art, 'vent');
}

function hijinxWarnings() {
  const s = game();
  s.time = 22 * 1440 + 720;
  const c = s.crew[0];
  c.layer = 0;
  c.traits = [];
  c.heat = 85;
  const label = (key: string, index: number) => {
    assert(forceHijinx(s, key));
    return s.modals.pop()!.choices[index].label;
  };
  assert.doesNotMatch(label('pretzel', 0), /arrest/i);
  assert.match(label('hotdog', 0), /spot at night/i);
  assert.match(label('mannequin', 1), /arrest/i);
  s.flags.crackdownUntil = s.time + 60;
  assert.match(label('pretzel', 0), /arrest/i);
  resolveHijinx(s, 'pretzel', 0, c.id);
  assert.equal(c.state, 'away');
  const pet = game();
  pet.parts = 2;
  assert(forceHijinx(pet, 'ferret'));
  assert.match(pet.modals[0].choices[0].label, /−2 parts/);
  resolveHijinx(pet, 'ferret', 0, pet.crew[0].id);
  assert.equal(pet.parts, 0);
}

function favors() {
  const s = game();
  const c = s.crew[0];
  s.time = 22 * 1440 + 12 * 60;
  s.rng = 7;
  resolveHijinx(s, 'pretzel', 0, c.id);
  resolveHijinx(s, 'vent', 1, c.id);
  const later = deserializeGame(serializeGame(s))!;
  later.time += 2 * 1440;
  later.food = 0;
  pretzelDelivery(later);
  patrolNote(later);
  assert.equal(later.food, 0);
  assert.equal(later.flags.patrolMapUntil, undefined);
  later.time += 1440;
  patrolNote(later);
  patrolNote(later);
  assert.equal(later.flags.patrolMapUntil, 26 * 1440 + 360);
  assert.equal(later.log.filter((l) => l.kind === 'phone' && l.text.includes('patrol route')).length, 1);
  later.food = getDerived(later).foodCap - 1;
  pretzelDelivery(later);
  assert.equal(later.food, getDerived(later).foodCap);
  later.food = 0;
  pretzelDelivery(later);
  assert.equal(later.food, 0);
  later.time += 7 * 1440;
  pretzelDelivery(later);
  assert.equal(later.food, 3);
}

export function checkEncounters() {
  fullHouse();
  nightClosures();
  tipRotation();
  charityFountain();
  dockReturns();
  foodCosts();
  eventChoices();
  encounterRotation();
  hijinxWarnings();
  favors();
  ebayReceipts();
  callbacks();
  reunions();
  housemates();
  decoys();
}
