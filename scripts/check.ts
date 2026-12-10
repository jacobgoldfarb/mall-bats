import { newGame, loadGame, saveGame, hasSave, clearSave, SAVE_VERSION, listSlots, slotInfo, canLoad, firstEmptySlot, latestSlot } from '../src/game/create';
import { callOff, coverState, jobBlocked, planJob } from '../src/game/crew';
import { TENANT_RENT, dailyTenantRent, isOwner, keepPlaying, leaseTenant, resolveAuction, tenants } from '../src/game/ending';
import { SALVAGE_STOCK, closeStore, planDay, rollNightScore, runScript, salvaging } from '../src/game/events';
import { moodStatBonus, serveMeal } from '../src/game/needs';
import { GUIDE_LEN } from '../src/game/objectives';
import { knockCeiling } from '../src/game/npc';
import { resolveHijinx } from '../src/game/hijinx';
import { coverInspection, forecastInspection, garyCanCover, scheduleInspection } from '../src/game/inspect';
import { LAYOUT, idx } from '../src/game/layout';
import { auctionBid, suspicionDecay } from '../src/game/ops';
import { buildCost, demolishAt, moveObject, placeObject, tick, upgradeObject } from '../src/game/sim';
import type { GameState, Inspection } from '../src/game/state';
import { AUCTION_DAY, dayOf } from '../src/game/time';

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  },
});

let failed = 0;

function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    console.log(`ok  ${name}`);
    return;
  }
  failed++;
  console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
}

function near(name: string, got: number, expected: number) {
  check(name, Math.abs(got - expected) < 1e-9, `got ${got}, expected ${expected}`);
}

function game(seed = 1): GameState {
  const s = newGame({ name: 'Ada' }, 'normal', seed);
  s.modals = [];
  return s;
}

function placement() {
  const s = game();
  const start = s.cash;
  check('deck must touch territory', placeObject(s, 'deck', 12, 3) === 'Must connect to your territory');
  check('bag needs a deck', placeObject(s, 'sleeping_bag', 10, 3) === 'Needs a plywood deck');
  check('deck beside the hatch', placeObject(s, 'deck', 10, 3) === null);
  check('bag on that deck', placeObject(s, 'sleeping_bag', 10, 3) === null);
  near('cash after deck and bag', s.cash, start - 6 - 15);

  check('demolish pays 60% of the bag', demolishAt(s, 10, 3) === null && s.cash === start - 6 - 15 + 9 && s.objects.length === 0);

  const bat = s.crew[0];
  bat.x = 10.2;
  bat.y = 3.2;
  bat.layer = 1;
  check('occupied deck stays', demolishAt(s, 10, 3) === 'Someone is standing there' && s.deck[idx(10, 3)] === 1);
  bat.x = 9.5;
  check('empty deck refunds $3', demolishAt(s, 10, 3) === null && s.deck[idx(10, 3)] === 0 && s.cash === start - 6 - 15 + 9 + 3);
  check('bare tile demolishes nothing', demolishAt(s, 10, 3) === 'Nothing to remove');
}

function jobs() {
  const s = game();
  const bat = s.crew[0];
  check('returns is locked at level 1', jobBlocked(s, bat, 'returns') === 'Unlocks at Level 4');
  s.pools.fountain = 0;
  check('an empty pool is picked clean', jobBlocked(s, bat, 'fountain') === 'Picked clean for today');
  check('fountain is open when the pool has coins', (s.pools.fountain = 60) === 60 && jobBlocked(s, bat, 'fountain') === null);
}

function suspicion() {
  const fresh = game();
  fresh.suspicion = 40;
  near('normal clean-night decay', suspicionDecay(fresh, true), 1.5 + 1.5 + 2);
  near('normal spotted-night decay', suspicionDecay(fresh, false), 1.5 + 2);
  fresh.difficulty = 'easy';
  near('easy spotted-night decay', suspicionDecay(fresh, false), 2.6 + 2);
  fresh.difficulty = 'hard';
  near('hard clean-night decay', suspicionDecay(fresh, true), 1.0 + 1.5 + 2);

  for (const clean of [true, false]) {
    const s = game();
    s.time = 1799.9;
    s.lastDay = 0;
    s.suspicion = 20;
    s.spottedTonight = !clean;
    s.crew[0].state = 'sleeping';
    const expected = 20 - suspicionDecay(s, clean);
    tick(s, 0.2);
    near(`6:00 AM applies ${clean ? 'clean' : 'spotted'} decay`, s.suspicion, expected);
  }
}

