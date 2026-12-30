import { runtime } from '../src/game/engine/runtime';
import { awayStatus, detectionReading, heatReading, nightWarning } from '../src/ui/format';
import assert from 'node:assert/strict';
import { soundField } from '../src/audio/world';
import { execute, staffing } from '../src/game/commands';
import { closeCall, guardRecord, nextCatch, nightRisk, probationUntil, recordRaid, watchedSpot } from '../src/game/security';
import { deserializeGame, serializeGame } from '../src/game/serialization';
import { newGame } from '../src/game/create';
import { addCrew, makeCandidate, updateCrew } from '../src/game/crew';
import { devEvents, resolveModal } from '../src/game/events';
import { deskBreak } from '../src/game/downtime';
import { garyPatrol, onWayToWork } from '../src/game/gary';
import { jobEstimate } from '../src/game/jobs';
import { LAYOUT, N, idx } from '../src/game/layout';
import { detection, ensureStaff, knockCeiling, knockTarget, spawnNpc, updateMallItems, updateNpcs } from '../src/game/npc';
import { tick } from '../src/game/sim';
import type { GameState } from '../src/game/state';
import { formatDeadline, mallHours } from '../src/game/time';
import { addObject, mallWalkable } from '../src/game/world';
import { isoX, isoY } from '../src/render/iso';

function game(): GameState {
  const s = newGame({ name: 'Jace' }, 'normal', 99);
  s.time = 1400;
  s.modals = [];
  return s;
}

const hear = (s: GameState, x: number, y: number, roof = false) =>
  soundField(s, { cam: { x: 600 - isoX(x, y), y: 400 - isoY(x, y), zoom: 1 }, width: 1200, height: 800 }, roof);

function answer() {
  const s = game();
  s.gary.insider = true;
  const guard = spawnNpc(s, 'guard', 9, 3, { name: 'Gary', isGary: true, state: 'patrol' });
  assert.equal(knockCeiling(s, 9, 3), null);
  assert.equal(runtime(s).sfxQueue.at(-1), 'knockBack');
  assert.equal(guard.state, 'investigate');
  guard.state = 'patrol';
  s.time += 21;
  assert.equal(knockCeiling(s, 9, 3), null);
  assert.equal(runtime(s).sfxQueue.at(-1), 'huh');
}

function petAndKeys() {
  const s = game();
  const g = spawnNpc(s, 'guard', 9, 3, { name: 'Gary', isGary: true, state: 'investigate' });
  const egg = addObject(s, 'tamagotchi', 9, 3);
  Object.assign(egg, { delivered: true, beeping: true, luredBy: g.id });
  updateMallItems(s);
  assert.equal(s.flags.garyPetAt, s.time);
  const later: GameState = JSON.parse(JSON.stringify(s));
  later.npcs = [];
  later.time += 15 * 1440;
  ensureStaff(later);
  const guard = later.npcs.find((n) => n.isGary)!;
  updateNpcs(later, 0.5, new Float32Array(N));
  assert.equal(later.flags.garyFedAt, later.time);
  assert.equal(guard.bubble?.text, 'Still hungry, pal?');
  assert.equal(deskBreak(later, guard), undefined, 'the pet takes priority over the coffee');
  const desk = { ...later, time: later.time + 10 };
  assert.equal(deskBreak(desk, guard), 'coffee');
  assert.equal(deskBreak(desk, { ...guard, timer: 10 }), 'pad');
  assert.equal(deskBreak(desk, { ...guard, state: 'chase' }), undefined);
  guard.moving = true;
  assert.equal(hear(later, 33.5, 1.5).keys, 1);
  later.npcs = [];
  later.gary.recruited = later.gary.replaced = true;
  const bat = addCrew(later, makeCandidate(later, 'gary'));
  bat.moving = true;
  ensureStaff(later);
  const replacement = later.npcs.find((n) => n.kind === 'guard')!;
  replacement.moving = true;
  assert.equal(hear(later, 33.5, 1.5).replacementKeys, 1);
  assert.equal(hear(later, 33.5, 1.5).keys, 0);
  assert.equal(hear(later, bat.x, bat.y, true).keys, 1);
  later.pools.lostfound = 4;
  later.totalEarned = 100000;
  Object.assign(bat, { layer: 0, x: 34.5, y: 0.5, state: 'toWork', activeJob: 'lostfound', nightJob: 'lostfound' });
  updateCrew(later, bat, 0.5);
  assert.equal(bat.thought, 'I put that there.');
}

