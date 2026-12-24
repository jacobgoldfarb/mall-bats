import assert from 'node:assert/strict';
import { soundField } from '../src/audio/world';
import { newGame } from '../src/game/create';
import { addCrew, makeCandidate, updateCrew } from '../src/game/crew';
import { devEvents, resolveModal } from '../src/game/events';
import { garyPatrol, onWayToWork } from '../src/game/gary';
import { LAYOUT, N, idx } from '../src/game/layout';
import { ensureStaff, knockCeiling, spawnNpc, updateMallItems, updateNpcs } from '../src/game/npc';
import { clearFeedback, rand, sfxQueue } from '../src/game/ops';
import { tick } from '../src/game/sim';
import type { GameState } from '../src/game/state';
import { mallHours } from '../src/game/time';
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
  assert.equal(sfxQueue.at(-1), 'knockBack');
  assert.equal(guard.state, 'investigate');
  guard.state = 'patrol';
  s.time += 21;
  assert.equal(knockCeiling(s, 9, 3), null);
  assert.equal(sfxQueue.at(-1), 'huh');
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
  const rng = rand.state;
  garyPatrol(s, g);
  assert.equal(s.flags.garyWhistledAt, s.time);
  assert.equal(rand.state, rng);
}

function cookies() {
  const s = game();
  s.time = 85 * 1440 + 720;
  devEvents.fireScripted(s, 'xmasGary');
  resolveModal(s, s.modals[0].id, 'xmasgary');
  s.lastDay = 85;
  s.time = 86 * 1440 + 359.5;
  tick(s, 0.5);
  assert.ok(s.flags.garyCookiesUntil > s.time);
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

export function checkGary() {
  clearFeedback();
  answer();
  petAndKeys();
  learnSong();
  cookies();
  arcade();
  clearFeedback();
}
