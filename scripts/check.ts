import { checkDialogue } from './check-dialogue';
import { tileWarning, visitQueue } from '../src/render/visitPreview';
import { checkInspections } from './check-inspections';
import { checkDiagnostics } from './check-diagnostics';
import { checkCharacterArt } from './check-character-art';
import { checkRendering } from './check-rendering';
import { checkSprites } from './check-sprites';
import { checkSaveRecovery } from './check-saves';
import { checkAnalytics } from './check-analytics';
import { checkArchitecture } from './check-architecture';
import { runtime } from '../src/game/engine/runtime';
import { deserializeGame, forkGame, serializeGame } from '../src/game/serialization';
import { checkTransitions } from './check-transitions';
import { checkPhone } from './check-phone';
import { checkLessons } from './check-lessons';
import { checkKingdom } from './check-kingdom';
import { checkHomeDetails } from './check-home';
import { checkGary } from './check-gary';
import { checkMallDetails } from './check-mall';
import { checkEncounters } from './check-encounters';
import { zellersStock } from '../src/render/departments';
import { weatherAt } from '../src/game/weather';
import { ARCHETYPES, levelInfo } from '../src/game/defs';
import { addCrew, makeCandidate } from '../src/game/recruit';
import { daylight, moonPhase } from '../src/render/daylight';
import { dragTiles, openingDeck, suggestDeck, suggestFurnishing, previewDrag, previewPlacement, visitDrag } from '../src/render/placement';
import { BPM, gameScene, measure, scoreStep, type Cue } from '../src/audio/score';
import { Rotation } from '../src/audio/tapes';
import { soundField } from '../src/audio/world';
import { isoX, isoY } from '../src/render/iso';
import { newGame, SAVE_VERSION } from '../src/game/create';
import { loadGame, saveGame, hasSave, clearSave, listSlots, slotInfo, canLoad, firstEmptySlot, latestSlot } from '../src/platform/saves';
import { execute, offered } from '../src/game/commands';
import { orderDay, scheduledJob, setAssignment, upcomingShift } from '../src/game/orders';
import { ACCESS_CREW, ACCESS_SHOPPER, ACCESS_STAFF, setDeckTile, revalidateRoutes, findPath, mallWalkable, markDirty, previewPower,
  getDerived, roomTiles } from '../src/game/world';
import { shiftHours, shiftStatus, jobEstimate } from '../src/game/jobs';
import { moveAgent, assignedJob, crewCaught, crewLeaves, freeSpace, saleTerms, updateCrew, callOff, coverState, guardCatch, jobBlocked,
  jobTarget, planJob } from '../src/game/crew';
import { TENANT_RENT, dailyTenantRent, isOwner, keepPlaying, leaseTenant, resolveAuction, tenants } from '../src/game/ending';
import { randomHourly, offerCandidate, showVisitor, SALVAGE_STOCK, closeStore, dailyCandidates, planDay, resolveModal, rollNightScore,
  runScript, salvaging } from '../src/game/events';
import { moodReport, moodStatBonus, serveMeal } from '../src/game/needs';
import { guideShift, openingPrompt } from '../src/ui/opening';
import { guideStep, objectiveProgress } from '../src/game/objectives';
import { banditForage, updateBandit, visibleBandit } from '../src/game/bandit';
import { courtSound, finishSale, isCooking, startVisit } from '../src/game/retail';
import { ensureStaff, startInspector, knockCeiling, knockTargetError, spawnNpc, updateNpcs } from '../src/game/npc';
import { resolveHijinx } from '../src/game/hijinx';
import { finding, takeCover, sweepCrew, HAUL_ENERGY, revealInspection, setLightsOut, coverInspection, forecastInspection, garyCanCover,
  scheduleInspection } from '../src/game/inspect';
import { LAYOUT, idx, W, N, C_OPEN, C_NONE } from '../src/game/layout';
import { storefront } from '../src/game/storefronts';
import { auctionBid, canAfford, clearFeedback, log, phone, suspicionDecay } from '../src/game/ops';
import { moveCost, buildCost, removalCash, powerProjected, noiseCoverFactor, demolishAt, moveObject, openPopup, popupWalkIns, placeObject,
  tick, upgradeObject } from '../src/game/sim';
import type { GameState, Inspection } from '../src/game/state';
import { startDay, mallHours, AUCTION_DAY, dayOf, phaseAt } from '../src/game/time';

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

function storefrontPricing() {
  const far = LAYOUT.roomIndex.samgroovy;
  const middle = LAYOUT.roomIndex.blockbusted;
  const front = LAYOUT.roomIndex.claire;
  const s = game();
  const c = s.crew[0];
  s.time = 75 * 1440 + 720;
  const net = (i: number) => popupWalkIns(s, i) - storefront(i).rent;
  check('a shorter walk buys higher holiday walk-in income after rent',
    storefront(front).cost > storefront(middle).cost && storefront(middle).cost > storefront(far).cost
      && net(front) > net(middle) && net(middle) > net(far));
  const base = saleTerms(s, c, 'popup', 1);
  const kiosk = saleTerms(s, c, 'kiosk', 1);
  s.rooms[front].vacant = true;
  s.cash = storefront(front).cost - 1;
  check('a dollar short leaves the premium storefront vacant', !!openPopup(s, front)
    && s.business.popupRoom < 0 && s.cash === storefront(front).cost - 1);
  s.cash += 1 + storefront(front).rent;
  check('opening a front shop charges the quoted lease', openPopup(s, front) === null && s.cash === storefront(front).rent);
  check('location boosts staffed sales only at the pop-up', saleTerms(s, c, 'popup', 1).multiplier > base.multiplier
    && saleTerms(s, c, 'kiosk', 1).multiplier === kiosk.multiplier);
  s.time = 76 * 1440 + 359.9;
  s.lastDay = dayOf(s.time - 360);
  tick(s, 0.5);
  check('exact rent keeps the front shop open at dawn', s.cash === 0 && s.business.popupRoom === front);
  s.goods = 30;
  const forecast = popupWalkIns(s, front);
  const hours = mallHours(76)!;
  for (let minute = hours.open; minute < hours.close; minute += 60) {
    s.time = 76 * 1440 + minute - 0.5;
    s.modals = [];
    tick(s, 0.5);
  }
  check('hourly walk-ins at a front shop pay the full-day estimate', s.cash === forecast, `got ${s.cash}, expected ${forecast}`);
  s.time = 85 * 1440;
  check('the location bonus cannot create walk-ins on Christmas', popupWalkIns(s, front) === 0);

  const owner = game();
  owner.flags.owner = 1;
  owner.rooms[front].vacant = true;
  owner.cash = 2000;
  const before = dailyTenantRent(owner);
  check('premium sites cost more to re-lease and bring the owner more rent',
    leaseTenant(owner, front, 'lasertag') === null && owner.cash === 965 && dailyTenantRent(owner) === before + 71);
}

function popupStaff() {
  const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  for (const [ri, room] of LAYOUT.rooms.entries()) {
    if (room.kind !== 'store') continue;
    const s = game();
    s.time = 74 * 1440 + 13 * 60;
    s.cash = 2000;
    s.goods = 10;
    s.totalEarned = levelInfo(s, 10).earned;
    s.level = 10;
    s.rooms[ri].vacant = true;
    const opened = openPopup(s, ri) === null;
    const steps = Math.min(
      ...LAYOUT.shopperEntrances.map((p) => (findPath(s, idx(p.x, p.y), roomTiles(ri), ACCESS_SHOPPER)?.length ?? Infinity) - 1),
    );
    check(`lease distance matches the shopper route to ${room.name}`, Number.isFinite(steps) && steps === storefront(ri).steps);
    const seller = s.crew[0];
    const helper = addCrew(s, makeCandidate(s, 'goth'));
    const first = jobTarget(s, seller, 'popup')?.[0] ?? -1;
    seller.activeJob = seller.dayJob = 'popup';
    seller.state = 'toWork';
    seller.goal = first;
    const second = jobTarget(s, helper, 'popup')?.[0] ?? -1;
    check(`pop-up sellers can reach separate spots in ${room.name}`, opened && first !== second
      && [first, second].every((i) => i >= 0 && LAYOUT.roomAt[i] === ri && mallWalkable(i) && !!findPath(s, hatch, [i], ACCESS_CREW)));
    if (room.id === 'samgroovy') {
      seller.x = first % W + 0.5;
      seller.y = Math.floor(first / W) + 0.5;
      seller.layer = 0;
      spawnNpc(s, 'shopper', 9, 6);
      updateCrew(s, seller, 0.1);
      check('the pop-up seller pitches to a nearby customer without spending stock', !!seller.bubble?.text && s.goods === 10);
    }
  }
}

function departments() {
  const s = game();
  s.time = 12 * 60;
  const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  const entrance = idx(23, 25);
  check('fixtures stay within one room and never share a tile', LAYOUT.fixtures.every((f) => {
    for (let y = f.y; y < f.y + f.d; y++)
      for (let x = f.x; x < f.x + f.w; x++) {
        const tile = idx(x, y);
        if (LAYOUT.roomAt[tile] !== f.room || LAYOUT.fixtureAt[tile] !== f.id) return false;
      }
    return true;
  }));
  for (const id of ['searz', 'dillmans', 'concourse', 'entrance', 'maint', 'janitor', 'stock', 'mech', 'security', 'dock']) {
    const room = LAYOUT.roomIndex[id];
    const staff = ['maint', 'janitor', 'stock', 'mech', 'security', 'dock'].includes(id);
    const tiles = roomTiles(room).filter(mallWalkable);
    check(`open floor in ${LAYOUT.rooms[room].name} stays reachable`, tiles.length > 0
      && tiles.every((i) => findPath(s, staff ? hatch : entrance, [i], staff ? ACCESS_STAFF : ACCESS_SHOPPER)));
  }
  for (const job of ['returns', 'doorbuster', 'dumpster', 'pallets', 'stockroom'] as const) {
    const { x, y } = LAYOUT.spots[job];
    check(`crew can reach ${job} from the hatch`, !!findPath(s, hatch, [idx(x, y)], ACCESS_CREW));
  }
  check('both anchor stores keep an open cross-aisle',
    [0, 42].every((x) => Array.from({ length: 6 }, (_, i) => mallWalkable(idx(x + i, 13))).every(Boolean)));
  check('the Halloween pallet gives way to toys', zellersStock(30).seasonal === 'pumpkins' && zellersStock(31).seasonal === 'toybin');
  check('Black Friday empties the front bin', zellersStock(55).clearance === 'clearance' && zellersStock(56).clearance === 'pickedover');
  check('Zellers restocks in December', zellersStock(61).clearance === 'clearance' && zellersStock(61).giftspot === 'presents');
  check('Boxing Day clears the tree display', zellersStock(85).seasonal === 'tree' && zellersStock(86).seasonal === 'pickedover');
}

function lighting() {
  const morning = daylight(8 * 60);
  const afternoon = daylight(16 * 60);
  const twilight = daylight(19 * 60);
  const evening = daylight(20 * 60);
  const night = daylight(23 * 60);
  const noon = daylight(12 * 60);
  check('daytime sky and pavement reach full daylight', noon.skylight === 1 && noon.sunlight === 1);
  check('the sky brightens before direct sunlight at dawn', daylight(6 * 60).skylight > daylight(6 * 60).sunlight);
  check('outdoor daylight fades before night', afternoon.sunlight > twilight.sunlight && night.sunlight === 0 && night.skylight === 0);
  check('skylight reverses across the court', morning.direction < 0 && afternoon.direction > 0 && afternoon.beam > 0);
  check('twilight lights the parking lot before closing',
    twilight.lamps > afternoon.lamps && twilight.depth > afternoon.depth && twilight.power === 1);
  check('indoor lights fade separately from the sky',
    evening.lamps === night.lamps && evening.power === 1 && daylight(22 * 60).power > night.power && night.power === 0);
  check('December sunsets come earlier', daylight(81 * 1440 + 17 * 60).lamps > daylight(17 * 60).lamps);
  for (const day of [22, 81]) {
    const at = (minutes: number) => daylight(day * 1440 + minutes);
    const blue = at(18 * 60 + 45);
    check(`day ${day} has a blue evening between twilight and night`,
      at(16 * 60).blueHour === 0 && at(18 * 60).blueHour > 0 && blue.blueHour === 1 && at(19 * 60 + 30).blueHour > 0.5
        && blue.depth < at(21 * 60).depth && at(21 * 60).blueHour === 0);
    const halfway = at(20 * 60);
    check(`day ${day} stars brighten as the evening sky darkens`,
      blue.stars === 0 && halfway.stars === 0.5 && halfway.blueHour === 0.5 && at(20 * 60 + 45).stars === 1
        && blue.depth < halfway.depth && halfway.depth < at(21 * 60).depth);
  }
  const christmas = daylight(85 * 1440 + 12 * 60);
  check('daylight still reaches the court and lot on a closed holiday',
    christmas.beam > 0 && christmas.sunlight === 1 && christmas.power === 0);
  check('midnight leaves the light unchanged', JSON.stringify(daylight(0)) === JSON.stringify(daylight(1440)));
  // NASA Eastern times, adjusted for October daylight saving time.
  // https://eclipse.gsfc.nasa.gov/phase/phase2001est.html
  const phases = [
    [5, 6, 12],
    [12, 22, 48],
    [19, 17, 59],
    [26, 23, 7],
    [35, 0, 53],
    [42, 9, 27],
    [49, 0, 50],
    [56, 15, 7],
    [64, 19, 53],
    [71, 20, 29],
    [78, 11, 40],
    [86, 10, 6],
  ];
  check('all twelve lunar phases match the 2004 calendar within one degree', phases.every(([day, hour, minute], i) => {
    const error = Math.abs(moonPhase(day * 1440 + hour * 60 + minute) - ((i + 3) % 4) / 4);
    return Math.min(error, 1 - error) < 1 / 360;
  }));
}