function learnSong() {
  const s = game();
  Object.assign(s.crew[0], { x: 22.5, y: 16.5, layer: 0, state: 'working', activeJob: 'busk' });
  for (const day of [1, 2]) {
    const close = day * 1440 + mallHours(day)!.close;
    for (s.time = close - 100; s.time < close; s.time++) {
      const pos = onWayToWork(s);
      if (pos) assert.ok(mallWalkable(idx(Math.floor(pos.x), Math.floor(pos.y))));
      ensureStaff(s);
    }
    assert.equal(s.flags.garyShows, day);
  }
  const g = spawnNpc(s, 'guard', 22, 15, { name: 'Gary', isGary: true, state: 'patrol', moving: true });
  const rng = s.rng;
  garyPatrol(s, g);
  assert.equal(s.flags.garyWhistledAt, s.time);
  assert.equal(s.rng, rng);
}

function cookies() {
  const s = game();
  s.time = 85 * 1440 + 720;
  devEvents.fireScripted(s, 'xmasGary');
  resolveModal(s, s.modals[0].id, 'xmasgary');
  s.lastDay = 85;
  s.time = 86 * 1440 + 359.5;
  tick(s, 0.5);
  assert.ok((s.flags.garyCookiesUntil ?? 0) > s.time);
  assert.equal(s.log.find((l) => l.text.includes('Twelve cookies'))?.focus?.x, LAYOUT.hatch.x);
}

function arcade() {
  const s = game();
  s.time = 720;
  const o = addObject(s, 'arcade', 34, 9);
  o.powered = true;
  o.usedUntil = s.time + 1;
  assert.equal(hear(s, 34.5, 9.5, true).arcade, 1);
  assert.equal(hear(s, 34.5, 9.5).arcade, 1);
  s.rooms[LAYOUT.roomIndex.funzone].vacant = true;
  assert.equal(hear(s, 34.5, 9.5).arcade, 0);
}

const reload = (s: GameState) => deserializeGame(serializeGame(s))!;