function inspectionAt(s: GameState, kind: Inspection['kind']): Inspection {
  return { id: 1, room: 0, x: 10, y: 3, radius: 0, kind, at: 0, state: 'scheduled', npcId: -1, reason: 'check' };
}

function inspections() {
  const home = game();
  placeObject(home, 'deck', 10, 3);
  placeObject(home, 'sleeping_bag', 10, 3);
  const stashed = forecastInspection(home, inspectionAt(home, 'complaint'));
  check('a Bat at home stashes a portable', stashed.verdict === 'search' && stashed.crewHome && stashed.stashed.length === 1 && stashed.confiscated.length === 0 && stashed.deckTiles.length === 0 && stashed.value === 0);

  const carry = game();
  carry.cash = 1000;
  placeObject(carry, 'deck', 10, 3);
  placeObject(carry, 'deck', 11, 3);
  placeObject(carry, 'futon', 10, 3);
  placeObject(carry, 'tv', 11, 3);
  const carried = forecastInspection(carry, { ...inspectionAt(carry, 'complaint'), radius: 2 });
  check('one Bat at home carries the priciest big item out', carried.stashed.map((o) => o.type).join() === 'tv' && carried.confiscated.map((o) => o.type).join() === 'futon');

  home.crew[0].layer = 0;
  const caught = forecastInspection(home, inspectionAt(home, 'complaint'));
  check('nobody home means the bag and the deck are found', !caught.crewHome && caught.confiscated.length === 1 && caught.deckTiles.length === 1 && caught.value === 15 + 6);

  const decoy = game();
  placeObject(decoy, 'deck', 10, 3);
  placeObject(decoy, 'raccoon', 10, 3);
  check('a complaint blames the raccoon', forecastInspection(decoy, inspectionAt(decoy, 'complaint')).verdict === 'raccoon');
  check('the fire marshal ignores the raccoon', forecastInspection(decoy, inspectionAt(decoy, 'fire')).verdict === 'search');
}

function decoys() {
  const s = game();
  const room = LAYOUT.roomAt[idx(10, 3)];
  near('a first raccoon costs $25', buildCost(s, 'raccoon', 10, 3), 25);
  s.rooms[room].decoys = 1;
  near('a second raccoon above the same store costs $40', buildCost(s, 'raccoon', 10, 3), 40);
  near('other stores still pay $25', buildCost(s, 'raccoon', 30, 6), 25);
}

function queue() {
  const s = game();
  s.time = 2 * 1440 + 12 * 60;
  const a = scheduleInspection(s, LAYOUT.roomIndex['corridor'], 'complaint', 'a');
  const b = scheduleInspection(s, LAYOUT.roomIndex['hotspot'], 'power', 'b');
  check('two inspections land on different mornings', !!a && !!b && dayOf(b.at) === dayOf(a.at) + 1);
}

function shifts() {
  const s = game();
  s.time = 23 * 60;
  const bat = s.crew[0];
  bat.nightJob = 'fountain';
  s.pools.fountain = 0;
  check('a picked-clean job means rest', planJob(s, bat) === 'rest');
  s.pools.fountain = 60;
  check('the main job wins when it has coins', planJob(s, bat) === 'fountain');
  callOff(s, bat);
  check('calling a Bat off rests them for the shift', planJob(s, bat) === 'rest' && bat.nightJob === 'fountain');
  s.time += 1440;
  check('the call-off ends with the shift', planJob(s, bat) === 'fountain');
  bat.energy = 5;
  check('an exhausted Bat refuses work', planJob(s, bat) === 'rest');
}

function reportAt(s: GameState, room: number) {
  s.rooms[room].complaint = 101;
  tick(s, 1);
}

