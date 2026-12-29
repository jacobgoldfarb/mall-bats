import { strict as assert } from 'node:assert';
import { kingdomTrial } from '../src/dev/kingdom';
import { execute, type Command } from '../src/game/commands';
import { newGame } from '../src/game/create';
import { JOB } from '../src/game/defs';
import { scheduledJob } from '../src/game/orders';
import { serializeGame } from '../src/game/serialization';
import { deckTap, dragTiles, openingDeck } from '../src/render/placement';
import { jobOffer, shiftJobs } from '../src/ui/jobOffer';
import { phoneQuote } from '../src/ui/phoneQuote';

export function checkPhone() {
  const s = newGame({ name: 'Jace' }, 'normal', 2004);
  s.modals = [];
  for (const shift of ['day', 'night'] as const) {
    const { open, next } = shiftJobs(s, shift);
    assert(open.every((j) => j.level <= 1));
    assert(next.length && next.every((j) => j.level === 2), 'only the next level gets a preview');
    assert(open.some((j) => j.id === (shift === 'day' ? 'busk' : 'fountain')));
  }
  const original = serializeGame(s);
  const [x, y] = deckTap(s, null, null)!;
  const first = { x, y };
  const [endX, endY] = deckTap(s, first, first)!;
  const tiles = dragTiles(x, y, endX, endY);
  assert.equal(deckTap(s, first, { x: endX, y: endY }), null);
  assert.equal(deckTap(s, { x: x + 1, y }, { x: x + 1, y }), null, 'a custom start releases the suggested corners');
  assert.deepEqual(new Set(tiles), new Set(openingDeck));
  const area: Command = { type: 'buildArea', item: 'deck', tiles };
  const full = phoneQuote(s, area);
  assert.equal(full.count, 6);
  assert.equal(full.cost, '$36', 'the plywood price excludes the goal reward');
  assert.deepEqual(serializeGame(s), original, 'preview leaves the save alone');
  s.cash = 12;
  const partial = phoneQuote(s, area);
  assert.equal(partial.count, 2);
  assert.equal(partial.cost, '$12');
  assert.match(partial.warning, /4 skipped/);
  assert.equal(s.cash, 12);
  assert.equal(execute(s, area), null);
  assert.equal(s.cash, 0);
  assert.equal(s.deck.filter(Boolean).length, 1 + partial.tiles.length);

  const team = kingdomTrial();
  assert(shiftJobs(team, 'night').open.includes(JOB.breakers));
  assert(shiftJobs(team, 'night').open.includes(JOB.zalez));
  const thief = team.crew[5], partner = team.crew[2];
  const offer = jobOffer(team, thief, 'night', JOB.zalez, true);
  assert(offer.canAdd);
  assert.equal(execute(team, { type: 'assignJob', crewId: thief.id, shift: 'night', job: 'zalez' }), null);
  assert(!jobOffer(team, thief, 'night', JOB.breakers, true).canAdd);
  const paired = jobOffer(team, partner, 'night', JOB.zalez, true);
  assert.equal(paired.preview, thief);
  assert.deepEqual(paired.e?.yields, offer.e?.yields);
  assert.equal(execute(team, { type: 'assignJob', crewId: partner.id, shift: 'night', job: 'breakers' }), null);
  assert.equal(execute(team, { type: 'cancelJob', crewId: partner.id, shift: 'night' }), null);
  assert.equal(scheduledJob(team, partner, 'night'), 'arcade');
}