function mallAudio() {
  const s = game();
  s.time = 720;
  s.npcs = [];
  const listen = (x: number, y: number, ceiling = false, zoom = 1) =>
    soundField(s, { cam: { x: 600 - isoX(x, y) * zoom, y: 400 - isoY(x, y) * zoom, zoom }, width: 1200, height: 800 }, ceiling);
  const court = listen(24, 14);
  check('fountain falls away with distance and zoom',
    court.water.gain === 1 && listen(24, 14, false, 0.5).water.gain < 1 && listen(7, 7).water.gain === 0);
  check('passing the fountain pans it across the listener', listen(21, 14).water.pan > 0 && listen(27, 14).water.pan < 0);
  check('roof motors stay on the roof and the mechanical fan is audible downstairs',
    !listen(8, 8).hvac.gain && listen(8, 8, true).hvac.gain === 1 && listen(29.5, 0.5).hvac.gain === 1);
  spawnNpc(s, 'shopper', 23, 14);
  check('a lone shopper does not sound like a crowd', listen(24, 14).crowd.gain === 0);
  for (let i = 0; i < 9; i++) spawnNpc(s, 'shopper', 23 + i % 3, 13 + Math.floor(i / 3));
  const busy = listen(24, 14).crowd.gain;
  check('crowd sound follows customers and softens upstairs',
    busy > 0.5 && listen(24, 14, true).crowd.gain < busy && !listen(2, 13).crowd.gain);
  const cook = spawnNpc(s, 'clerk', 20, 4, { state: 'serving', timer: 9, route: LAYOUT.roomIndex.sbarrito });
  check('hot griddle follows the cook', listen(21, 5).grill.gain > 0.9 && !listen(21, 5, true).grill.gain);
  cook.route = LAYOUT.roomIndex.jubilee;
  check('ice cream stays quiet', !listen(24, 5).grill.gain && !listen(24, 5).fryer.gain);
  cook.route = LAYOUT.roomIndex.cinnabomb;
  const cooking = listen(27, 5).fryer.gain;
  cook.timer = 4;
  check('the fryer stops with the order', cooking > 0.9 && !listen(27, 5).fryer.gain);
  cook.timer = 9;
  s.flags.blackoutUntil = s.time + 5;
  check('a blackout stops machines while shoppers are still audible',
    !listen(27, 5).fryer.gain && !listen(24, 14).water.gain && !listen(8, 8, true).hvac.gain && listen(24, 14).crowd.gain === busy);
  s.time = 1270;
  const closing = listen(24, 14).crowd.gain;
  s.time = 1400;
  check('the crowd winds down at closing and goes silent at night', closing > 0 && closing < busy && !listen(24, 14).crowd.gain);
}

function musicRotation() {
  const s = game();
  s.time = 12 * 60;
  const rotation = new Rotation(0);
  const pick = (seconds: number) => rotation.pick(gameScene(s, false), seconds);
  check('first day starts with the familiar score', !pick(60));
  s.stats.peakCrew = 2;
  check('roommates unlock Two Straws after the opening bars', !pick(5) && pick(60) === 'straws');
  s.stats.peakCrew = 1;
  s.level = 2;
  check('a solo Mall Rat can hear Two Straws too', pick(60) === 'straws');
  rotation.record('straws', 123);
  s.stats.storesClosed = 1;
  s.time = 12 * 1440 + 23 * 60;
  check('fast-forward cannot bypass the gap between tapes', !pick(180) && pick(270) === 'stock');
  s.flags.blackoutUntil = s.time + 1;
  check('no tape starts without power', !pick(270));
  s.time++;
  s.crew[0].state = 'fleeing';
  check('a chase holds the next tape', !pick(270));
  s.crew[0].state = 'idle';
  s.time = 32 * 1440 + 720;
  check('the same tape rests for nine minutes', !pick(662) && pick(663) === 'straws');
  s.level = 6;
  check('new retail music gets a turn before repeats', pick(700) === 'anchor');
  s.time = 56 * 1440 + 300;
  s.flags.ev_blackfriday = 1;
  check('Black Friday puts the winter tape first', pick(700) === 'snow');
  rotation.record('snow', 774);
  s.time = (AUCTION_DAY - 3) * 1440;
  check('the countdown gets a separate, shorter breather', !pick(790) && pick(810) === 'last');
  rotation.record('last', 891);
  check('the countdown piece plays once', !pick(2000));
  s.time = AUCTION_DAY * 1440 + 720;
  check('auction day leaves room for the ending', !new Rotation(0).pick(gameScene(s, false), 60));
  s.flags.owner = 1;
  check('ownership brings back the usual rotation', pick(2000) === 'anchor');
}

function soundtrack() {
  const s = game();
  s.time = 23 * 60;
  s.inspections = [inspectionAt('complaint')];
  check('scheduled inspections leave the night theme alone', gameScene(s, true).cue === 'night' && !gameScene(s, true).danger);
  s.inspections[0].state = 'walking';
  check('the inspection pulse starts when the inspector sets out', gameScene(s, true).danger && !gameScene(s, true).searching);
  s.inspections[0].state = 'climbing';
  check('the room goes quiet when Dale opens the ceiling', gameScene(s, true).searching && gameScene(s, false).searching);
  s.inspections[0].state = 'done';
  s.crew[0].state = 'fleeing';
  check('a fleeing Bat brings in the same pulse on either layer', gameScene(s, false).danger && gameScene(s, true).danger);
  s.flags.blackoutUntil = s.time + 1;
  check('blackout only lasts until power returns', gameScene(s, true).blackout && !gameScene({ ...s, time: s.time + 1 }, true).blackout);
  s.over = { won: false, title: '', text: '' };
  const lost = gameScene(s, true);
  s.over.won = true;
  check('endings clear danger and blackout and have separate themes',
    !lost.danger && !lost.blackout && lost.cue === 'lost' && gameScene(s, true).cue === 'won');

  const bar = (cue: Cue, n: number, danger = false, blackout = false) => {
    const m = measure(cue, n);
    return Array.from({ length: 8 }, (_, step) => scoreStep(m, step, danger, blackout)).flat();
  };
  const kicks = (danger: boolean) => bar('night', 0, danger).filter((n) => n.voice === 'kick').length;
  check('danger adds pulses within the same bar', kicks(true) > kicks(false));
  check('blackout leaves only the pad when safe', bar('night', 0, false, true).every((n) => n.voice === 'pad'));
  for (const cue of Object.keys(BPM) as Cue[]) {
    const valid = Array.from({ length: 64 }, (_, i) => bar(cue, i)).every(
      (notes) =>
        notes.length && notes.every((n) => Number.isFinite(n.pitch) && n.length > 0 && n.offset >= 0 && n.offset < 1 && n.velocity > 0),
    );
    check(`${cue} music loops with playable notes in every bar`, valid);
  }
}

function placementFeedback() {
  const s = game();
  s.cash = 12;
  s.parts = 4;
  check('purchases require both resources', !canAfford(s, 12, 5) && !canAfford(s, 25, 4) && canAfford(s, 12, 4));
  check('fractional cash cannot round up to the price', !canAfford({ cash: 11.9, parts: 4 }, 12));
  const prices = previewDrag(s, 'deck', [[10, 3], [11, 3], [12, 3], [14, 3]]);
  check('drag prices follow connected decks in purchase order', prices.get(idx(10, 3)) === 6
    && prices.get(idx(11, 3)) === 12 && prices.get(idx(12, 3)) === 18 && !prices.has(idx(14, 3)));
  check('drag preview leaves cash and plywood alone', s.cash === 12 && !s.deck[idx(10, 3)]);
  check('a bad tile gives the placement reason', previewPlacement(s, 'splice', 10, 3, null).error === 'Needs a deck (plywood or carpet)');
  placeObject(s, 'deck', 10, 3);
  placeObject(s, 'deck', 11, 3);
  s.cash = 25;
  check('parts alone can block placement', previewPlacement(s, 'splice', 10, 3, null).short);
  s.parts = 5;
  check('exact price is affordable', !previewPlacement(s, 'splice', 10, 3, null).short);
  placeObject(s, 'splice', 10, 3);
  const move = previewPlacement(s, 'splice', 11, 3, s.objects[0].id);
  check('moving existing gear costs nothing', !move.short && !move.error && !move.cost && !move.parts);
  s.rooms[LAYOUT.roomAt[idx(11, 3)]].decoys = 1;
  s.cash = 60;
  const decoy = previewPlacement(s, 'raccoon', 11, 3, null);
  check('preview uses this room’s repeat decoy price', decoy.short && decoy.cost === 100 && decoy.cost === buildCost(s, 'raccoon', 11, 3));
}

function playerFeedback() {
  const s = game();
  s.totalEarned = 200;
  placeObject(s, 'deck', 10, 3);
  s.cash = 13;
  const tiles: [number, number][] = [[10, 3], [11, 3]];
  check('carpet costs $19 on bare ceiling and $13 over plywood',
    buildCost(s, 'carpet', 11, 3) === 19 && buildCost(s, 'carpet', 10, 3) === 13);
  const mixed = previewDrag(s, 'carpet', tiles);
  check('an affordable upgrade stays highlighted after skipping a full-price tile',
    mixed.get(idx(10, 3)) === 13 && mixed.get(idx(11, 3)) === 32);
  visitDrag(tiles, (x, y) => !placeObject(s, 'carpet', x, y));
  check('the mixed drag only buys the highlighted upgrade', !s.cash && s.deck[idx(10, 3)] === 2 && !s.deck[idx(11, 3)]);
  s.cash = 1000;
  check('all carpet swatches support furniture and knocks', [0, 1, 2].every((swatch) => {
    const x = 11 + swatch;
    return !placeObject(s, 'carpet', x, 3, 0, swatch) && !placeObject(s, 'crate', x, 3) && !knockTargetError(s, x, 3);
  }));
  check('knock accepts the hatch and distinguishes bare ceiling from outdoors',
    !knockTargetError(s, 9, 3) && knockTargetError(s, 14, 3) === 'Knock on a deck or the hatch'
      && knockTargetError(s, 45, 2) === 'No ceiling access here');
  const balance = s.cash;
  check('carpet removal gives the advertised refund', !demolishAt(s, 13, 3) && !demolishAt(s, 13, 3)
    && s.cash - balance === removalCash('crate') + removalCash('carpet') && removalCash('carpet') === 11);
  const shop = game();
  const room = LAYOUT.roomIndex.hotspot;
  shop.rooms[room].vacant = true;
  shop.rooms[room].power = 4;
  check('vacant premises have no projected bill', powerProjected(shop, room) === 0);
  shop.rooms[room].popup = true;
  check('a working pop-up shows its electric bill', powerProjected(shop, room) === 4);

  shop.time = 13 * 60;
  const midday = noiseCoverFactor(shop);
  shop.time = 23 * 60;
  check('the noise overlay uses the same reduced cover after hours as complaints', midday > 0.55 && noiseCoverFactor(shop) === 0.3);

  const search = game();
  search.difficulty = 'hard';
  Object.assign(search.crew[0], { x: 10.5, y: 3.5 });
  const dale = { ...inspectionAt('complaint'), radius: 3 };
  sweepCrew(search, dale, 21, 8);
  check('Dale waits until the report to raise suspicion', !!dale.seen?.length && search.suspicion === 0);
  revealInspection(search, dale);
  check('the inspection result keeps the actual sighting penalty',
    runtime(search).momentQueue.at(-1)?.detail.includes('+13') === true && search.suspicion === 13);
  search.suspicion = 99;
  placeObject(search, 'carpet', 10, 3);
  revealInspection(search, inspectionAt('sweep'));
  check('a sweep counts carpet and caps the reported penalty at 100', search.suspicion === 100
    && !!runtime(search).momentQueue.at(-1)?.detail.includes('$19 · +1 Suspicion'));
  runtime(search).momentQueue.length = 0;

  const jobs = game();
  jobs.totalEarned = levelInfo(jobs, 9).earned;
  const bat = jobs.crew[0];
  jobs.time = 56 * 1440 + 180;
  check('Black Friday night work ends before the early opening', shiftHours(jobs, 'night').includes('4:00 AM')
    && phaseAt(jobs.time) === 'night' && phaseAt(jobs.time + 60) === 'morning');
  jobs.time += 20 * 60;
  check('late closing rolls into the next calendar day at midnight', shiftHours(jobs, 'night').includes('12:00 AM')
    && phaseAt(jobs.time + 59) === 'closing' && phaseAt(jobs.time + 60) === 'night');
  jobs.business.popupRoom = room;
  jobs.goods = jobs.parts = 0;
  check('empty pop-up reports the missing stock', jobBlocked(jobs, bat, 'popup') === 'No goods to sell');
  jobs.parts = 10;
  check('the pop-up never sells Parts', !!jobBlocked(jobs, bat, 'popup'));
  check('job yields leave Heat to the day shift label',
    (['kiosk', 'popup', 'boundaries'] as const).every((job) => !/heat/i.test(jobEstimate(jobs, bat, job).yields)));
  check('lost and found shows possible hauls instead of guaranteed hourly income',
    jobEstimate(jobs, bat, 'lostfound').yields.includes('or 10 parts'));
}