function stores() {
  const s = game();
  s.time = 3 * 1440 + 12 * 60;
  s.lastDay = dayOf(s.time - 360);
  const room = LAYOUT.roomIndex['hotspot'];
  const before = s.mallHealth;
  const susBefore = s.suspicion;
  for (let k = 0; k < 3; k++) reportAt(s, room);
  check('store complaint schedules maintenance without raising suspicion directly', s.inspections.some((i) => i.room === room && i.kind === 'complaint') && s.suspicion === susBefore);
  check('three reports leave the store open', !s.rooms[room].vacant && s.rooms[room].strain >= 2.9);
  reportAt(s, room);
  check('a fourth report breaks the lease', s.rooms[room].vacant && s.mallHealth < before);

  // Cover state transitions
  const bat = s.crew[0];
  bat.heat = 10;
  const c0 = coverState(bat);
  bat.heat = 30;
  const c1 = coverState(bat);
  bat.heat = 65;
  const c2 = coverState(bat);
  check('cover state transitions clean -> noticed -> wanted', c0 === 'clean' && c1 === 'noticed' && c2 === 'wanted');

  const lockdown = game();
  lockdown.time = s.time;
  lockdown.lastDay = s.lastDay;
  lockdown.suspicion = 85;
  reportAt(lockdown, LAYOUT.roomIndex['ebgamez']);
  check('a store report in Lockdown brings a police sweep', lockdown.inspections.some((i) => i.kind === 'sweep'));
}

function moving() {
  const s = game();
  placeObject(s, 'deck', 10, 3);
  placeObject(s, 'deck', 11, 3);
  placeObject(s, 'sleeping_bag', 10, 3);
  const bag = s.objects[0];
  const cash = s.cash;
  check('moving a bag is free', moveObject(s, bag, 11, 3) === null && bag.x === 11 && s.cash === cash);
  check('moving onto bare ceiling fails', moveObject(s, bag, 20, 3) === 'Needs a plywood deck');
}

function saves() {
  store.clear();
  const s = newGame({ name: 'Ada' }, 'hard', 42);
  s.modals = [];
  placeObject(s, 'deck', 10, 3);
  placeObject(s, 'sleeping_bag', 10, 3);
  s.cash = 77;
  s.crew[0].awayUntil = Infinity;
  check('no saves at first', !hasSave() && listSlots().every((i) => i === null) && firstEmptySlot() === 1);
  check('saving to slot 2 works', saveGame(s, 2));
  check('only slot 2 has a save', hasSave(2) && !hasSave(1) && !hasSave(3) && firstEmptySlot() === 1);
  const info = slotInfo(2);
  check('the slot summary names the player', !!info && info.name === 'Ada' && info.cash === 77 && info.difficulty === 'hard' && info.slot === 2 && canLoad(info));

  const loaded = loadGame(2);
  check(
    'load keeps cash, seed, deck, bag, and an infinite bail',
    !!loaded && loaded.cash === 77 && loaded.seed === 42 && loaded.difficulty === 'hard' && loaded.version === SAVE_VERSION && loaded.deck[idx(10, 3)] === 1 && loaded.objects.length === 1 && loaded.objects[0].type === 'sleeping_bag' && loaded.crew[0].name === 'Ada' && loaded.crew[0].awayUntil === Infinity,
  );
  check('an empty slot loads nothing', loadGame(1) === null);

  const b = newGame({ name: 'Bo' }, 'easy', 7);
  b.cash = 5;
  saveGame(b, 1);
  saveGame(s, 3);
  check('slots stay separate', loadGame(1)!.playerName === 'Bo' && loadGame(2)!.playerName === 'Ada' && firstEmptySlot() === null);
  for (const n of [1, 2]) store.set(`dropceiling.save.slot${n}.meta`, JSON.stringify({ ...slotInfo(n), savedAt: n }));
  check('the latest save is the newest one', latestSlot()?.slot === 3);

  const key = 'dropceiling.save.slot2';
  const old = JSON.parse(store.get(key)!);
  old.version = 4;
  for (const c of old.crew) delete c.calledOff;
  delete old.ladder;
  store.set(key, JSON.stringify(old));
  const upgraded = loadGame(2);
  check('a version 4 save upgrades', !!upgraded && upgraded.version === SAVE_VERSION && upgraded.crew[0].calledOff === '' && Array.isArray(upgraded.ladder));

  const broken = JSON.parse(store.get(key)!);
  broken.version = SAVE_VERSION + 1;
  store.set(key, JSON.stringify(broken));
  check('a different save version is refused', loadGame(2) === null && hasSave(2));
  store.set(key, '{not json');
  check('a corrupt save is refused', loadGame(2) === null);

  clearSave(2);
  check('clear removes only that slot', !hasSave(2) && loadGame(2) === null && hasSave(1) && hasSave(3) && firstEmptySlot() === 2);

  store.clear();
  store.set('dropceiling.save.v1', JSON.stringify(s));
  check('an old single save moves into slot 1', hasSave(1) && loadGame(1)?.playerName === 'Ada' && !store.has('dropceiling.save.v1'));
  store.clear();
  saveGame(b, 1);
  store.set('dropceiling.save.v1', JSON.stringify(s));
  check('an old single save takes the first free slot', slotInfo(2)?.name === 'Ada' && slotInfo(1)?.name === 'Bo');
  store.clear();
}

