import assert from 'node:assert/strict';
import { newGame } from '../src/game/create';
import { levelInfo } from '../src/game/defs';
import { evict, keepPlaying, resolveAuction } from '../src/game/ending';
import { auctionBid, earn, unlock } from '../src/game/ops';
import { forkGame } from '../src/game/serialization';
import { createAnalytics } from '../src/platform/analytics';

export function checkAnalytics() {
  const events: { name: string; data: Record<string, unknown> }[] = [];
  let ms = 0;
  const analytics = createAnalytics((name, data) => events.push({ name, data }), () => ms);
  const names = () => events.map((event) => event.name);
  const s = newGame({ name: 'Private name' }, 'normal', 42);
  analytics.frame(true);
  analytics.start(s, 'new');
  ms = 2500;
  analytics.frame(false);
  ms = 5000;
  earn(s, levelInfo(s, 3).earned);
  unlock(s, 'FIRST_NIGHT');
  analytics.frame(true);
  analytics.frame(true);
  assert.deepEqual(names(), ['game-start', 'level-up', 'level-up', 'achievement']);
  assert.deepEqual(events.map((e) => e.data.level), [1, 2, 3, 3]);
  assert.deepEqual(events.at(-1)?.data, {
    difficulty: 'normal',
    day: 1,
    level: 3,
    crew: 1,
    owner: false,
    durationSeconds: 5,
    runningSeconds: 2,
    achievement: 'FIRST_NIGHT',
  });

  analytics.visibility(false);
  analytics.visibility(false);
  ms += 600_000;
  analytics.frame(true);
  analytics.visibility(true);
  ms += 300_000;
  analytics.frame(true);
  analytics.end('pagehide');
  analytics.end('menu');
  assert.deepEqual(names().slice(4), ['session-checkpoint', 'session-checkpoint', 'session-end']);
  assert.deepEqual(events.slice(4).map((e) => e.data.durationSeconds), [5, 305, 305]);
  assert.equal(events.at(-1)?.data.runningSeconds, 302);

  events.length = 0;
  const loaded = forkGame(s);
  analytics.start(loaded, 'load');
  analytics.frame(true);
  assert.deepEqual(names(), ['game-load']);
  assert.equal(events[0].data.durationSeconds, 0);
  loaded.cash = auctionBid(loaded) + 1;
  resolveAuction(loaded);
  analytics.frame(true);
  analytics.frame(false);
  keepPlaying(loaded);
  analytics.frame(true);
  evict(loaded);
  analytics.frame(true);
  analytics.frame(false);
  analytics.end('menu');
  assert.deepEqual(names(), ['game-load', 'achievement', 'victory', 'keep-playing', 'achievement', 'defeat', 'session-end']);
  assert.equal(events[5].data.ending, 'CONDEMNED');
  assert.equal(events[5].data.owner, true);
  assert(!JSON.stringify(events).includes(s.playerName));

  events.length = 0;
  analytics.start(loaded, 'load');
  analytics.frame(false);
  analytics.end('menu');
  assert.deepEqual(names(), ['game-load', 'session-end'], 'loading a finished game does not replay the outcome');
  s.flags.kingdomTrial = 1;
  analytics.start(s, 'load');
  analytics.frame(true);
  analytics.end('menu');
  assert.equal(events.length, 2, 'preview games stay out of gameplay analytics');
}
