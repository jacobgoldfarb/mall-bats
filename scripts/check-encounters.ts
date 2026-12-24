import assert from 'node:assert/strict';
import { loadGame, newGame, saveGame } from '../src/game/create';
import { updateCrew } from '../src/game/crew';
import { bedtime, lampAsleep, mailedParcel, mallEncounters, morningMail, shopperRole, tiptoeing } from '../src/game/encounters';
import { keepPlaying, resolveAuction } from '../src/game/ending';
import { resolveHijinx, ventOfferings } from '../src/game/hijinx';
import { revealInspection } from '../src/game/inspect';
import { LAYOUT, idx, N } from '../src/game/layout';
import { spawnNpc, updateMallItems } from '../src/game/npc';
import { rand } from '../src/game/ops';
import { addCrew, makeCandidate } from '../src/game/recruit';
import { placeObject, tick } from '../src/game/sim';
import { addObject, getDerived, markDirty } from '../src/game/world';

function game() {
  const s = newGame({ name: 'Jess' }, 'normal', 56);
  s.modals = [];
  s.cash = s.totalEarned = 100000;
  s.level = 10;
  s.time = 1400;
  return s;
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
  rand.state = 7;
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
  rand.state = 1;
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
  markDirty();
  updateMallItems(s);
  assert(!s.objects.includes(sign));
  const room = LAYOUT.roomIndex.samgroovy;
  for (const x of [8, 9]) addObject(s, 'raccoon', x, 6);
  getDerived(s);
  revealInspection(s, { kind: 'pest', id: 1, at: s.time, room, x: 8, y: 6, radius: 3, state: 'scheduled', npcId: -1, reason: 'check' });
  assert(s.log.some((l) => l.kind === 'pa' && l.text.includes('breeding pair')));
  assert.equal(s.objects.filter((o) => o.type === 'raccoon').length, 1);
}

export function checkEncounters() {
  callbacks();
  reunions();
  housemates();
  decoys();
}