function runIns() {
  let s = game();
  const runner = s.crew[0];
  assert.equal(heatReading(runner), '0/100');
  runner.nightJob = 'fountain';
  runner.dayJob = 'busk';
  runner.nightOrder = { job: 'breakers', day: 0 };
  Object.assign(runner, { x: 10.5, y: 3.5, layer: 0, state: 'working', detect: 0.99 });
  const gary = spawnNpc(s, 'guard', 10, 3, { name: 'Gary', isGary: true, state: 'patrol' });
  detection(s, 0.5);
  assert.equal(gary.state, 'chase');
  assert.equal(closeCall(s), runner);
  assert.equal(runtime(s).noticeQueue.length, 0);
  assert.equal(guardRecord(s, runner), 0, 'being spotted alone does not count');
  assert.equal(nightWarning(s, runner), '');
  const sighting = s.log.at(-1)!;
  assert.match(sighting.text, /Gary chased Jace/);
  assert.deepEqual(sighting.focus, { x: 10, y: 3, layer: 0 });
  runner.x = 11.05;
  const noise = new Float32Array(N);
  const initial = s.suspicion;
  updateNpcs(s, 0.5, noise);
  assert.equal(runner.awayReason, 'escort');
  const escort = s.log.at(-1)!;
  assert.match(escort.text, /Service Corridor.*Gary walked Jace out/);
  assert.ok(escort.text.includes(formatDeadline(runner.awayUntil)));
  assert.deepEqual(escort.focus, { x: 11, y: 3, layer: 0 });
  assert.equal(awayStatus(s, runner).remaining, '12h');
  assert.equal(awayStatus(s, runner).back, `Back ${formatDeadline(runner.awayUntil)}`);
  assert.equal(closeCall(s), undefined);
  assert.equal(runtime(s).noticeQueue.length, 1);
  assert.equal(runner.awayUntil - s.time, 12 * 60);
  assert.equal(s.stats.escorts, 1);
  assert.equal(staffing(s, null, 'night', 'fountain').reserved[0], runner);
  assert.equal(staffing(s, null, 'night', 'breakers').unavailable, null);
  assert.equal(runner.nightOrder, undefined);
  assert.equal(s.stats.caught, 0);
  assert.equal(s.suspicion - initial, 2);
  assert.equal(s.modals.length, 0);
  s = reload(s);
  assert.deepEqual(s.log.at(-1)?.focus, escort.focus);
  const first = s.crew[0];
  s.time = first.awayUntil;
  updateCrew(s, first, 0.5);
  assert.equal(first.state, 'idle');
  assert.equal(first.nightJob, 'fountain');
  assert.equal(first.dayJob, 'busk');
  assert.equal(nextCatch(s, first), 'probation');
  assert.equal(nightWarning(s, first), 'Probation if caught');
  first.heat = 60;
  assert.equal(nightWarning(s, first), 'Arrest if caught', 'the sighting and probation would put Heat at 100');
  first.state = 'fleeing';
  assert.equal(nightWarning(s, first), 'Probation if caught', 'a chase already includes the sighting');
  const friend = addCrew(s, makeCandidate(s, 'emo'));
  assert.equal(guardRecord(s, friend), 0);
  assert.equal(nightWarning(s, friend), '');
  s.npcs = [];
  s.time += 12 * 60;
  Object.assign(first, { layer: 0, state: 'fleeing', heat: 0 });
  const guard = spawnNpc(s, 'guard', 9, 3, { name: 'Officer Reyes', state: 'chase', chaseId: first.id });
  const before = s.suspicion;
  updateNpcs(s, 0.5, noise);
  assert.equal(first.awayReason, 'probation', 'the next guard shares Gary’s record');
  assert.match(s.log.at(-1)!.text, /Service Corridor.*Officer Reyes put Jace on probation/);
  assert.deepEqual(s.log.at(-1)?.focus, { x: 9, y: 3, layer: 0 });
  assert.equal(guard.bubble?.text, 'Next time, I call the cops.');
  assert.ok(runtime(s).noticeQueue[0].includes(guard.bubble.text), 'the warning reaches the ceiling too');
  assert.equal(first.awayUntil - s.time, 24 * 60);
  assert.equal(s.suspicion - before, 5);
  assert.equal(first.heat, 25);
  assert.equal(s.stats.probations, 1);
  assert.ok(Object.values(s.memories ?? {}).some((m) => m.value === -5 && m.until === s.time + 2 * 1440));
  assert.equal(s.modals.length, 0);
  s = reload(s);
  const bat = s.crew[0];
  assert.equal(awayStatus(s, bat).label, 'Probation');
  assert.equal(awayStatus(s, bat).remaining, '1d');
  assert.equal(probationUntil(s, bat), s.time + 7 * 1440);
  s.time = bat.awayUntil;
  updateCrew(s, bat, 0.5);
  assert.equal(nextCatch(s, bat), 'arrest');
  assert.equal(nightWarning(s, bat), 'Arrest if caught');
  s.cash = 10000;
  Object.assign(bat, { layer: 0, state: 'fleeing' });
  s.npcs[0].state = 'chase';
  s.npcs[0].chaseId = bat.id;
  updateNpcs(s, 0.5, noise);
  assert.equal(s.stats.caught, 1);
  assert.match(s.log.at(-1)!.text, /Service Corridor.*Officer Reyes caught Jace.*arrest/i);
  assert.deepEqual(s.log.at(-1)?.focus, { x: 9, y: 3, layer: 0 });
  assert.equal(s.modals[0].art, 'caught');
  assert.equal(awayStatus(s, bat).label, 'In custody');
  assert.equal(awayStatus(s, bat).remaining, '');
  const paid = reload(s);
  assert.ok(resolveModal(paid, paid.modals[0].id, paid.modals[0].choices[0].action));
  const bailed = reload(paid);
  const released = bailed.crew[0];
  assert.equal(awayStatus(bailed, released).label, 'Bail posted');
  bailed.time = released.awayUntil;
  updateCrew(bailed, released, 0.5);
  assert.equal(released.awayReason, undefined);
  assert.equal(released.nightJob, 'rest');
  assert.equal(nightWarning(bailed, released), 'Arrest if caught');
  resolveModal(s, s.modals[0].id, s.modals[0].choices[1].action);
  s.time = bat.awayUntil - 61;
  assert.equal(awayStatus(s, bat).label, 'In county');
  assert.equal(awayStatus(s, bat).remaining, '1h 1m');
  s.time = bat.awayUntil;
  updateCrew(s, bat, 0.5);
  assert.equal(guardRecord(s, bat), 2, 'county release starts probation');
  assert.equal(nightWarning(s, bat), 'Arrest if caught');
  s.time += 7 * 1440;
  assert.equal(guardRecord(s, bat), 1);
  assert.equal(probationUntil(s, bat), undefined);
  assert.equal(nightWarning(s, bat), 'Probation if caught');
  s.time += 7 * 1440;
  assert.equal(guardRecord(s, bat), 0);
  assert.equal(nightWarning(s, bat), '');
  bat.heat = 85;
  assert.equal(nightWarning(s, bat), 'Arrest if caught');
  bat.heat = 100;
  assert.equal(nextCatch(s, bat), 'arrest');
}