function atSixAM(s: GameState) {
  s.time = 1799.9;
  s.lastDay = 0;
  tick(s, 0.2);
}

function hijinx() {
  const pet = game();
  pet.flags.ferret = 1;
  pet.food = 0;
  tick(pet, 1);
  check('Bandit moves into the ceiling', !!pet.pet && pet.pet.layer === 1);
  atSixAM(pet);
  check('Bandit brings home 1 food in the morning', pet.food === 1, `food ${pet.food}`);

  const hung = game();
  placeObject(hung, 'deck', 10, 3);
  resolveHijinx(hung, 'hotdog', 2, hung.crew[0].id);
  check('hanging the hot dog puts it on the plywood', hung.objects.some((o) => o.type === 'hotdog' && o.x === 10 && o.y === 3));

  const worn = game();
  placeObject(worn, 'deck', 10, 3);
  const bat = worn.crew[0];
  resolveHijinx(worn, 'hotdog', 0, bat.id);
  check('wearing the hot dog suit is a costume', bat.costume?.id === 'hotdog');
  bat.costume!.until = 0;
  atSixAM(worn);
  check('a worn-out suit ends up hanging in the ceiling', !bat.costume && worn.objects.some((o) => o.type === 'hotdog'));
}

function ending() {
  const won = game();
  const bid = auctionBid(won);
  won.cash = bid + 5000;
  resolveAuction(won);
  check('winning ends the run with a cutscene', !!won.over?.won && !!won.over.endless && (won.over.scenes?.length ?? 0) > 0);
  near('the Bats pay a dollar over the bid', won.cash, 4999);

  keepPlaying(won);
  check('keep playing reopens the run as owners', won.over === null && isOwner(won));
  const open = tenants(won);
  const before = won.cash;
  won.time = (AUCTION_DAY + 1) * 1440 + 359.9;
  won.lastDay = dayOf(won.time - 360);
  tick(won, 0.2);
  check('owners play past the auction', won.over === null, won.over?.title);
  check('open stores pay rent at 6 AM', open > 0 && won.cash - before >= open * TENANT_RENT, `got ${won.cash - before}, ${open} stores`);

  const late = game();
  late.time = (AUCTION_DAY + 1) * 1440 + 359.9;
  late.lastDay = dayOf(late.time - 360);
  tick(late, 0.2);
  check('without the mall the run ends after the auction', late.over?.title === 'TIME UP');

  const lost = game();
  lost.cash = auctionBid(lost) - 100;
  resolveAuction(lost);
  check('losing the auction has no endless mode', !!lost.over && !lost.over.won && !lost.over.endless && (lost.over.scenes?.length ?? 0) > 0);

  const tie = game();
  tie.cash = auctionBid(tie);
  resolveAuction(tie);
  check('exact tie explains being $1 short', !!tie.over && !tie.over.won && tie.over.text.includes('$1 short'));

  won.suspicion = 100;
  tick(won, 0.2);
  check('owners can still be shut down', won.over?.title === 'CONDEMNED' && !won.over.endless);
}