function placement() {
  const s = game();
  const start = s.cash;
  check('deck must touch territory', placeObject(s, 'deck', 12, 3) === 'Must connect to your territory');
  check('bag needs a deck', placeObject(s, 'sleeping_bag', 10, 3) === 'Needs a deck (plywood or carpet)');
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
  const assign = (job: 'boundaries' | 'returns' | 'stockroom' | 'arcade') =>
    execute(s, { type: 'assignJob', crewId: bat.id, shift: job === 'returns' || job === 'boundaries' ? 'day' : 'night', job });
  check('Coles is locked at level 1', assign('boundaries') === 'Unlocks at Level 2');
  s.totalEarned = levelInfo(s, 2).earned;
  check('Coles opens at level 2 while both goods jobs wait', assign('boundaries') === null
    && assign('returns') === 'Unlocks at Level 3' && assign('stockroom') === 'Unlocks at Level 3');
  s.totalEarned = levelInfo(s, 3).earned;
  s.pools.stockroom = 14;
  s.goods = 5;
  check('Sears and the stockroom pair at level 3', assign('returns') === null && assign('stockroom') === null
    && !jobBlocked(s, bat, 'returns') && !jobBlocked(s, bat, 'stockroom') && assign('arcade') === 'Unlocks at Level 4');
  s.totalEarned = levelInfo(s, 4).earned;
  check('Token Shake opens at level 4', assign('arcade') === null);
  s.pools.fountain = 0;
  check('an empty pool is picked clean',
    jobBlocked(s, bat, 'fountain') === 'Picked clean' && jobEstimate(s, bat, 'fountain').limit === null);
  s.pools.fountain = 60;
  check('fountain is open when the pool has coins', jobBlocked(s, bat, 'fountain') === null);
  s.food = s.parts = 0;
  for (const [job, amount, label] of [
    ['fountain', 60, '$60 left tonight'],
    ['arcade', 0.5, '<$1 left tonight'],
    ['dumpster', 24, '24 food left tonight'],
    ['vending', 10, '10 food left tonight'],
    ['radiohut', 75, '75 parts left tonight'],
    ['pallets', 1, '1 part left tonight'],
    ['stockroom', 14, '14 goods left tonight'],
    ['lostfound', 5, '5 searches left tonight'],
    ['lostfound', 1, '1 search left tonight'],
    ['samples', 8, '8 food left today'],
  ] as const) {
    s.pools[job] = amount;
    check(`${job} shows ${label}`, jobEstimate(s, bat, job).limit === label);
  }
}

function suspicion() {
  const fresh = game();
  fresh.suspicion = 40;
  near('normal clean-night decay', suspicionDecay(fresh, true), 6.25);
  near('normal spotted-night decay', suspicionDecay(fresh, false), 1.5 + 2);
  fresh.difficulty = 'easy';
  near('easy spotted-night decay', suspicionDecay(fresh, false), 2.6 + 2);
  fresh.difficulty = 'hard';
  near('hard clean-night decay', suspicionDecay(fresh, true), 5.75);

  const retreat = game();
  retreat.suspicion = 10;
  near('low suspicion keeps the original quiet-night recovery', suspicionDecay(retreat, true), 3.5);
  retreat.suspicion = 90;
  near('the extra quiet-night relief caps at two', suspicionDecay(retreat, true) - suspicionDecay(retreat, false), 3.5);
  retreat.suspicion = 60;
  near('a quiet dawn removes eight at 60', suspicionDecay(retreat, true), 8);
  for (let n = 0; n < 3; n++) retreat.suspicion -= suspicionDecay(retreat, true);
  check('three quiet dawns with no new evidence drop a Normal crew below Concerned', retreat.suspicion < 40);

  for (const clean of [true, false]) {
    const s = game();
    s.time = 1799.9;
    s.lastDay = 0;
    s.suspicion = 20;
    s.spottedTonight = !clean;
    s.crew[0].state = 'sleeping';
    const expected = 20 - suspicionDecay(s, clean);
    tick(s, 0.5);
    near(`6:00 AM applies ${clean ? 'clean' : 'spotted'} decay`, s.suspicion, expected);
  }
}

function inspectionAt(kind: Inspection['kind']): Inspection {
  return { id: 1, room: 0, x: 10, y: 3, radius: 0, kind, at: 0, state: 'scheduled', npcId: -1, reason: 'check' };
}

function illustratedEvents() {
  const s = game();
  const bat = s.crew[0];
  s.cash = 12.75;
  crewCaught(s, bat, 'Gary');
  const m = s.modals[0];
  check('the booking photo identifies the arrested Bat and bail shows the full price',
    m.art === 'caught' && m.data?.crewId === bat.id && m.choices[0].label.includes('$125') && m.choices[0].disabled === 'Not enough cash');
  resolveModal(s, m.id, m.choices[0].action);
  check('unaffordable bail leaves the decision open', s.modals[0] === m && s.cash === 12.75);
  resolveModal(s, m.id, m.choices[1].action);
  runtime(s).momentQueue.length = runtime(s).noticeQueue.length = 0;
  s.time = bat.awayUntil;
  updateCrew(s, bat, 1);
  updateCrew(s, bat, 1);
  check('return from county is illustrated once',
    runtime(s).momentQueue.length === 1 && runtime(s).momentQueue[0].art === 'returned' && runtime(s).momentQueue[0].bat === bat);
  runtime(s).momentQueue.length = 0;
  closeStore(s, 'samgroovy');
  closeStore(s, 'samgroovy');
  runScript(s, 30, 9);
  runScript(s, 56, 5);
  runScript(s, 75, 22);
  check('closures and holidays use nonblocking banners', !runtime(s).noticeQueue.length && !s.modals.length
    && runtime(s).momentQueue.map((m) => m.art).join() === 'closed,halloween,blackfriday,blackout');
  runtime(s).momentQueue.length = 0;
  const clean = game();
  revealInspection(clean, inspectionAt('complaint'));
  check('a clean inspection gets the all clear', runtime(clean).momentQueue.shift()?.art === 'clear');
  placeObject(clean, 'deck', 10, 3);
  revealInspection(clean, inspectionAt('sweep'));
  check('a police sweep that takes a deck never gets the all clear',
    runtime(clean).momentQueue.shift()?.art === 'sweep' && !clean.deck[idx(10, 3)]);
  s.gary.affinity = 100;
  dailyCandidates(s);
  runScript(s, 85, 19);
  check('Gary’s ladder note and Christmas dinner have distinct art', s.modals.map((m) => m.art).join() === 'gary,christmas');
  crewLeaves(s, bat, 'Heading home.');
  check('the farewell keeps a portrait after the Bat is removed', !s.crew.includes(bat) && runtime(s).momentQueue.shift()?.bat === bat);
}

function inspections() {
  const queue = game();
  const first = inspectionAt('complaint');
  const second = { ...inspectionAt('fire'), id: 2, at: 1440 };
  queue.inspections = [second, first];
  check('the first visit previews by default and later visits can be selected', visitQueue(queue).visit === first
    && visitQueue(queue, second.id).visit === second && queue.inspections[0] === second);
  first.state = 'walking';
  check('the arriving inspector takes priority over a later preview', visitQueue(queue, second.id).visit === first);
  first.state = 'done';
  check('completed visits disappear even before the next tick',
    visitQueue(queue, first.id).visit === second && visitQueue(queue).visits.length === 1);

  check('the strongest evidence determines a bounded report',
    finding([], false).points === 0 && finding(['workbench', 'workbench'], false).points === 2
      && finding(['bunk'], false).points === 6 && finding(['bunk', 'fridge'], false).points === 8
      && finding(['bunk', 'fridge'], true).points === 10);
  for (const kind of ['pest', 'fire', 'power'] as const) {
    const site = game();
    site.cash = 1000;
    site.parts = 50;
    placeObject(site, 'deck', 10, 3);
    placeObject(site, kind === 'pest' ? 'fridge' : 'splice', 10, 3);
    const order = inspectionAt(kind);
    const warning = tileWarning(order, forecastInspection(site, order), idx(10, 3));
    check(kind + ' distinguishes possible confiscation from reportable evidence',
      !!warning?.includes(kind === 'power' ? 'Splice at risk' : 'In plain sight'));
    revealInspection(site, order);
    check(kind + ' reports the find and only the electrician disconnects a splice',
      site.suspicion > 0 && site.objects.length === (kind === 'power' ? 0 : 1));
  }
  const home = game();
  placeObject(home, 'deck', 10, 3);
  placeObject(home, 'sleeping_bag', 10, 3);
  const stashed = forecastInspection(home, inspectionAt('complaint'));
  check('a Bat at home stashes a portable',
    stashed.verdict === 'search' && stashed.crewHome && stashed.stashed.length === 1 && stashed.confiscated.length === 0
      && stashed.deckTiles.length === 0 && stashed.value === 0);

  const carry = game();
  carry.cash = 1000;
  placeObject(carry, 'deck', 10, 3);
  placeObject(carry, 'deck', 11, 3);
  placeObject(carry, 'futon', 10, 3);
  placeObject(carry, 'tv', 11, 3);
  const visit = { ...inspectionAt('complaint'), radius: 2 };
  check('heavy gear stays put until packing is selected', forecastInspection(carry, visit).stashed.length === 0);
  const carried = forecastInspection(carry, { ...visit, pack: true });
  check('one Bat at home carries the priciest big item out',
    carried.stashed.map((o) => o.type).join() === 'tv' && carried.exposed.map((o) => o.type).join() === 'futon');

  const energy = carry.crew[0].energy;
  revealInspection(carry, { ...visit, pack: true });
  check('legacy packing charges energy once and Dale leaves both items', carry.crew[0].energy === energy - HAUL_ENERGY
    && carry.objects.length === 2 && carry.suspicion === 6 && carry.deck[idx(10, 3)] === 1);

  home.crew[0].layer = 0;
  const routine = forecastInspection(home, inspectionAt('complaint'));
  check('a complaint finds the unattended bag but leaves the deck',
    !routine.crewHome && routine.exposed.length === 1 && !routine.confiscated.length && !routine.deckTiles.length && routine.value === 0);
  const caught = forecastInspection(home, inspectionAt('sweep'));
  check('the tile warning includes both police losses',
    tileWarning(inspectionAt('sweep'), caught, idx(10, 3))?.includes('Gear and deck at risk') === true);
  check('a sweep finds both the unattended bag and deck',
    !caught.crewHome && caught.confiscated.length === 1 && caught.deckTiles.length === 1 && caught.value === 15 + 6);

  const decoy = game();
  placeObject(decoy, 'deck', 10, 3);
  placeObject(decoy, 'raccoon', 10, 3);
  check('a complaint blames the raccoon', forecastInspection(decoy, inspectionAt('complaint')).verdict === 'raccoon');
  check('the fire marshal ignores the raccoon', forecastInspection(decoy, inspectionAt('fire')).verdict === 'search');

  const beam = game();
  beam.cash = 1000;
  beam.parts = 100;
  beam.time = 420;
  for (let x = 10; x <= 13; x++) placeObject(beam, 'deck', x, 3);
  placeObject(beam, 'tv', 12, 3);
  placeObject(beam, 'splice', 13, 3);
  const ins: Inspection = { ...inspectionAt('complaint'), radius: 3, facing: 0, at: beam.time };
  beam.inspections = [ins];
  check('beam points at TV and leaves gear behind Dale alone', forecastInspection(beam, ins).exposed[0]?.type === 'tv'
    && !forecastInspection(beam, { ...ins, facing: Math.PI }).exposed.length);
  placeObject(beam, 'crate', 11, 3);
  check('no inspection warning behind the crate', tileWarning(ins, forecastInspection(beam, ins), idx(12, 3)) === null);
  check('a milk crate screens the TV', !forecastInspection(beam, ins).visible.has(idx(12, 3)));
  demolishAt(beam, 11, 3);
  placeObject(beam, 'raccoon', 11, 3);
  check('the decoy has to be in view', forecastInspection(beam, ins).verdict === 'raccoon'
    && forecastInspection(beam, { ...ins, facing: Math.PI }).verdict === 'search');
  check('electrician looks past decoys and furniture to the splice',
    forecastInspection(beam, { ...ins, kind: 'power' }).confiscated[0]?.type === 'splice');
  check('pest control ignores the TV and checks the decoy', forecastInspection(beam, { ...ins, kind: 'pest' }).verdict === 'raccoon');
  demolishAt(beam, 11, 3);
  setLightsOut(beam, ins, true);
  const tv = getDerived(beam).objAt.get(idx(12, 3))!;
  check('planned lights out previews a shorter beam and leaves power on', tv.powered && !forecastInspection(beam, ins).exposed.length);
  startInspector(beam, ins.id);
  getDerived(beam);
  check('home power cuts when the visit starts', !tv.powered);
  setLightsOut(beam, ins, false);
  check('the night guard knock cannot redirect Dale', !!knockCeiling(beam, 9, 3) && ins.facing === 0);
  sweepCrew(beam, ins, 25, 1);
  check('only what the light crosses goes in the report', !!ins.findings?.includes('tv') && !ins.findings.includes('futon'));
  setLightsOut(beam, ins, true);
  getDerived(beam);
  saveGame(beam, 1);
  const restored = loadGame(1)!;
  check('a save during a visit keeps the evidence and power plan', !!restored.inspections[0].findings?.includes('tv')
    && restored.inspections[0].facing === ins.facing && !getDerived(restored).objAt.get(idx(12, 3))!.powered);
  clearSave(1);
  revealInspection(beam, ins);
  getDerived(beam);
  check('power returns after inspection', tv.powered);

  const noisy = game();
  noisy.time = 720;
  noisy.lastDay = 0;
  noisy.cash = 1000;
  noisy.parts = 100;
  for (let x = 10; x <= 12; x++) placeObject(noisy, 'deck', x, 3);
  placeObject(noisy, 'splice', 10, 3);
  placeObject(noisy, 'workbench', 12, 3);
  noisy.objects.find((o) => o.type === 'workbench')!.usedUntil = noisy.time + 10;
  const downstairs = noisy.rooms[LAYOUT.roomAt[idx(12, 3)]];
  downstairs.complaint = 45;
  tick(noisy, 1);
  check('a rising complaint names the noisy workbench', downstairs.culprit === 'Workbench'
    && downstairs.hotX === 12 && downstairs.hotY === 3 && (downstairs.complaintRate ?? 0) > 0);
  downstairs.complaint = 101;
  tick(noisy, 1);
  const call = noisy.inspections[0];
  check('Dale looks from the adjacent tile back at the reported source', !!call && call.x === 11
    && forecastInspection(noisy, call).exposed[0]?.type === 'workbench');

  for (const kind of ['complaint', 'sweep'] as const) {
    const tiny = game();
    setDeckTile(tiny, tiny.flags.starterBoard!, 0);
    revalidateRoutes(tiny);
    const c = tiny.crew[0];
    const visit: Inspection = { ...inspectionAt(kind), ...LAYOUT.hatch, radius: 3, state: 'climbing' };
    tiny.inspections = [visit];
    updateCrew(tiny, c, 0.5);
    check(kind + ' hides a trapped Bat on a bare hatch', c.hiding && c.state === 'evacuating' && c.layer === 1);
    const job = c.nightJob;
    revealInspection(tiny, visit);
    check(kind + ' cannot spot a Bat or add Heat for being home', !tiny.stats.spotted && !c.heat && !tiny.suspicion);
    updateCrew(tiny, c, 0.5);
    check(kind + ' releases the Bat with assignments intact', !c.hiding && c.state !== 'evacuating' && c.nightJob === job);
  }
}