function lockdownBlackout() {
  for (const [before, handy] of [[73, 1], [74, 5], [80, 3]]) {
    const s = game();
    s.totalEarned = 100000;
    s.npcs = [];
    s.suspicion = before;
    const bat = s.crew[0];
    bat.handy = handy;
    const preview = jobEstimate(s, bat, 'breakers');
    assert.match(preview.limit!, /\+6 Suspicion/);
    assert.equal(preview.limit!.includes('Triggers Lockdown'), before === 74);
    assert.equal(execute(s, { type: 'assignJob', crewId: bat.id, shift: 'night', job: 'breakers' }), null);
    Object.assign(bat, { layer: 0, state: 'working', activeJob: 'breakers', workTimer: 0, x: 38.5, y: 1.5 });
    updateCrew(s, bat, 0.5);
    assert.equal(s.suspicion, before + 6);
    const lockdown = s.suspicion >= 80;
    const duration = s.flags.blackoutUntil! - s.time;
    assert.equal(preview.yields, `${duration} min blackout`);
    const banner = runtime(s).momentQueue.find((m) => m.art === 'blackout')!;
    assert.ok(banner.detail.includes(`Charm sensors off for ${duration} minutes`));
    for (const text of [preview.limit!, banner.detail]) {
      assert.equal(text.includes('Concourse'), lockdown);
      assert.equal(text.includes('Center Court'), lockdown);
    }
    const spots = { concourse: { x: 10, y: 12 }, court: LAYOUT.spots.fountain, charm: LAYOUT.spots.zalez };
    for (const [place, { x, y }] of Object.entries(spots)) {
      Object.assign(bat, { x: x + 0.5, y: y + 0.5, state: 'toWork', moving: true, detect: 0 });
      detection(s, 0.5);
      assert.equal(bat.detect > 0, lockdown && place !== 'charm', `motion in ${place} at ${s.suspicion} Suspicion`);
    }
  }
}