function newSystems() {
  // Deck bridge protection
  const bridge = game();
  placeObject(bridge, 'deck', 10, 3);
  placeObject(bridge, 'deck', 11, 3);
  check('cannot demolish bridge deck connecting home', demolishAt(bridge, 10, 3) === 'Would cut off part of home');
  check('can demolish tip deck', demolishAt(bridge, 11, 3) === null);

  // Move blocked inside scheduled inspection for non-portable items
  const mv = game();
  mv.cash = 1000;
  mv.parts = 100;
  placeObject(mv, 'deck', 10, 3);
  placeObject(mv, 'deck', 11, 3);
  placeObject(mv, 'tv', 10, 3);
  const tv = mv.objects[0];
  scheduleInspection(mv, LAYOUT.roomAt[idx(10, 3)], 'complaint', 'noise', { x: 10, y: 3 });
  check('cannot teleport non-portable item out of scheduled inspection', moveObject(mv, tv, 11, 3) !== null);

  // Insider Gary cannot cover Fire Marshal or Police Sweep
  const gary = game();
  gary.gary.insider = true;
  const fire = scheduleInspection(gary, LAYOUT.roomIndex['corridor'], 'fire', 'fire');
  const comp = scheduleInspection(gary, LAYOUT.roomIndex['hotspot'], 'complaint', 'noise');
  check('insider Gary cannot cancel fire marshal', !!fire && !garyCanCover(gary, fire));
  check('insider Gary can cancel routine complaint', !!comp && garyCanCover(gary, comp));
  if (comp) coverInspection(gary, comp);
  check('covering routine inspection marks it done', comp?.state === 'done');

  // Pet Palace decoy perk
  const pet = game();
  const petRi = LAYOUT.roomIndex['petpalace'];
  pet.rooms[petRi].decoys = 3;
  near('Pet Palace raccoons always cost $25', buildCost(pet, 'raccoon', 26, 20), 25);

  // Upgrade object
  const up = game();
  up.cash = 1000;
  up.parts = 100;
  placeObject(up, 'deck', 10, 3);
  placeObject(up, 'workbench', 10, 3);
  const wb = up.objects[0];
  check('workbench upgrades with parts and cash', upgradeObject(up, wb) === null && !!wb.upgraded);

  // Live cash banking during work
  const live = game();
  live.time = 23 * 60;
  const bat = live.crew[0];
  bat.layer = 0;
  bat.x = LAYOUT.spots.fountain.x + 0.5;
  bat.y = LAYOUT.spots.fountain.y + 0.5;
  bat.nightJob = 'fountain';
  bat.activeJob = 'fountain';
  bat.state = 'working';
  bat.workTimer = 0.2;
  const cashBefore = live.cash;
  tick(live, 0.5);
  check('cash hits the bank immediately on work cycle', live.cash > cashBefore && bat.layer === 0, `before ${cashBefore}, after ${live.cash}`);

  // The Throne upgrades high-mood bonus from best stat to all stats
  const king = game();
  king.cash = 3000;
  king.parts = 100;
  king.mood = 90;
  const sumBonus = () => (['stealth', 'charm', 'handy'] as const).reduce((sum, k) => sum + moodStatBonus(king, king.crew[0], k), 0);
  check('without the Throne only best stat gets high-mood bonus', sumBonus() === 1);
  placeObject(king, 'deck', 10, 3);
  placeObject(king, 'deck', 11, 3);
  placeObject(king, 'splice', 10, 3);
  placeObject(king, 'throne', 11, 3);
  check('The Throne grants +1 all stats at high mood', sumBonus() === 3);

  // Nightly score & Endless mode tenant leasing
  const sc = game();
  sc.time = 6 * 1440 + 6 * 60;
  rollNightScore(sc);
  check('nightly score waits until Level 3', !sc.score);
  sc.totalEarned = 600;
  rollNightScore(sc);
  check('nightly score spawns after Day 4 at Level 3', !!sc.score && sc.score.usesLeft > 0);

  const own = game();
  own.cash = auctionBid(own) + 5000;
  resolveAuction(own);
  keepPlaying(own);
  closeStore(own, 'samgroovy');
  const rentBefore = dailyTenantRent(own);
  check('owner can lease vacant store to custom tenant', leaseTenant(own, LAYOUT.roomIndex['samgroovy'], 'lasertag') === null && dailyTenantRent(own) === rentBefore + 60);

  // Asbestos sign places directly on ceiling plywood and deters inspection
  const asb = game();
  asb.cash = 500;
  placeObject(asb, 'deck', 10, 3);
  check('asbestos warning sign places on ceiling plywood', placeObject(asb, 'asbestos', 10, 3) === null);
  check('asbestos sign deters nearby inspection immediately', forecastInspection(asb, inspectionAt(asb, 'complaint')).verdict === 'sign');

  // Ceiling knock lures nearest patrolling guard at night
  const kn = game();
  kn.time = 23 * 60;
  placeObject(kn, 'deck', 10, 3);
  tick(kn, 1);
  const guard = kn.npcs.find((n) => n.kind === 'guard');
  if (guard) {
    guard.x = 14.5;
    guard.y = 3.5;
    guard.state = 'patrol';
  }
  check('ceiling knock lures nearby guard at night', knockCeiling(kn, 10, 3) === null && guard?.state === 'investigate');
  check('ceiling knock respects cooldown', knockCeiling(kn, 10, 3) !== null);
}

