import assert from 'node:assert/strict';
import { newGame } from '../src/game/create';
import { runtime } from '../src/game/engine/runtime';
import { runScript } from '../src/game/events';
import { resolveHijinx } from '../src/game/hijinx';
import { clearanceSign, cleanupMinutes, samClosureDay, lightsOutForGood } from '../src/game/lastShift';
import { LAYOUT } from '../src/game/layout';
import { spawnNpc } from '../src/game/npc';
import { clockIn, updateClerk } from '../src/game/retail';
import { tick } from '../src/game/sim';
import { bootprints, mopAt, trackSlush } from '../src/game/slush';
import { mallHours } from '../src/game/time';

export function checkMallDetails() {
  const routine = newGame({ name: 'Ada' }, 'normal', 36);
  routine.modals = [];
  routine.lastDay = 19;
  const hours = mallHours(routine.lastDay)!;
  for (const minute of [hours.open, hours.close - 30, hours.close]) {
    routine.time = routine.lastDay * 1440 + minute - 0.5;
    const before = routine.log.length;
    tick(routine, 0.5);
    assert.equal(routine.log.slice(before).filter((entry) => entry.kind === 'pa').length, 1);
    assert(!runtime(routine).sfxQueue.includes('chime'));
  }

  const s = newGame({ name: 'Ada' }, 'normal', 36);
  s.modals = [];
  s.lastDay = 2;
  s.time = 2 * 1440 + 14 * 60 - 0.5;
  tick(s, 0.5);
  assert.equal(s.flags.sunfireAt, s.time);
  assert(s.log.some((line) => line.kind === 'pa' && line.text.includes('Sunfire')));
  assert.equal(runtime(s).sfxQueue.filter((sound) => sound === 'chime').length, 1);
  resolveHijinx(s, 'pretzel', 1, s.crew[0].id);
  resolveHijinx(s, 'vent', 1, s.crew[0].id);
  assert.equal(s.flags.pretzelWheel, s.time);
  assert.equal(s.flags.ventKid, s.time);

  const room = LAYOUT.roomIndex.samgroovy;
  const clerk = spawnNpc(s, 'clerk', 9, 8, { route: room, state: 'closingUp' });
  const day = samClosureDay(s) - 1;
  s.time = (day - 3) * 1440;
  assert.equal(clearanceSign(s, room), null);
  s.time += 1440;
  assert.equal(clearanceSign(s, room), 'CLOSING SALE');
  s.time += 2 * 1440;
  assert.equal(clearanceSign(s, room), 'LAST DAY');
  s.rooms[room].vacant = true;
  assert.equal(clearanceSign(s, room), null);
  s.rooms[room].vacant = false;
  s.time = day * 1440 + mallHours(day)!.close + cleanupMinutes(room) - 10;
  updateClerk(s, clerk, 0.5, 'closing');
  const before = clerk.facing;
  s.time += 5;
  updateClerk(s, clerk, 0.5, 'closing');
  assert.notEqual(clerk.facing, before);
  assert(!lightsOutForGood(s, room));
  s.time += 3;
  updateClerk(s, clerk, 0.5, 'closing');
  assert(lightsOutForGood(s, room));
  assert(!lightsOutForGood(s, LAYOUT.roomIndex.radiohut));
  s.time += 2;
  updateClerk(s, clerk, 0.5, 'closing');
  assert.equal(clerk.state, 'offduty');
  s.npcs = [];
  s.time = (day + 1) * 1440 + 8 * 60 + 59;
  clockIn(s, (x, y, route) => spawnNpc(s, 'clerk', x, y, { route }));
  assert(!s.npcs.some((n) => n.route === room));
  s.time = (day + 1) * 1440 + 9 * 60;
  runScript(s, day + 1, 9);
  assert.equal(s.flags[`closedAt_${room}`], s.time);

  // A snowy afternoon on this seed. Follow the mop through both aisles.
  s.npcs = [];
  s.time = 72 * 1440 + 14 * 60 + 29;
  for (const x of [22, 25]) spawnNpc(s, 'shopper', x, 23, { state: 'walk', moving: true });
  trackSlush(s);
  assert.equal(s.flags.slush, bootprints(22, 23) | bootprints(25, 23));
  s.npcs = [];
  for (let i = 0; i <= 52; i++) {
    s.time++;
    trackSlush(s);
    if (i === 4) {
      assert.equal(mopAt(s)?.x, 23);
      assert.equal(s.flags.slush, bootprints(25, 23));
    }
  }
  assert.equal(s.flags.slush, undefined);
  assert.equal(mopAt(s), undefined);
}