function sightingAlerts() {
  const s = game();
  const bat = s.crew[0];
  const guard = spawnNpc(s, 'guard', 10, 3, { name: 'Gary', state: 'patrol' });
  Object.assign(bat, { layer: 0, x: 10.5, y: 3.5, state: 'toWork', camWait: 10, workedNight: 0, detect: 0.2, spottedBy: guard.id });
  assert.equal(detectionReading(s, bat), 'Gary is watching');
  assert.equal(closeCall(s), undefined);
  bat.detect = 0.6;
  assert.equal(closeCall(s), bat);
  bat.state = 'toHome';
  assert.equal(closeCall(s), undefined);
  const friend = addCrew(s, makeCandidate(s));
  for (const c of [bat, friend]) {
    Object.assign(c, { layer: 0, x: 10.5, y: 3.5, state: 'working', detect: 0.99 });
    detection(s, 0.5);
  }
  assert.equal(s.stats.spotted, 2);
  assert.equal(runtime(s).noticeQueue.length, 0);
  assert.equal(runtime(s).sfxQueue.filter((cue) => cue === 'spotted').length, 1);
  assert.equal(closeCall(s), friend);
  guard.state = 'search';
  assert.equal(closeCall(s), undefined);
}

function pursuitKnock() {
  const s = game();
  const runner = addCrew(s, makeCandidate(s, 'emo'));
  Object.assign(runner, { layer: 0, x: 11.5, y: 3.5, state: 'fleeing' });
  const guard = spawnNpc(s, 'guard', 10, 3, { name: 'Gary', isGary: true, state: 'chase', chaseId: runner.id });
  const command = { type: 'knock', x: 9, y: 3 } as const;
  assert.equal(knockTarget(s, 9, 3), null);
  assert.equal(execute(s, command), null);
  assert.equal(guard.state, 'chase');
  s.time += 20;
  runner.x = 28.5;
  const snapshot = serializeGame(s);
  assert.equal(knockTarget(s, 9, 3)?.guard, guard);
  assert.equal(serializeGame(s), snapshot);
  assert.equal(execute(s, command), null);
  assert.equal(guard.state, 'investigate');
  assert.equal(guard.chaseId, -1);
  guard.x = 21.5;
  s.time += 20;
  assert.equal(knockTarget(reload(s), 9, 3), null, 'repeat knocks have a shorter reach');
  s.time += 40;
  assert.equal(knockTarget(s, 9, 3)?.guard, guard);
  guard.state = 'search';
  assert.equal(execute(s, command), null);
  assert.equal(guard.state, 'investigate');
}

function patrolDetours() {
  let s = game();
  recordRaid(s, 'arcade');
  s.time += 60;
  recordRaid(s, 'arcade');
  assert.equal(watchedSpot(s, 'arcade'), false, 'midnight is still the same shift');
  s.time += 1440;
  recordRaid(s, 'arcade');
  s = reload(s);
  assert.equal(nightRisk(s, 'arcade'), 'high');
  const guard = spawnNpc(s, 'guard', 33, 3, { name: 'Gary', isGary: true, state: 'patrol' });
  updateNpcs(s, 0.5, new Float32Array(N));
  const spot = LAYOUT.spots.arcade;
  assert.equal(guard.state, 'investigate');
  assert.equal(guard.goal, idx(spot.x, spot.y));
  s.time += 3 * 1440;
  assert.equal(nightRisk(s, 'arcade'), 'medium');

  const bat = s.crew[0];
  Object.assign(bat, { layer: 0, x: 11.5, y: 3.5, state: 'working' });
  Object.assign(guard, { x: 10.5, y: 3.5, facing: 0, state: 'patrol' });
  detection(s, 0.5);
  const passing = bat.detect;
  assert(passing > 0);
  bat.detect = 0;
  guard.state = 'search';
  detection(s, 0.5);
  assert(bat.detect > passing, 'a searching guard spots the same Bat faster');
}

export function checkGary() {
  runIns();
  lockdownBlackout();
  sightingAlerts();
  pursuitKnock();
  patrolDetours();
  answer();
  petAndKeys();
  learnSong();
  cookies();
  arcade();
}