function guide() {
  const news = (s: GameState) => s.modals.filter((m) => m.title === 'NORTHGATE MALL IN FORECLOSURE').length;

  const s = game();
  s.cash = 500;
  s.parts = 50;
  const built = [
    ...[[10, 3], [11, 3], [12, 3], [10, 2], [11, 2], [12, 2]].map(([x, y]) => placeObject(s, 'deck', x, y)),
    placeObject(s, 'sleeping_bag', 10, 2),
    placeObject(s, 'splice', 12, 2),
    placeObject(s, 'lamp', 11, 2),
  ];
  check('the guide setup builds', built.every((r) => r === null), built.filter(Boolean).join('; '));
  s.flags.firstHaul = 1;
  tick(s, 1);
  check('finishing the guide brings the news', s.objective >= GUIDE_LEN && news(s) === 1, `step ${s.objective}/${GUIDE_LEN}, news ${news(s)}`);
  runScript(s, 4, 9);
  check('Day 4 does not repeat the news', news(s) === 1, `news ${news(s)}`);

  const slow = game();
  runScript(slow, 4, 9);
  check('Day 4 brings the news to an unfinished guide', news(slow) === 1 && !!slow.flags.auctionKnown);
}

function determinism() {
  const play = (seed: number) => {
    const s = game(seed);
    tick(s, 12);
    return JSON.stringify(s);
  };
  const a = play(7);
  check('the same seed plays the same 12 minutes', a === play(7));
  check('a different seed diverges', a !== play(8));
}

function orchestration() {
  const closed = game();
  const stock = closed.pools.stockroom ?? 0;
  closeStore(closed, 'samgroovy');
  check('a closed store fills the stockroom', closed.pools.stockroom === stock + SALVAGE_STOCK && salvaging(closed));
  closed.time += 3 * 1440 + 1;
  check('the salvage is gone after three days', !salvaging(closed));

  let theaters = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = game(seed);
    s.crew[0].dayJob = 'busk';
    runScript(s, 9, 15);
    if (s.ladder[0]?.candidate.archetype === 'theater') theaters++;
  }
  check('busking tends to attract a Theater Kid', theaters >= 8, `${theaters}/20`);

  const naps = (affinity: number) => {
    const s = game();
    s.time = 10 * 1440 + 6 * 60;
    s.crew.push({ ...s.crew[0], id: 999 });
    s.gary.affinity = affinity;
    let n = 0;
    for (let i = 0; i < 400; i++) {
      planDay(s);
      if (s.agenda.some((a) => a.key === 'garynap')) n++;
    }
    return n;
  };
  const strangers = naps(0);
  const friends = naps(60);
  check('a well-fed Gary naps more often', friends > strangers * 2, `${friends} vs ${strangers}`);

  const spooky = game();
  spooky.crew[0].heat = 60;
  runScript(spooky, 30, 9);
  check('Halloween names the Bat it let off the hook', spooky.crew[0].heat === 0 && spooky.log.some((l) => l.text.includes(`past ${spooky.crew[0].name}`)));

  const hungry = game();
  hungry.food = 0;
  serveMeal(hungry);
  serveMeal(hungry);
  check('an empty stash points at free food once', hungry.log.filter((l) => l.text.includes('Tan Tan Wok')).length === 1);
}

placement();
jobs();
suspicion();
inspections();
decoys();
queue();
shifts();
stores();
moving();
saves();
hijinx();
ending();
guide();
determinism();
orchestration();
newSystems();

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log('all checks passed');