function decoys() {
  const s = game();
  const room = LAYOUT.roomAt[idx(10, 3)];
  for (const [uses, price] of [60, 100, 150, 225, 225].entries()) {
    s.rooms[room].decoys = uses;
    near(`raccoon price after ${uses} uses`, buildCost(s, 'raccoon', 10, 3), price);
  }
  near('other stores still pay $60', buildCost(s, 'raccoon', 30, 6), 60);
  s.time = 17 * 1440 + 8 * 60 - 0.5;
  tick(s, 1);
  near('Monday resets the raccoon price', buildCost(s, 'raccoon', 10, 3), 60);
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
  bat.timer = 0;
  updateCrew(s, bat, 0.5);
  check('exhaustion sends the Bat to bed without cancelling the shift',
    (bat.state === 'toBed' || bat.state === 'sleeping') && shiftStatus(s, bat, 'night') === 'Too tired to work');
  for (let minute = 0; minute < 230 && bat.state !== 'toWork'; minute++) {
    s.time++;
    updateCrew(s, bat, 1);
  }
  check('a rested Bat can return to work before dawn', bat.state === 'toWork' && bat.activeJob === 'fountain');
}

function reportAt(s: GameState, room: number) {
  s.rooms[room].complaint = 101;
  tick(s, 1);
}

function stores() {
  const leak = game();
  leak.cash = 500;
  for (const x of [10, 11]) for (const y of [3, 4]) placeObject(leak, 'deck', x, y);
  const target = leak.rooms[LAYOUT.roomIndex.hotspot];
  check('the leaky bucket needs a store below and only one fits per store',
    !!placeObject(leak, 'drip_bucket', 10, 3) && !placeObject(leak, 'drip_bucket', 10, 4)
      && !!placeObject(leak, 'drip_bucket', 11, 4));
  check('one bucket costs $125 and ten parts', leak.cash === 500 - 4 * 6 - 125 && leak.parts === 10);
  const bid = auctionBid(leak);
  leak.time = 12 * 60 - 0.5;
  tick(leak, 1);
  check('an open store feels the leak', target.strain > 0 && !target.vacant);
  target.strain = 3.99;
  leak.time = 13 * 60 - 0.5;
  tick(leak, 1);
  check('a persistent leak drives out the tenant and lowers the bid', target.vacant && auctionBid(leak) < bid);
  check('the bucket goes with the tenant', !getDerived(leak).objAt.has(idx(10, 4)) && !leak.objects.length);

  const s = game();
  s.time = 3 * 1440 + 12 * 60;
  s.lastDay = dayOf(s.time - 360);
  const room = LAYOUT.roomIndex['hotspot'];
  const before = s.mallHealth;
  const susBefore = s.suspicion;
  reportAt(s, room);
  check('store complaint schedules maintenance without raising suspicion directly',
    s.inspections.some((i) => i.room === room && i.kind === 'complaint') && s.suspicion === susBefore);
  reportAt(s, room);
  check('a repeat call while Dale is booked costs no extra lease strain', s.rooms[room].strain === 1);
  function finishVisit() {
    const visit = s.inspections.find((i) => i.room === room && i.state !== 'done');
    if (visit) revealInspection(s, visit);
  }
  for (let k = 1; k < 3; k++) {
    finishVisit();
    reportAt(s, room);
  }
  check('three reports leave the store open', !s.rooms[room].vacant && s.rooms[room].strain >= 2.9);
  finishVisit();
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
  check('moving onto bare ceiling fails', moveObject(s, bag, 20, 3) === 'Needs a deck (plywood or carpet)');
  const c = s.crew[0];
  Object.assign(c, { bedId: bag.id, state: 'toBed', moving: true, path: [N + idx(11, 3)] });
  demolishAt(s, 11, 3);
  check('removing a bed cancels the trip to it', c.state === 'idle' && !c.moving && !c.path.length && c.bedId === -1);
  c.climb = 0.02;
  moveAgent(c, 0.34, 0.1);
  check('the last fraction of a climb ends at zero', c.climb === 0);
  c.climb = -0.1;
  s.cash = 300;
  placeObject(s, 'futon', 10, 3);
  s.time += 11;
  check('an old negative climb timer still permits hauling', s.objects.length === 1 && !moveObject(s, s.objects[0], 11, 3));
}

function returnFromCounty() {
  for (const choice of [0, 1]) {
    const s = game();
    const [bat] = s.crew;
    s.cash = 500;
    bat.dayJob = 'samples';
    bat.nightJob = bat.activeJob = 'fountain';
    bat.dayOrder = { day: 56, job: 'doorbuster' };
    bat.nightOrder = { day: 0, job: 'breakers' };
    crewCaught(s, bat, 'Gary');
    const m = s.modals[0];
    resolveModal(s, m.id, m.choices[choice].action);
    s.time = bat.awayUntil;
    updateCrew(s, bat, 1);
    const returned = s.crew[0];
    check(`return after ${choice === 0 ? 'bail' : 'five days'} clears both shifts and one-off orders`,
      returned.state === 'idle' && returned.dayJob === 'rest' && returned.nightJob === 'rest'
        && returned.activeJob === 'rest' && !returned.dayOrder && !returned.nightOrder);
  }
}

function simultaneousArrests() {
  const s = game();
  const second = addCrew(s, makeCandidate(s, 'emo'));
  s.cash = 200;
  crewCaught(s, s.crew[0], 'Gary');
  crewCaught(s, second, 'Gary');
  const [first, next] = s.modals;
  resolveModal(s, next.id, next.choices[0].action);
  check('a queued arrest cannot be answered out of turn', s.cash === 200 && s.modals.length === 2);
  resolveModal(s, first.id, first.choices[0].action);
  const remaining = s.cash;
  resolveModal(s, first.id, first.choices[0].action);
  check('posting bail twice cannot charge twice', remaining === 55 && s.cash === remaining);
  check('a second arrest uses the remaining bail budget', next.choices[0].disabled === 'Not enough cash');
  resolveModal(s, next.id, { type: 'cut', crewId: second.id });
  check('the banner and History name the Bat who left', runtime(s).momentQueue.at(-1)?.title === `${second.name} left the crew`
    && s.log.at(-1)?.text === `${second.name} left the crew.`);
}

function workshop() {
  const s = game();
  s.cash = s.totalEarned = 2000;
  s.parts = 70;
  s.time = 23 * 60;
  for (let x = 10; x <= 14; x++) placeObject(s, 'deck', x, 3);
  placeObject(s, 'splice', 10, 3);
  placeObject(s, 'workbench', 12, 3);
  const c = s.crew[0];
  Object.assign(c, { x: 11.5, y: 3.5, state: 'toWork', activeJob: 'tinker', nightJob: 'tinker', path: [] });
  const bench = s.objects[1];
  moveObject(s, bench, 14, 3);
  updateCrew(s, c, 0.5);
  check('a worker reroutes to a moved bench before starting', c.state === 'toWork' && c.goal === N + idx(13, 3));
  for (let i = 0; i < 30; i++) updateCrew(s, c, 0.5);
  check('tinkering starts beside the new bench', c.state === 'working' && c.useObj === bench.id);
  c.workTimer = 0.1;
  demolishAt(s, 10, 3);
  const parts = s.parts;
  updateCrew(s, c, 0.5);
  check('a disconnected bench cannot finish a batch', c.useObj === -1 && !s.goods && s.parts === parts);
}

function playtest() {
  const weather = Array.from({ length: 360 }, (_, i) => weatherAt(i * 360 + 90, 2004).label);
  check('weather follows the calendar and the save', !weather.slice(0, 92).includes('Snow')
    && ['Thunder', 'Rain', 'Windy', 'Cloudy', 'Snow', 'Clear'].every((key) => weather.includes(key))
    && weather.every((v, i) => weatherAt(i * 360 + 90, 2004).label === v));

  const s = game();
  s.cash = 30000;
  placeObject(s, 'deck', 10, 3);
  placeObject(s, 'futon', 10, 3);
  const mixed = previewDrag(s, 'carpet', [[11, 3], [10, 3]]);
  const cash = s.cash;
  const initial = s.crew[0].energy;
  placeObject(s, 'carpet', 10, 3, 0, 2);
  placeObject(s, 'carpet', 11, 3);
  check('mixed carpet drag charges only the upgrade under a bed', mixed.get(idx(11, 3)) === 32
    && cash - s.cash === 32 && s.deck[idx(10, 3)] === 4 && getDerived(s).objAt.get(idx(10, 3))?.type === 'futon');
  check('carpet quiets just its own tile', Math.abs(getDerived(s).insulation[idx(10, 3)] - 0.65) < 0.001
    && getDerived(s).insulation[idx(10, 2)] === 1);
  const bed = s.objects[0];
  check('fresh furniture gets a free correction', moveCost(s, bed) === 0);
  s.time += 11;
  const before = s.cash;
  const quotedFee = moveCost(s, bed);
  const moveError = execute(s, { type: 'move', objectId: bed.id, x: 11, y: 3, rotation: 2 });
  check('a heavy move reserves its tile and collects the quoted fee', !moveError
    && s.cash === before - quotedFee && !!bed.haul && !!placeObject(s, 'crate', 11, 3));
  check('a Bat carrying a bed keeps the chosen direction', !!execute(s, { type: 'rotate', objectId: bed.id }) && bed.rotation === 2);
  saveGame(s, 1);
  const saved = loadGame(1)!;
  tick(saved, 25);
  check('a rotated bed keeps its direction on delivery after reload', saved.objects[0].rotation === 2);
  check('a saved move finishes on carpet with a single payment', saved.deck[idx(10, 3)] === 4
    && saved.objects[0].x === 11 && !saved.objects[0].haul && saved.cash === before - quotedFee && saved.crew[0].energy < initial);
  s.inspections.push({ ...inspectionAt('complaint'), state: 'walking' });
  tick(s, 1);
  check('an inspection refunds an interrupted move', s.cash === before && !bed.haul && bed.x === 10);

  const whole = game();
  whole.cash = 30000;
  const queue = new Set([idx(LAYOUT.hatch.x, LAYOUT.hatch.y)]);
  for (const i of queue) {
    for (const j of [i - W, i + W, i - 1, i + 1]) {
      if (queue.has(j) || LAYOUT.ceilingKind[j] !== C_OPEN) continue;
      if (!placeObject(whole, queue.size <= 100 ? 'carpet' : 'deck', j % W, Math.floor(j / W))) queue.add(j);
    }
  }
  check('both floor achievements are reachable with legal placements', whole.achievements.includes('WALL_TO_WALL')
    && whole.achievements.includes('SHOES_OFF'));
  whole.time = 12 * 60;
  check('the four South Entrance doors stay open downstairs with no ceiling above',
    [22, 23, 24, 25].every((x) =>
      LAYOUT.ceilingKind[idx(x, 23)] === C_NONE && !!whole.deck[idx(x, 22)]
      && execute(whole, { type: 'build', item: 'deck', x, y: 23 }) === 'No ceiling access here'
      && findPath(whole, idx(x, 24), [idx(x, 22)], ACCESS_SHOPPER)?.length === 3
    ));
  whole.achievements = whole.achievements.filter((id) => id !== 'WALL_TO_WALL');
  const complete = deserializeGame(serializeGame(whole))!;
  clearFeedback(complete, { keepAchievements: true });
  check('a completed home earns Wall to Wall once when an older save resumes',
    complete.deck.filter(Boolean).length === 709 && complete.achievements.includes('WALL_TO_WALL')
      && runtime(complete).achievementQueue.join() === 'WALL_TO_WALL'
      && !runtime(deserializeGame(serializeGame(complete))!).achievementQueue.length);
  whole.deck[idx(22, 23)] = 2;
  whole.deck[idx(23, 22)] = 0;
  const incomplete = deserializeGame(serializeGame(whole))!;
  check('old flooring above the doors survives but cannot replace a missing interior tile',
    incomplete.deck[idx(22, 23)] === 2 && !incomplete.achievements.includes('WALL_TO_WALL'));

  const beam = game();
  const ins = { ...inspectionAt('complaint'), radius: 3 };
  Object.assign(beam.crew[0], { x: 10.5, y: 3.5 });
  const suspicion = beam.suspicion;
  sweepCrew(beam, ins, 30, 7);
  check('a brief pass through the beam is safe', !ins.seen?.length);
  ins.state = 'climbing';
  beam.inspections.push(ins);
  const energy = beam.crew[0].energy;
  takeCover(beam, ins);
  takeCover(beam, ins);
  check('a cover order charges once', beam.crew[0].energy === energy - 5);
  sweepCrew(beam, ins, 29, 8);
  check('taking cover resets the exposure clock', !ins.seen?.length && ins.exposure?.[beam.crew[0].id] === 0);
  ins.cover = false;
  sweepCrew(beam, ins, 21, 8);
  sweepCrew(beam, ins, 13, 8);
  check('lingering in a beam records one sighting', beam.suspicion === suspicion && ins.seen?.length === 1);
  revealInspection(beam, ins);
  check('a Bat sighting leads to a single report', beam.suspicion === suspicion + 10);
  const shift = game();
  const close = mallHours(0)!.close;
  shift.time = close - 5;
  ensureStaff(shift);
  shift.time = close + 1;
  ensureStaff(shift);
  const noise = new Float32Array(N);
  const advance = (to: number) => {
    while (shift.time < to) {
      shift.time += 0.5;
      updateNpcs(shift, 0.5, noise);
    }
  };
  advance(close + 15);
  check('staff close their stores after customers leave', shift.npcs.some((n) => n.state === 'closingUp'));
  advance(close + 100);
  check('maintenance works past closing', shift.npcs.some((n) => n.kind === 'janitor'));
  advance(close + 135);
  check('maintenance walks back to the closet', shift.npcs.some((n) => n.kind === 'janitor' && n.state === 'offduty'));
  advance(close + 520);
  check('maintenance and clerks clock out', !shift.npcs.some((n) => n.kind === 'janitor' || n.kind === 'clerk'));

  const closing = game();
  closing.time = mallHours(0)!.close - 31;
  tick(closing, 2);
  check('the PA gives one half-hour warning', closing.log.filter((e) => e.kind === 'pa' && e.text.includes('thirty minutes')).length === 1);
  const inbox = game();
  inbox.totalEarned = levelInfo(inbox, 4).earned;
  inbox.agenda = [{ key: 'clearance', hour: 20 }, { key: 'garynap', hour: 22 }];
  randomHourly(inbox, 20);
  randomHourly(inbox, 22);
  check('private tips point to receiving and security', inbox.pager?.[0]?.focus?.x === 46 && inbox.pager?.[1]?.focus?.x === 33);
  inbox.readPages = inbox.pager?.map((p) => p.id);
  for (let i = 0; i < 24; i++) phone(inbox, 'Test', String(i));
  check('the pager expires read markers with old pages', inbox.pager?.length === 24 && inbox.readPages?.length === 0);
  const waiting = game();
  offerCandidate(waiting, makeCandidate(waiting, 'emo'), 'Hello');
  const pageId = waiting.ladder[0].pageId;
  for (let i = 0; i < 25; i++) phone(waiting, 'Test', String(i));
  check('a full pager keeps the waiting visitor’s page', waiting.pager?.length === 24 && waiting.pager[0].id === pageId);
  waiting.time = waiting.ladder[0].until - 0.5;
  waiting.lastDay = dayOf(waiting.time - 360);
  tick(waiting, 0.25);
  check('a visitor stays until the agreed time', waiting.ladder.length === 1);
  tick(waiting, 0.5);
  check('a three-day visit ends without waiting for dawn',
    !waiting.ladder.length && waiting.log.some((l) => l.text.includes('stopped waiting')));
  phone(waiting, 'Test', 'Next page');
  check('an expired offer rolls off the pager normally', !waiting.pager?.some((p) => p.id === pageId));

  const visitor = game();
  addCrew(visitor, makeCandidate(visitor, 'goth'));
  visitor.agenda = [{ key: 'crackdown', hour: 10 }];
  runtime(visitor).momentQueue.length = 0;
  randomHourly(visitor, 10);
  check('the three-day crackdown gets a banner and a public announcement', runtime(visitor).momentQueue[0]?.art === 'crackdown'
    && visitor.flags.crackdownUntil === visitor.time + 4320 && visitor.log.some((l) => l.kind === 'pa'));
  const candidate = makeCandidate(visitor, 'emo');
  offerCandidate(visitor, candidate, 'Hello');
  check('visitors page first and wait for a reply', !visitor.modals.length && !!visitor.pager?.[0]
    && visitor.pager[0].id === visitor.ladder[0].pageId && visitor.pager[0].focus?.layer === 1);
  showVisitor(visitor, visitor.ladder[0]);
  const m = visitor.modals[0];
  check('visitors show individual traits and meal needs without a compatibility forecast',
    m.body.includes('Night Owl') && m.body.includes('Glutton') && m.body.includes('food per meal')
      && !/bed available|sleeping on the floor|●|○|mood forecast|late-night company/i.test(m.body));
  check('visitor deadlines keep the minutes when needed', m.body.endsWith('Until Mon, Oct 18 · 9:35 PM'));
  const savedOffer = JSON.parse(serializeGame(visitor));
  savedOffer.food = 1;
  savedOffer.cash = 4;
  savedOffer.modals[0].body = 'Bed available';
  savedOffer.modals[0].choices[0].label = 'Welcome to the ceiling (3 food · buy 2 for $4)';
  savedOffer.modals[0].choices[0].disabled = 'Not enough food';
  savedOffer.modals[0].choices[2].label = 'Pass';
  savedOffer.ladder[0].until = 28 * 1440 + 15 * 60;
  const restored = deserializeGame(JSON.stringify(savedOffer))!;
  const { id, body, choices } = restored.modals[0];
  check('open visitor offers refresh on load', !body.includes('Bed available') && body.endsWith('Until Fri, Oct 29 · 3 PM'));
  check('restored visitors drop the old food cost and blocker', choices[0].label === 'Welcome to the ceiling' && !choices[0].disabled);
  check('accepting a saved offer preserves food and cash',
    !execute(restored, { type: 'resolveChoice', modalId: id, choice: choices[0].action })
      && restored.crew.length === 3 && restored.food === 1 && restored.cash === 4);
  check('new and restored offers can send the visitor away', m.choices[2].label === 'Get lost' && choices[2].label === 'Get lost');
  const parts = visitor.parts;
  check('declining ends the visit',
    resolveModal(visitor, m.id, m.choices[2].action) && !visitor.ladder.length && !visitor.contacts?.length);
  visitor.time += 2880;
  dailyCandidates(visitor);
  check('declined visitors send no parts or follow-up texts', visitor.parts === parts && visitor.pager?.length === 1);
  phone(visitor, 'Maintenance', 'Check the ladder.', { ...LAYOUT.hatch, layer: 1 });
  for (let i = 0; i < 130; i++) log(visitor, 'Routine activity');
  check('private messages outlast the activity log', !visitor.log.some((l) => l.kind === 'phone')
    && visitor.pager?.at(-1)?.focus?.layer === 1);
  store.clear();
  runtime(visitor).momentQueue.length = runtime(visitor).noticeQueue.length = 0;
}

function floorSleep() {
  const s = game();
  s.food = 0;
  s.cash = 0;
  offerCandidate(s, makeCandidate(s, 'mallrat'), 'Hello');
  execute(s, { type: 'visit', visitorId: s.ladder[0].id });
  const offer = s.modals[0];
  check('a visitor can join with no food, cash or beds', offer.choices[0].label === 'Welcome to the ceiling'
    && !offer.body.includes('Sleeping on the floor')
    && !execute(s, { type: 'resolveChoice', modalId: offer.id, choice: offer.choices[0].action })
    && s.crew.length === 2 && !s.ladder.length && s.food === 0 && s.cash === 0);
  s.crew[0].traits = ['nightowl'];
  s.crew[1].traits = [];
  const bare = moodReport(s).target;
  s.crew[1].traits = ['earlybird'];
  check('opposite sleep schedules leave shared Mood unchanged', moodReport(s).target === bare);
  s.crew[1].traits = ['nightowl'];
  check('matching sleep schedules leave shared Mood unchanged', moodReport(s).target === bare);
  s.cash = 100;
  placeObject(s, 'deck', 10, 3);
  placeObject(s, 'sleeping_bag', 10, 3);
  const oneBed = moodReport(s).target;
  s.crew[0].bedId = s.objects[0].id;
  for (const c of s.crew) {
    c.traits = [];
    c.energy = 30;
    c.state = 'sleeping';
    updateCrew(s, c, 1);
  }
  check('floor sleepers recover as fast as sleeping bag users', s.crew[0].energy > 30 && s.crew[1].energy === s.crew[0].energy);
  const floorSleeper = s.crew[1];
  check('a claimed bag leaves the other sleeper on the floor', floorSleeper.bedId === -1 && floorSleeper.state === 'sleeping');
  const unhappy = forkGame(s);
  unhappy.crew[1].energy = 90;
  unhappy.miserable = 20;
  atSixAM(unhappy);
  check('a floor sleeper is not singled out when Mood stays low', unhappy.crew.length === 1 && unhappy.crew[0].id === floorSleeper.id);
  placeObject(s, 'deck', 11, 3);
  placeObject(s, 'sleeping_bag', 11, 3);
  updateCrew(s, floorSleeper, 0.5);
  check('a floor sleeper heads for the free bag', s.crew[1].bedId === s.objects[1].id && s.crew[1].state === 'toBed');
  check('each missing bed costs shared Mood', bare < oneBed && oneBed < moodReport(s).target);
}

function saves() {
  store.clear();
  const legacy = newGame({ name: 'Josh', sprite: 'char.crew.drifter.f' }, 'normal', 99);
  legacy.modals = [];
  const west = ARCHETYPES.find((a) => a.id === 'goth')!;
  const mallrat = ARCHETYPES.find((a) => a.id === 'mallrat')!;
  const recruits = Array.from({ length: 100 }, () => [makeCandidate(legacy, 'goth'), makeCandidate(legacy, 'mallrat')]);
  check('West 49 and mall rat recruits use their own name lists', !west.names.includes('Tyler') && !mallrat.names.includes('Tiffany')
    && recruits.every(([a, b]) => west.names.includes(a.name) && mallrat.names.includes(b.name) && b.name !== legacy.playerName));
  addCrew(legacy, { ...makeCandidate(legacy, 'goth'), name: 'Tyler' });
  offerCandidate(legacy, { ...makeCandidate(legacy, 'mallrat'), name: 'Tiffany' }, 'Hello');
  showVisitor(legacy, legacy.ladder[0]);
  legacy.modals[0].choices[0].disabled = 'Build another bed first';
  saveGame(legacy, 1);
  const fixed = loadGame(1)!;
  const visitorName = fixed.ladder[0].candidate.name;
  check('old saves repair generated names but keep the player identity', west.names.includes(fixed.crew[1].name)
    && fixed.crew[0].name === 'Josh' && fixed.crew[0].sprite === 'char.crew.drifter.f' && fixed.rng === legacy.rng
    && loadGame(1)!.crew[1].name === fixed.crew[1].name);
  check('waiting recruits match their page, log and conversation after loading', mallrat.names.includes(visitorName)
    && fixed.pager?.[0].from === visitorName && fixed.log.some((l) => l.from === visitorName)
    && fixed.modals[0].title.startsWith(visitorName) && !fixed.modals[0].body.includes('Tiffany'));
  check('an old offer no longer blocks joining over beds', !fixed.modals[0].choices[0].disabled);
  legacy.pager = [];
  saveGame(legacy, 1);
  const recovered = loadGame(1)!;
  check('old saves restore a missing visitor page', !!recovered.pager?.[0] && recovered.pager[0].id === recovered.ladder[0].pageId);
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
  check('the slot summary names the player',
    !!info && info.name === 'Ada' && info.cash === 77 && info.difficulty === 'hard' && info.slot === 2 && canLoad(info));

  const loaded = loadGame(2);
  check(
    'load keeps cash, seed, deck, bag, and an infinite bail',
    !!loaded && loaded.cash === 77 && loaded.seed === 42 && loaded.difficulty === 'hard' && loaded.version === SAVE_VERSION
      && loaded.deck[idx(10, 3)] === 1 && loaded.objects.length === 1 && loaded.objects[0].type === 'sleeping_bag'
      && loaded.crew[0].name === 'Ada' && loaded.crew[0].awayUntil === Infinity,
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
  store.set(key + '.meta', '{}');
  check('an incomplete summary is rebuilt from its save', slotInfo(2)?.name === 'Ada');
  const write = localStorage.setItem;
  localStorage.setItem = () => {
    throw new Error('quota');
  };
  check('a failed overwrite preserves the old game', !saveGame(b, 2) && loadGame(2)?.playerName === 'Ada');
  localStorage.setItem = (k, v) => {
    if (k.endsWith('.meta')) throw new Error('quota');
    write(k, v);
  };
  check('a full metadata cache cannot hide a saved game', saveGame(b, 2) && slotInfo(2)?.name === 'Bo' && loadGame(2)?.cash === 5);
  localStorage.setItem = write;
  saveGame(s, 2);
  const inProgress = JSON.parse(store.get(key)!);
  inProgress.version = 6;
  inProgress.crew[0].carrying = { cash: 5, food: 2, parts: 4, goods: 3 };
  store.set(key, JSON.stringify(inProgress));
  store.delete(key + '.meta');
  const credited = loadGame(2)!;
  check('version 6 saves credit outstanding rewards', canLoad(slotInfo(2)) && credited.cash === s.cash + 5
    && credited.crew[0].earned === s.crew[0].earned + 5 && credited.food === s.food + 2 && credited.parts === s.parts + 4
    && credited.goods === s.goods + 3 && !('carrying' in credited.crew[0]));
  saveGame(credited, 2);
  const reloaded = loadGame(2)!;
  check('a second load never pays twice', reloaded.food === credited.food && reloaded.parts === credited.parts
    && reloaded.goods === credited.goods && reloaded.cash === credited.cash);
  saveGame(s, 2);
  const old = JSON.parse(store.get(key)!);
  old.version = 4;
  for (const c of old.crew) delete c.calledOff;
  delete old.ladder;
  store.set(key, JSON.stringify(old));
  const upgraded = loadGame(2);
  check('a version 4 save upgrades',
    !!upgraded && upgraded.version === SAVE_VERSION && upgraded.crew[0].calledOff === '' && Array.isArray(upgraded.ladder));

  const broken = JSON.parse(store.get(key)!);
  broken.version = SAVE_VERSION + 1;
  store.set(key, JSON.stringify(broken));
  check('a different save version is refused', loadGame(2) === null && hasSave(2));
  store.set(key, '{not json');
  check('a corrupt save is refused', loadGame(2) === null);

  store.set(key, 'null');
  check('a null save cannot crash Continue', loadGame(2) === null);
  store.set(key, JSON.stringify({ ...s, deck: [] }));
  check('a truncated map is refused before starting', loadGame(2) === null);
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
  tick(s, 0.5);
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
  resolveHijinx(hung, 'hotdog', 2, hung.crew[0].id);
  check('hanging the hot dog puts it on the plywood',
    hung.objects.some((o) => o.type === 'hotdog' && idx(o.x, o.y) === hung.flags.starterBoard));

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
  tick(won, 0.5);
  check('owners play past the auction', won.over === null, won.over?.title);
  check('open stores pay rent at 6 AM', open > 0 && won.cash - before >= open * TENANT_RENT, `got ${won.cash - before}, ${open} stores`);

  const late = game();
  late.time = (AUCTION_DAY + 1) * 1440 + 359.9;
  late.lastDay = dayOf(late.time - 360);
  tick(late, 0.5);
  check('without the mall the run ends after the auction', late.over?.title === 'TIME UP');

  const lost = game();
  lost.cash = auctionBid(lost) - 100;
  resolveAuction(lost);
  check('losing the auction has no endless mode',
    !!lost.over && !lost.over.won && !lost.over.endless && (lost.over.scenes?.length ?? 0) > 0);

  check('the auction result names the winning bid', lost.over?.text.includes(auctionBid(lost).toLocaleString()) === true);

  const tie = game();
  tie.cash = auctionBid(tie);
  resolveAuction(tie);
  check('an exact tie goes to the developer', !!tie.over && !tie.over.won && tie.over.text.includes('matched'));

  won.suspicion = 100;
  tick(won, 0.5);
  check('owners can still be shut down', won.over?.title === 'CONDEMNED' && !won.over.endless);
}

function newSystems() {
  // Deck bridge protection
  const bridge = game();
  placeObject(bridge, 'deck', 10, 3);
  placeObject(bridge, 'deck', 11, 3);
  check('cannot demolish bridge deck connecting home', demolishAt(bridge, 10, 3) === 'Would cut off part of home');
  check('can demolish tip deck', demolishAt(bridge, 11, 3) === null);

  // Heavy gear can move until the inspector sets out.
  const mv = game();
  mv.cash = 1000;
  mv.parts = 100;
  placeObject(mv, 'deck', 10, 3);
  placeObject(mv, 'deck', 11, 3);
  placeObject(mv, 'tv', 10, 3);
  const tv = mv.objects[0];
  const visit = scheduleInspection(mv, LAYOUT.roomAt[idx(10, 3)], 'complaint', 'noise', { x: 10, y: 3 })!;
  check('can prepare for a scheduled inspection by moving heavy gear', moveObject(mv, tv, 11, 3) === null);
  visit.state = 'walking';
  check('cannot teleport heavy gear during an active inspection', moveObject(mv, tv, 10, 3) !== null && tv.x === 11);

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
  near('Pet Palace raccoons always cost $60', buildCost(pet, 'raccoon', 26, 20), 60);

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
  check('cash hits the bank immediately on work cycle', live.cash > cashBefore && bat.layer === 0,
    `before ${cashBefore}, after ${live.cash}`);

  const payout = runtime(live).worldQueue.at(-1);
  check('the splash matches the banked coins and does not replay after loading',
    payout?.kind === 'fountain' && payout.cash === live.cash - cashBefore && runtime(live).sfxQueue.includes('splash')
      && !runtime(forkGame(live)).worldQueue.length);

  // The Throne upgrades high-mood bonus from best stat to all stats
  const king = game();
  king.cash = 3000;
  king.parts = 105; // Splice plus the Throne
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
  sc.time = (startDay(sc) + 6) * 1440 + 6 * 60;
  runtime(sc).momentQueue.length = 0;
  rollNightScore(sc);
  check('nightly score waits until Level 3', !sc.score);
  sc.totalEarned = 600;
  rollNightScore(sc);
  check('nightly score spawns after Day 4 at Level 3', !!sc.score && sc.score.usesLeft > 0);
  check('the active tip points to its exact page',
    !!sc.score?.pageId && sc.pager?.some((p) => p.id === sc.score?.pageId && p.from === 'Hot Tip') === true);
  rollNightScore(sc);
  check('a new Hot Tip buzzes the phone once without a banner',
    runtime(sc).incomingTextId === sc.score?.pageId && runtime(sc).sfxQueue.filter((sound) => sound === 'phone').length === 1
      && !runtime(sc).momentQueue.length);
  const newest = phone(sc, 'Receiving', 'Same morning');
  check('simultaneous texts share one vibration and preview the newest message',
    runtime(sc).incomingTextId === newest && sc.pager?.at(-1)?.id === newest
      && runtime(sc).sfxQueue.filter((sound) => sound === 'phone').length === 1);
  runtime(sc).incomingTextId = undefined;
  rollNightScore(sc);
  check('the same Hot Tip does not buzz again', runtime(sc).incomingTextId === undefined);

  const own = game();
  own.cash = auctionBid(own) + 5000;
  resolveAuction(own);
  keepPlaying(own);
  closeStore(own, 'samgroovy');
  const rentBefore = dailyTenantRent(own);
  check('owner can lease vacant store to custom tenant',
    leaseTenant(own, LAYOUT.roomIndex['samgroovy'], 'lasertag') === null && dailyTenantRent(own) === rentBefore + 60);

  // Asbestos sign places directly on ceiling plywood and deters inspection
  const asb = game();
  asb.cash = 500;
  placeObject(asb, 'deck', 10, 3);
  check('asbestos warning sign places on ceiling plywood', placeObject(asb, 'asbestos', 10, 3) === null);
  check('asbestos sign deters nearby inspection immediately', forecastInspection(asb, inspectionAt('complaint')).verdict === 'sign');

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

  const step = (state: GameState) => guideStep(state)?.id;
  const s = game();
  const ui = { buildOpen: false, buildCategory: 'structure', paused: true,
    view: { layer: 1, build: null, moving: null, objectiveOpen: true } } as const;
  const target = (state: GameState) => openingPrompt(state, ui)?.target;
  check('the first prompt points to Build before any camera input', step(s) === 'deck' && target(s) === 'build');
  check('returning upstairs takes priority over building',
    openingPrompt(s, { ...ui, view: { ...ui.view, layer: 0 } })?.target === 'ceiling');
  check('opening Build points to plywood', openingPrompt(s, { ...ui, buildOpen: true })?.target === 'deck');
  check('hiding the hint silences the control highlights',
    openingPrompt(s, { ...ui, view: { ...ui.view, objectiveOpen: false } })?.target === null);
  execute(s, { type: 'guideAction', action: 'pan' });
  execute(s, { type: 'guideAction', action: 'mall' });
  check('old camera replays and saves still open at the deck', step(deserializeGame(serializeGame(s))!) === 'deck' && s.cash === 110);
  const plan = game();
  const bat = plan.crew[0];
  const board = idx(Math.floor(bat.x), Math.floor(bat.y));
  check('the first Bat sleeps on one plywood tile beside the clear hatch', bat.layer === 1 && bat.state === 'sleeping' && bat.bedId === -1
    && Math.abs(bat.x - LAYOUT.hatch.x - 0.5) + Math.abs(bat.y - LAYOUT.hatch.y - 0.5) === 1
    && plan.deck[board] === 1 && plan.deck.filter(Boolean).length === 1 && !plan.deck[idx(LAYOUT.hatch.x, LAYOUT.hatch.y)]);
  const reopened = deserializeGame(serializeGame(plan))!;
  tick(reopened, 1);
  check('the free board survives a reload without advancing the guide', reopened.crew[0].state === 'sleeping'
    && reopened.deck[board] === 1 && objectiveProgress(reopened) === '0/6' && reopened.cash === 110 && suggestDeck(reopened));
  setDeckTile(reopened, board, 0);
  revalidateRoutes(reopened);
  check('laying fresh plywood after losing the starter board counts toward the goal',
    !execute(reopened, { type: 'build', item: 'deck', x: Math.floor(bat.x), y: Math.floor(bat.y) })
      && objectiveProgress(reopened) === '1/6' && reopened.flags.firstBoard !== board && !suggestDeck(reopened));
  const room = dragTiles(10, 4, 12, 3);
  const reverse = dragTiles(12, 3, 10, 4);
  const quote = previewDrag(plan, 'deck', openingDeck);
  check('both drag directions quote six boards beside the sleeper for $36', board === idx(9, 4)
    && quote.size === 6 && Math.max(...quote.values()) === 36
    && [room, reverse].every((area) => area.length === 6 && area.every(([x, y]) => quote.has(idx(x, y)))));
  check('the suggested first drag meets the goal and leaves the hatch clear', suggestDeck(plan)
    && !execute(plan, { type: 'buildArea', item: 'deck', tiles: room }) && !suggestDeck(plan)
    && !plan.deck[idx(9, 3)] && plan.deck.filter(Boolean).length === 7 && step(plan) === 'bed' && plan.cash === 84);
  check('the sleeping bag cue points to Home first', openingPrompt(plan, { ...ui, buildOpen: true })?.target === 'living'
    && openingPrompt(plan, { ...ui, buildOpen: true, buildCategory: 'living' })?.target === 'sleeping_bag');
  const player = plan.crew[0].id;
  const poor = forkGame(plan);
  poor.cash = 0;
  check('the guide skips unaffordable furniture and unpowered lamps',
    !suggestFurnishing(poor, 'sleeping_bag') && !suggestFurnishing(plan, 'lamp'));
  const custom = forkGame(plan);
  execute(custom, { type: 'build', item: 'sleeping_bag', x: 10, y: 3 });
  const outlet = suggestFurnishing(custom, 'splice');
  if (outlet) execute(custom, { type: 'build', item: 'splice', ...outlet });
  const light = suggestFurnishing(custom, 'lamp');
  check('the splice leaves a bedside tile for a player who picked a different corner', light?.x === 11 && light.y === 3);
  const bag = suggestFurnishing(plan, 'sleeping_bag');
  check('the suggested bag fits on the first deck', !!bag && !execute(plan, { type: 'build', item: 'sleeping_bag', ...bag }));
  execute(plan, { type: 'assignJob', crewId: player, shift: 'night', job: 'fountain' });
  const resumed = deserializeGame(serializeGame(plan))!;
  check('the Night assignment survives a save with Day at Rest', resumed.time === s.time && target(resumed) === 'play'
    && scheduledJob(resumed, resumed.crew[0], 'day') === 'rest' && step(resumed) === 'pay' && resumed.cash === 74);
  for (let minute = 0; minute < 120 && resumed.crew[0].layer === 1; minute++) tick(resumed, 1);
  const recalled = forkGame(resumed);
  const escorted = forkGame(resumed);
  execute(recalled, { type: 'callHome', crewId: player });
  guardCatch(escorted, escorted.crew[0], escorted.npcs.find((n) => n.kind === 'guard')!);
  check('recall and escort before the first haul silence Play and job pointers', resumed.crew[0].layer === 0
    && escorted.crew[0].awayReason === 'escort' && shiftStatus(recalled, recalled.crew[0], 'night') === 'Off this shift'
    && [recalled, escorted].every((run) => step(run) === 'pay' && target(run) === null && !guideShift(run, guideStep(run)) && !news(run)));
  recalled.time += 1440;
  check('the next night resumes the fishing routine', target(recalled) === 'play');
  for (let minute = 0; minute < 240 && !resumed.flags.firstHaul; minute++) tick(resumed, 1);
  check('fishing pays on the suggested layout and sends the player upstairs', resumed.stats.fountainCash > 0 && step(resumed) === 'splice'
    && openingPrompt(resumed, { ...ui, view: { ...ui.view, layer: 0 } })?.target === 'ceiling');
  const splice = suggestFurnishing(resumed, 'splice');
  check('the splice suggestion skips the occupied tile', !!splice && !execute(resumed, { type: 'build', item: 'splice', ...splice })
    && step(resumed) === 'lamp' && !news(resumed) && resumed.cash === 59 + resumed.stats.fountainCash);
  const lamp = suggestFurnishing(resumed, 'lamp');
  check('the suggested lamp receives power', !!lamp && !execute(resumed, { type: 'build', item: 'lamp', ...lamp })
    && resumed.objects.some((o) => o.type === 'lamp' && o.powered));
  check('the suggested bed and lamp share the far edge with a clear path from the hatch',
    bag?.x === 12 && bag.y === 3 && lamp?.x === bag.x && lamp.y === 4 && splice?.x === 10 && splice.y === 4
      && !getDerived(resumed).objAt.has(idx(11, 3)) && !getDerived(resumed).objAt.has(idx(11, 4)));
  const lit = deserializeGame(serializeGame(resumed))!;
  check('the powered lamp brings the news once with no day job, even on reload', news(lit) === 1 && !openingPrompt(lit, ui)
    && !lit.flags.guideDay && lit.cash === 54 + lit.stats.fountainCash && lit.objective === 4);
  resolveModal(lit, lit.modals[0].id, lit.modals[0].choices[0].action);
  tick(lit, 1);
  check('West 49 gets the bill without another reward or announcement', lit.rooms[LAYOUT.roomIndex.hotspot].power > 0
    && lit.rooms[LAYOUT.roomIndex.corridor].power === 0 && !news(lit) && lit.cash === resumed.cash && !openingPrompt(lit, ui));

  const partial = game();
  execute(partial, { type: 'build', item: 'deck', x: 8, y: 3 });
  check('a different start leaves the player free to extend it', step(partial) === 'deck' && !suggestDeck(partial));
  const id = s.crew[0].id;
  const tiles: [number, number][] = [[10, 3], [11, 3], [12, 3], [10, 2], [11, 2], [12, 2]];
  execute(s, { type: 'buildArea', item: 'deck', tiles });
  check('six tiles lead to bedding', step(s) === 'bed');
  execute(s, { type: 'build', item: 'sleeping_bag', x: 10, y: 2 });
  check('a bed leads to the night shift', step(s) === 'night' && target(s) === 'jobs');
  execute(s, { type: 'assignJob', crewId: id, shift: 'night', job: 'fountain' });
  execute(s, { type: 'assignJob', crewId: id, shift: 'day', job: 'rest' });
  execute(s, { type: 'assignJob', crewId: id, shift: 'day', job: 'kiosk' });
  check('Rest and locked day jobs leave the guide on first pay', step(s) === 'pay' && !guideShift(s, guideStep(s)));
  execute(s, { type: 'assignJob', crewId: id, shift: 'day', job: 'samples' });
  execute(s, { type: 'assignJob', crewId: id, shift: 'day', job: 'rest' });
  check('an old day assignment flag does not skip first pay on reload',
    !!s.flags.guideDay && step(deserializeGame(serializeGame(s))!) === 'pay');
  check('a paused fishing shift points to Play', target(s) === 'play' && !openingPrompt(s, { ...ui, paused: false })?.target);
  const goods = deserializeGame(serializeGame(s))!;
  execute(goods, { type: 'assignJob', crewId: id, shift: 'night', job: 'dumpster' });
  check('a food-only shift still points to the Job Board for first pay', target(goods) === 'jobs');
  s.flags.firstHaul = 1;
  check('first pay leads to power even before the next minute', step(s) === 'splice');
  tick(s, 1);
  execute(s, { type: 'build', item: 'splice', x: 12, y: 2 });
  check('the splice leads to a lamp', step(s) === 'lamp');
  execute(s, { type: 'build', item: 'lamp', x: 11, y: 2 });
  check('finishing the guide brings the news and pays the original rewards', !step(s) && news(s) === 1 && s.cash === 54);
  runScript(s, startDay(s) + 4, 9);
  check('Day 4 does not repeat the news', news(s) === 1);

  const early = newGame({ name: 'Ada' }, 'hard', 1);
  early.modals = [];
  execute(early, { type: 'buildArea', item: 'deck', tiles: reverse });
  execute(early, { type: 'build', item: 'sleeping_bag', x: 12, y: 3 });
  execute(early, { type: 'build', item: 'splice', x: 10, y: 4 });
  execute(early, { type: 'build', item: 'lamp', x: 12, y: 4 });
  check('building ahead on Hard still waits for night work', early.cash === 4 && step(early) === 'night' && !news(early));
  execute(early, { type: 'assignJob', crewId: early.crew[0].id, shift: 'night', job: 'fountain' });
  for (let minute = 0; minute < 240 && !early.flags.auctionKnown; minute++) tick(early, 1);
  check('first pay settles both remaining rewards for an early lamp', !step(early) && news(early) === 1
    && early.stats.fountainCash > 0 && early.cash === 24 + early.stats.fountainCash);

  const broke = newGame({ name: 'Ada' }, 'hard', 1);
  broke.modals = [];
  broke.cash = 0;
  check('a broke start points to a night job instead of plywood', target(broke) === 'jobs' && !suggestDeck(broke)
    && guideShift(broke, guideStep(broke)) === 'night');
  execute(broke, { type: 'assignJob', crewId: broke.crew[0].id, shift: 'night', job: 'fountain' });
  check('a broke fisher can start the clock', target(broke) === 'play');
  for (let minute = 0; minute < 240 && broke.cash < 6; minute++) tick(broke, 1);
  check('a paid fisher can start laying plywood', target(broke) === 'build' && step(broke) === 'deck' && !news(broke));

  const slow = game();
  runScript(slow, startDay(slow) + 4, 9);
  check('Day 4 brings the news to an unfinished guide', news(slow) === 1 && !!slow.flags.auctionKnown);
}

function foodCourtTalk() {
  const s = game();
  s.time = 14 * 60;
  s.flags.ferret = 1;
  s.food = 0;
  updateBandit(s, 0.5);
  s.pet!.napping = false;
  const noise = new Float32Array(LAYOUT.roomAt.length);
  const diner = spawnNpc(s, 'shopper', 25, 9, { state: 'eating', timer: 32.2, meal: LAYOUT.roomIndex.sbarrito });
  const other = spawnNpc(s, 'shopper', 22, 9, { state: 'eating', timer: 32.2, meal: LAYOUT.roomIndex.jubilee });
  updateNpcs(s, 0.5, noise);
  check('one diner reacts to Bandit and the food is still in transit',
    !!diner.bubble && !other.bubble && visibleBandit(s)?.layer === 0 && s.food === 0);
  saveGame(s, 1);
  const loaded = loadGame(1)!;
  clearSave(1);
  check('the snack run survives a save', visibleBandit(loaded)?.layer === 0 && loaded.pet?.raid?.diner === diner.id);
  loaded.time += 20;
  const later = spawnNpc(loaded, 'shopper', 25, 9, { state: 'eating', timer: 32.2, meal: LAYOUT.roomIndex.teriyaki });
  updateNpcs(loaded, 0.5, noise);
  check('Bandit is back upstairs and leaves later trays alone', visibleBandit(loaded)?.layer === 1 && !later.bubble);
  atSixAM(loaded);
  check('the same snack arrives once at dawn',
    loaded.food === 1 && !loaded.pet?.raid && loaded.log.some((l) => l.text.includes('an A&W onion ring')));

  const home = game();
  home.flags.ferret = 1;
  updateBandit(home, 0.5);
  home.pet!.napping = false;
  Object.assign(home.crew[0], { state: 'idle', x: home.pet!.x, y: home.pet!.y, layer: 1 });
  banditForage(home);
  check('a Bat can greet Bandit after an unwitnessed trip', !!home.crew[0].bubble);

  const tills = game();
  tills.time = 780;
  const register = (x: number, room: number) => {
    const clerk = spawnNpc(tills, 'clerk', x, 4, { state: 'tending', route: room });
    const buyer = spawnNpc(tills, 'shopper', x, 6);
    startVisit(tills, buyer);
    return { clerk, buyer };
  };
  const first = register(20, LAYOUT.roomIndex.sbarrito);
  const next = register(22, LAYOUT.roomIndex.teriyaki);
  check('adjacent tills still sell without talking over one another',
    !!first.clerk.bubble && !next.clerk.bubble && next.buyer.state === 'buying');
  tills.time += 9;
  finishSale(tills, first.buyer, 9);
  finishSale(tills, next.buyer, 9);
  check('only the audible question gets an answer', !!first.buyer.bubble && !next.buyer.bubble);
}

function foodCourtDay() {
  const s = game(2);
  s.time = 359;
  let occupied = 0;
  let earlyVisitors = false;
  let distinctSeats = true;
  const served = new Set<number>();
  for (let minute = 360; minute <= 1350; minute++) {
    s.modals = [];
    tick(s, 1);
    const diners = s.npcs.filter((n) => n.state === 'eating' || n.state === 'toTable');
    if (new Set(diners.map((n) => n.goal)).size !== diners.length) distinctSeats = false;
    if (minute < 660 && s.npcs.some((n) => n.foodTrip && n.purchase)) earlyVisitors = true;
    if (diners.some((n) => n.state === 'eating')) occupied++;
    for (const n of diners) if (n.meal !== undefined) served.add(n.meal);
  }
  check('the first orders come in before 11 AM', earlyVisitors);
  check('the tables have company for most of the day', occupied > 660 * 0.7);
  check('all four kitchens serve meals without double-booking chairs', served.size === 4 && distinctSeats);
  check('the late diners go home', !s.npcs.some((n) => n.foodTrip));
}

function mallLife() {
  let s = game();
  const noise = new Float32Array(LAYOUT.roomAt.length);
  const clerks = () => s.npcs.filter((n) => n.kind === 'clerk');
  const advance = (minutes: number) => {
    for (let i = 0; i < minutes * 2; i++) {
      s.time += 0.5;
      if (Number.isInteger(s.time)) ensureStaff(s);
      updateNpcs(s, 0.5, noise);
    }
  };
  s.time = 359;
  advance(1);
  check('the first opener walks in before shoppers',
    clerks().length === 1 && clerks()[0].moving && !s.npcs.some((n) => n.kind === 'shopper'));
  advance(100);
  const early = clerks().length;
  advance(160);
  const shops = LAYOUT.rooms.filter((r) => ['store', 'anchor', 'food'].includes(r.kind));
  check('the shift fills gradually, one clerk per shop',
    early > 1 && early < shops.length && clerks().length === shops.length && new Set(clerks().map((n) => n.route)).size === shops.length);
  check('all opening routes reach the stores',
    clerks().every((n) => n.state !== 'commute' && LAYOUT.roomAt[idx(Math.floor(n.x), Math.floor(n.y))] === n.route));
  const cook = () => clerks().find((n) => n.route === LAYOUT.roomIndex.teriyaki)!;
  const dinerId = spawnNpc(s, 'shopper', 22, 6, { goal: idx(22, 6) }).id;
  advance(1);
  check('the cook greets a customer across the counter', cook().state === 'serving' && !!cook().bubble);
  saveGame(s, 1);
  s = loadGame(1)!;
  clearSave(1);
  const diner = s.npcs.find((n) => n.id === dinerId)!;
  check('a saved order resumes across the counter', diner.state === 'buying' && diner.purchase?.room === cook().route && !diner.moving);
  const next = spawnNpc(s, 'shopper', 23, 6, { goal: idx(23, 6) });
  advance(9);
  check('the next diner waits while the cook works', next.state === 'queue' && isCooking(cook()));
  check('the customer answers after the cook', !!diner.bubble && diner.bubble.until > s.time && cook().bubble!.until < s.time);
  advance(13);
  check('the next diner steps up to the free counter', next.goal === idx(22, 6) && next.state === 'buying');
  advance(32);
  check('the diner takes the right meal to either side of a table', diner.state === 'eating' && diner.meal === cook().route
    && [-1, 1].some((side) => LAYOUT.fixtures[LAYOUT.fixtureAt[diner.goal + side]]?.kind === 'table'));
  check('the next diner reserves a different chair', next.meal === cook().route && next.goal !== diner.goal);
  check('a tray clinks once when it lands',
    courtSound({ ...diner, timer: 42 }, 0.5) === 'clink' && !courtSound({ ...diner, timer: 41.5 }, 0.5));
  const clerk = clerks().find((n) => n.route === LAYOUT.roomIndex.samgroovy)!;
  for (let i = 0; i < 60 && (clerk.state !== 'tending' || clerk.timer < 2); i++) advance(1);
  const customer = spawnNpc(s, 'shopper', 8, 6);
  const wisher = spawnNpc(s, 'shopper', 24, 15);
  const fan = spawnNpc(s, 'shopper', 23, 16);
  Object.assign(s.crew[0], { state: 'working', activeJob: 'busk', layer: 0, x: 22.5, y: 16.5 });
  advance(1);
  check('court visitors make wishes and face the busker',
    wisher.state === 'wishing' && fan.state === 'listening' && fan.facing === Math.PI);
  advance(20);
  check('a sale leaves the shopper carrying a store bag', customer.bag === LAYOUT.rooms[clerk.route].accent);
  closeStore(s, 'samgroovy');
  advance(90);
  check('a closed shop loses its clerk', !clerks().some((n) => n.route === clerk.route));
  const late = spawnNpc(s, 'shopper', 22, 6, { goal: idx(22, 6) });
  advance(1);
  s.time = 21 * 60;
  advance(15);
  check('closing interrupts an unfinished order', late.state === 'leaving' && !late.purchase && !late.meal);
  check('staff stay to tidy up after shoppers leave', clerks().some((n) => n.state === 'closingUp'));
  advance(35);
  check('clerks stagger their departures', clerks().some((n) => n.state === 'offduty') && clerks().some((n) => n.state === 'closingUp'));
  advance(140);
  check('clerks finish walking out after closing', !clerks().length);
  s.time = 56 * 1440 + 4 * 60 - 1; // Black Friday
  advance(30);
  check('the early opening brings staff in before dawn', clerks().length > 0 && clerks().length < shops.length);
  advance(31);
  check('the short morning still fills every active shop', clerks().length === shops.length - 1);
  s.time = 85 * 1440 - 1;
  advance(1);
  s.time = 85 * 1440 + 8 * 60; // Dec 25
  advance(60);
  check('no staff commute on Christmas', !clerks().length);
}

function determinism() {
  const play = (seed: number) => {
    const s = game(seed);
    tick(s, 12);
    return JSON.stringify(s);
  };
  const fresh = game(7);
  saveGame(fresh, 1);
  tick(fresh, 12);
  const restored = loadGame(1)!;
  tick(restored, 12);
  check('loading the opening save preserves the random sequence', JSON.stringify(fresh) === JSON.stringify(restored));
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
    runScript(s, startDay(s) + 11, 15);
    if (s.ladder[0]?.candidate.archetype === 'theater') theaters++;
  }
  check('busking tends to attract a Theater Kid', theaters >= 8, `${theaters}/20`);

  const naps = (affinity: number) => {
    const s = game();
    s.time = (startDay(s) + 10) * 1440 + 6 * 60;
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
  check('Halloween names the Bat it let off the hook',
    spooky.crew[0].heat === 0 && spooky.log.some((l) => l.text.includes(`past ${spooky.crew[0].name}`)));

  const hungry = game();
  hungry.food = 0;
  const cash = hungry.cash;
  serveMeal(hungry);
  check('a covered shortage leaves a receipt without an alert',
    hungry.cash === cash - 3 && hungry.lastMeal?.bill === 3 && !hungry.missedMeals
      && hungry.log.at(-1)?.kind === 'info' && hungry.log.at(-1)?.text === 'Bought 1 portion for $3.');
  hungry.cash = 0;
  serveMeal(hungry);
  check('an empty stash reports a missed meal', hungry.missedMeals === 1 && hungry.log.at(-1)?.text.includes('0/1 portion') === true);
}

function charmTipChecks() {
  // The same draw picks Charm when it's eligible.
  function roll(offset: number, stock = 1, vacant = false) {
    const s = game(2);
    s.time = (startDay(s) + 6) * 1440 + 360;
    s.totalEarned = levelInfo(s, 9).earned + offset;
    s.rooms[LAYOUT.roomIndex.zalez].vacant = vacant;
    s.pools.zalez = stock;
    rollNightScore(s);
    return s;
  }
  check('Charm stays out of the tip pool before level 9, after closure or once looted',
    [roll(-1), roll(0, 1, true), roll(0, 0)].every((s) => s.score?.id !== 'zalez' && orderDay(s, 'zalez') === null));
  const s = roll(0);
  const c = s.crew[0];
  c.nightJob = 'fountain';
  check('Charm fills a single Hot Tip slot and warns about motion sensors',
    s.score?.id === 'zalez' && s.score.usesLeft === 1 && orderDay(s, 'score') === null
      && !!s.pager?.some((p) =>
        p.id === s.score?.pageId && p.from === 'Hot Tip' && p.text.includes('Charm') && /motion sensors/i.test(p.text)
        && !/trip the breakers/i.test(p.text)
      ));
  setAssignment(s, c, 'night', 'zalez');
  saveGame(s, 1);
  const missed = loadGame(1)!;
  clearSave(1);
  check('the Charm tip survives reload', scheduledJob(missed, missed.crew[0], 'night') === 'zalez');
  missed.time += 1440;
  rollNightScore(missed);
  setAssignment(missed, missed.crew[0], 'night', 'zalez');
  check('a missed Charm tip leaves the case intact and restores the routine at dawn',
    !missed.score && missed.pools.zalez === 1 && scheduledJob(missed, missed.crew[0], 'night') === 'fountain');

  s.time += 17 * 60;
  s.gary.recruited = true;
  check('Gary cannot bypass the Charm rope', !!jobBlocked(s, c, 'zalez')?.includes('Rope Drop'));
  const { x, y } = LAYOUT.spots.zalez;
  for (let i = 0; i < N; i++) if (LAYOUT.ceilingKind[i] === C_OPEN) s.deck[i] = 1;
  markDirty(s);
  s.cash = 1000;
  check('the marked Charm tile accepts a Rope Drop', placeObject(s, 'rope', x, y) === null);
  check('Charm shows the live sensors without giving away the solution', jobBlocked(s, c, 'zalez') === 'Motion sensors live');
  s.flags.blackoutUntil = s.time + 200;
  s.goods = getDerived(s).goodsCap;
  check('the Charm preview never promises goods with a full stash', !jobEstimate(s, c, 'zalez').yields.includes('goods'));
  s.goods = 0;
  const cash = s.cash;
  const diamonds = s.score!.goods;
  while (s.score && s.time < s.flags.blackoutUntil) {
    s.time += 0.5;
    updateCrew(s, c, 0.5);
  }
  check('the heist pays out once, ends the tip and triggers the aftermath',
    s.cash > cash + 1500 && s.pools.zalez === 0 && s.flags.zalezHit === 1 && !s.score);
  check('the Charm runner rests and remains available tonight',
    assignedJob(s, c) === 'rest' && shiftStatus(s, c, 'night') === null && c.nightJob === 'fountain');
  check('Charm goods are available before the climb home', c.layer === 0 && s.goods === diamonds);
  crewCaught(s, c, 'Gary');
  check('arrest leaves completed rewards intact', c.state === 'away' && s.goods === diamonds && s.cash > cash + 1500);
}

function gameplayChecks() {
  const s = game(3); // The Zellers trailer uses the generic two-haul order.
  const c = s.crew[0];
  check('closing opens the night board', upcomingShift(s) === 'night');
  s.time = (startDay(s) + 6) * 1440 + 6 * 60;
  check('morning opens the day board', upcomingShift(s) === 'day');
  s.totalEarned = levelInfo(s, 10).earned;
  rollNightScore(s);
  c.nightJob = 'fountain';
  setAssignment(s, c, 'night', 'score');
  saveGame(s, 1);
  const loaded = loadGame(1)!;
  clearSave(1);
  check('a saved tip keeps the regular job',
    scheduledJob(loaded, loaded.crew[0], 'night') === 'score' && loaded.crew[0].nightJob === 'fountain');
  const cancelled = forkGame(loaded);
  const cancel = { type: 'cancelJob', shift: 'night', crewId: c.id } as const;
  check('cancelling a loaded tip restores the routine', execute(cancelled, cancel) === null
    && scheduledJob(cancelled, cancelled.crew[0], 'night') === 'fountain' && !cancelled.crew[0].nightOrder);
  check('clearing a regular job leaves it at rest', execute(cancelled, cancel) === null && cancelled.crew[0].nightJob === 'rest');
  const tip = forkGame(s);
  tip.time += 17 * 60;
  Object.assign(tip.score!, { cash: 100, goods: 4, parts: 5, usesLeft: 1, needsRope: false });
  Object.assign(tip.crew[0], { x: tip.score!.x + 0.5, y: tip.score!.y + 0.5, layer: 0, state: 'working', activeJob: 'score',
    workTimer: 0.5 });
  tip.parts = getDerived(tip).partsCap - 2;
  updateCrew(tip, tip.crew[0], 0.5);
  check('one Hot Tip pays cash, goods and only the parts that fit before returning',
    !tip.score && tip.crew[0].layer === 0 && tip.cash > s.cash && tip.goods === 4 && tip.parts === getDerived(tip).partsCap);
  saveGame(tip, 1);
  const rested = loadGame(1)!;
  clearSave(1);
  const runner = rested.crew[0];
  rested.time += 90;
  check('after reload and midnight the finished tip still shows Rest without a recall',
    assignedJob(rested, runner) === 'rest' && runner.nightJob === 'fountain' && shiftStatus(rested, runner, 'night') === null);
  check('the same Bat can take a new one-off job that night',
    execute(rested, { type: 'assignJob', shift: 'night', crewId: runner.id, job: 'breakers' }) === null
      && planJob(rested, runner) === 'breakers' && runner.nightJob === 'fountain');
  tip.pools.fountain = 60;
  const tired = forkGame(tip);
  tired.crew[0].energy = 5;
  check('assigning another job cannot turn an exhausted Bat around',
    execute(tired, { type: 'assignJob', shift: 'night', crewId: tired.crew[0].id, job: 'fountain' }) === null
      && tired.crew[0].state === 'toHome' && planJob(tired, tired.crew[0]) === 'rest');
  check('the regular job can be resumed as soon as the tip is finished',
    execute(tip, { type: 'assignJob', shift: 'night', crewId: tip.crew[0].id, job: 'fountain' }) === null
      && planJob(tip, tip.crew[0]) === 'fountain');
  updateCrew(tip, tip.crew[0], 0.5);
  check('a reassigned Bat goes straight to the new job from the mall floor',
    tip.crew[0].state === 'toWork' && tip.crew[0].activeJob === 'fountain' && tip.crew[0].layer === 0);

  const team = forkGame(s);
  team.time += 18 * 60;
  const partner = addCrew(team, makeCandidate(team, 'goth'));
  Object.assign(team.score!, { usesLeft: 2, needsRope: false });
  setAssignment(team, partner, 'night', 'score');
  const lead = team.crew[0];
  Object.assign(lead, { layer: 0, state: 'working', activeJob: 'score', workTimer: 0 });
  updateCrew(team, lead, 0.5);
  check('a partial haul keeps the Hot Tip active for both Bats',
    team.score?.usesLeft === 1 && team.crew.every((bat) => assignedJob(team, bat) === 'score'));
  lead.workTimer = 0;
  updateCrew(team, lead, 0.5);
  check('the final haul releases everyone on that tip',
    !team.score && team.crew.every((bat) => assignedJob(team, bat) === 'rest' && shiftStatus(team, bat, 'night') === null));
  team.time += 6 * 60;
  check('temporary Rest expires at dawn', scheduledJob(team, lead, 'night') === 'fountain');
  loaded.score = null;
  loaded.time += 5 * 1440;
  rollNightScore(loaded);
  check('an expired assignment never signs up for a new tip',
    !!loaded.score && scheduledJob(loaded, loaded.crew[0], 'night') === 'fountain');
  s.time = (startDay(s) + 6) * 1440 + 23 * 60;
  setAssignment(s, c, 'night', 'breakers');
  Object.assign(c, { layer: 0, state: 'working', activeJob: 'breakers', workTimer: 0 });
  updateCrew(s, c, 0.5);
  check('breaker trip finishes once and keeps the routine',
    (s.flags.blackoutUntil ?? 0) > s.time && assignedJob(s, c) === 'rest' && c.nightJob === 'fountain');
  check('the electrician is available after the cut', shiftStatus(s, c, 'night') === null);
  callOff(s, c);
  check('board explains a deliberate recall', shiftStatus(s, c, 'night') === 'Off this shift');
  s.time += 1440;
  check('next night resumes the routine', planJob(s, c) === 'fountain');
  c.dayJob = 'busk';
  const saleDay = 56;
  const hours = mallHours(saleDay)!;
  const book = () => execute(s, { type: 'assignJob', crewId: c.id, shift: 'day', job: 'doorbuster' });
  s.time = (saleDay - 3) * 1440 + 720;
  check('Black Friday cannot be booked in advance', !offered(s, 'day', 'doorbuster') && book() === 'Unavailable'
    && !c.dayOrder && assignedJob(s, c) === 'busk');
  s.time = saleDay * 1440 + hours.open - 1;
  check('doorbuster waits for the doors to open', !offered(s, 'day', 'doorbuster'));
  s.time++;
  check('doorbuster is available at opening', !book() && assignedJob(s, c) === 'doorbuster');
  s.time = saleDay * 1440 + hours.close;
  check('doorbuster leaves the board at closing', !offered(s, 'day', 'doorbuster') && scheduledJob(s, c, 'day') === 'busk');
  s.time = (saleDay + 1) * 1440 + 720;
  check('regular day job resumes the next day', assignedJob(s, c) === 'busk');
  s.time = 65 * 1440 + 720;
  check('December prices use three pop-up attempts', saleTerms(s, c, 'popup', 1).attempts === 3);

  const samples = game();
  const bat = samples.crew[0];
  samples.time = startDay(samples) * 1440 + 720;
  Object.assign(bat, { layer: 0, state: 'working', activeJob: 'samples', dayJob: 'samples', workTimer: 1 });
  samples.food = 11;
  const available = 8;
  samples.pools.samples = available;
  updateCrew(samples, bat, 0.5);
  check('sample supply stays visible with one slot free',
    freeSpace(samples, 'food') === 1 && jobEstimate(samples, bat, 'samples').limit === '8 food left today');
  updateCrew(samples, bat, 0.5);
  check('samples fill the last slot downstairs and leave excess at the counter',
    bat.layer === 0 && samples.food === 12 && samples.pools.samples === available - 1 && bat.bubble?.text === '+1 food');
  check('day jobs do not complete a night objective', !samples.flags.firstHaul);
  check('a full stash blocks another trip without hiding the remaining samples',
    jobBlocked(samples, bat, 'samples') === 'Food storage full' && jobEstimate(samples, bat, 'samples').limit === '7 food left today');
  serveMeal(samples);
  check('collection resumes when space opens', !jobBlocked(samples, bat, 'samples'));

  const idle = game();
  idle.crew[0].nightJob = 'arcade';
  tick(idle, 505);
  check('unavailable night work earns no clean streak', idle.stats.nightsClean === 0);
  const empty = game();
  empty.time = 23 * 60;
  empty.pools.fountain = 0;
  const fisher = empty.crew[0];
  Object.assign(fisher, { layer: 0, state: 'working', activeJob: 'fountain', nightJob: 'fountain', workTimer: 0 });
  updateCrew(empty, fisher, 0.5);
  check('a fountain emptied mid-cycle gives no clean-night credit', fisher.workedNight === undefined && !empty.flags.firstHaul);
  const late = game();
  late.time = 1799;
  late.crew[0].workedNight = 0;
  late.crew[0].layer = 0;
  late.crew[0].timer = 100;
  tick(late, 1);
  check('a worker still out at dawn has no credit yet', late.stats.nightsClean === 0);
  late.crew[0].layer = 1;
  tick(late, 1);
  check('return after dawn credits the correct night once', late.stats.nightsClean === 1);

  const grid = game();
  grid.cash = grid.parts = grid.totalEarned = levelInfo(grid, 10).earned;
  for (let x = 10; x <= 13; x++) placeObject(grid, 'deck', x, 3);
  placeObject(grid, 'splice', 10, 3);
  placeObject(grid, 'hot_tub', 11, 3);
  placeObject(grid, 'fridge', 12, 3);
  const before = getDerived(grid);
  const plan = previewPower(grid, 'tv', 13, 3, null);
  check('preview identifies a fridge that would lose power', plan?.disconnected[0]?.type === 'fridge');
  check('preview does not change live power', getDerived(grid) === before && !!before.fridge && grid.objects.length === 3);
  placeObject(grid, 'tv', 13, 3);
  check('placement matches the power forecast', !getDerived(grid).fridge);
}

charmTipChecks();
gameplayChecks();
checkKingdom();
checkPhone();
checkLessons();
illustratedEvents();
departments();
popupStaff();
storefrontPricing();
checkSprites();
checkCharacterArt();
checkRendering();
checkDialogue();
lighting();
soundtrack();
musicRotation();
mallAudio();
placement();
placementFeedback();
playerFeedback();
jobs();
suspicion();
inspections();
decoys();
queue();
shifts();
stores();
moving();
workshop();
returnFromCounty();
simultaneousArrests();
playtest();
floorSleep();
saves();
checkSaveRecovery();
checkAnalytics();
hijinx();
ending();
guide();
mallLife();
foodCourtDay();
foodCourtTalk();
determinism();
checkArchitecture();
checkInspections();
checkDiagnostics();
orchestration();
newSystems();
checkHomeDetails();
checkGary();
checkMallDetails();
checkEncounters();
checkTransitions();

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log('all checks passed');
