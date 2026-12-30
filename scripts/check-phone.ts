import { strict as assert } from 'node:assert';
import { app, resetView } from '../src/app';
import { kingdomTrial } from '../src/dev/kingdom';
import { execute, type Command } from '../src/game/commands';
import { newGame } from '../src/game/create';
import { BUILD, JOB } from '../src/game/defs';
import { offerCandidate, visitorsLeave } from '../src/game/events';
import { phone } from '../src/game/ops';
import { makeCandidate } from '../src/game/recruit';
import { scheduledJob } from '../src/game/orders';
import { haulPreview } from '../src/game/rules/construction';
import { deserializeGame, serializeGame } from '../src/game/serialization';
import { tick } from '../src/game/sim';
import { previewPower } from '../src/game/world';
import { deckTap, dragTiles, openingDeck } from '../src/render/placement';
import { jobOffer, shiftJobs } from '../src/ui/jobs/jobOffer';
import { closeJobs, openJobs, selectJobsShift } from '../src/ui/jobs/navigation';
import { phoneMessages } from '../src/ui/panels/pager';
import { PhoneReminders } from '../src/ui/panels/phoneFeedback';
import { phoneQuote } from '../src/ui/placement/phoneQuote';
import { toggleSheet } from '../src/ui/sheets';

function boardNavigation() {
  const original = { ...app };
  const s = kingdomTrial();
  const before = serializeGame(s);
  try {
    resetView();
    app.state = s;
    app.mobile = true;
    toggleSheet('crew');
    toggleSheet('phone');
    assert.equal(app.sheet, undefined);
    assert(app.phoneView);
    assert(phoneMessages(s).pages.length);
    toggleSheet('phone');
    assert.equal(app.phoneView, null);

    for (const mobile of [true, false]) {
      app.mobile = mobile;
      openJobs(s.crew[2].id, 'night', 'breakers');
      assert.equal(app.jobsPreview, 'breakers');
      assert.equal(app.jobsCrew, s.crew[2].id);
      selectJobsShift('day');
      assert.equal(app.jobsPreview, undefined);
      app.jobsDragged = s.crew[1].id;
      closeJobs();
      openJobs(null, undefined, 'breakers');
      assert.equal(app.jobsShift, 'day');
      assert.equal(app.jobsDragged, null);
      assert.equal(app.jobsPreview, undefined, 'a night job cannot be previewed on the day shift');
      closeJobs();
    }
    assert.equal(serializeGame(s), before, 'switching panels and previewing jobs cannot assign work');
  } finally {
    Object.assign(app, original);
  }
}

function movePower() {
  const s = kingdomTrial();
  const splice = s.objects.find((o) => o.type === 'splice' && o.x === 10 && o.y === 14)!;
  const move: Command = { type: 'move', objectId: splice.id, x: 10, y: 3 };
  const instant = phoneQuote(s, move);
  assert.match(instant.warning, /Going offline/);
  tick(s, 10);
  const original = serializeGame(s);
  const quote = phoneQuote(s, move);
  assert.equal(quote.error, null);
  assert.match(quote.warning, /Energy/);
  assert.match(quote.warning, /Desk Lamp ×2/);
  assert(quote.warning.endsWith(instant.warning), 'a haul warns about the same outage as an instant move');
  const safe = phoneQuote(s, { ...move, y: 18 });
  assert.equal(safe.error, null);
  assert.doesNotMatch(safe.warning, /Going offline|No power/);
  const blocked = phoneQuote(s, { ...move, x: 13, y: 17 });
  assert(blocked.error);
  assert.equal(blocked.warning, '', 'a blocked move cannot take equipment offline');
  const pc = s.objects.find((o) => o.type === 'pc')!;
  assert.match(phoneQuote(s, { ...move, objectId: pc.id }).warning, /No power/);
  assert.equal(serializeGame(s), original, 'move previews leave the splice, crew and save untouched');

  const plan = previewPower(s, splice.type, move.x, move.y, splice.id)!;
  const haul = haulPreview(s, splice, move.x, move.y)!;
  const powered = s.objects.filter((o) => o.powered);
  assert.equal(plan.disconnected.length, 6);
  assert.equal(execute(s, move), null);
  assert(splice.haul && plan.disconnected.every((o) => o.powered), 'power stays on until delivery');
  tick(s, haul.minutes + 2);
  assert.equal(splice.y, move.y);
  const offline = powered.filter((o) => !o.powered);
  assert.deepEqual(offline, plan.disconnected);
  for (const o of offline) assert(quote.warning.includes(BUILD[o.type].name));
}

function phoneReminders() {
  const clock = new PhoneReminders();
  const s = newGame({ name: 'Jace' }, 'normal', 2004);
  s.modals = [];
  const first = phone(s, 'A', 'one');
  const last = phone(s, 'B', 'two');
  const before = serializeGame(s);
  const at = (seconds: number, active = true, defer = false) => clock.update(s, seconds * 1000, active, defer);
  assert.equal(at(0), undefined);
  assert.equal(at(29), undefined);
  assert.equal(at(30), last);
  assert.equal(at(89), undefined);
  assert.equal(at(90), last);
  assert.equal(at(500), undefined);
  assert.equal(serializeGame(s), before, 'reminders leave the inbox, History and simulation alone');

  const loaded = deserializeGame(before)!;
  assert.equal(clock.update(loaded, 600_000, true, false), undefined, 'a reload starts quietly');
  assert.equal(clock.update(loaded, 630_000, true, false), last);

  at(700);
  at(720);
  at(721, false);
  at(950, false);
  assert.equal(at(960), undefined);
  assert.equal(at(969), undefined);
  assert.equal(at(970, true, true), undefined);
  assert.equal(at(1080, true, true), undefined);
  assert.equal(at(1081), last, 'danger or a gesture defers one buzz');
  assert.equal(at(1082), undefined, 'no backlog');
  s.readPages = [last];
  at(1090, false);
  at(1200);
  assert.equal(at(1229), undefined);
  assert.equal(at(1230), first);
  assert.equal(at(1290), undefined, 'a partial read never grants extra repeats');

  const next = phone(s, 'C', 'three');
  at(1300);
  const newest = phone(s, 'D', 'four');
  assert.equal(at(1330), undefined, 'an arrival replaces a due reminder');
  assert.equal(at(1359), undefined);
  clock.suspend();
  assert.equal(at(1500), undefined, 'no frames while hidden');
  assert.equal(at(1501), newest);
  s.readPages.push(first, next, newest);
  assert.equal(at(1561), undefined, 'clearing the last page cancels even a due reminder');

  const trial = kingdomTrial();
  clock.update(trial, 0, true, false);
  trial.score = null;
  assert.equal(clock.update(trial, 30_000, true, false), undefined, 'an expired Hot Tip stays quiet');
  offerCandidate(s, makeCandidate(s), 'Visitor');
  offerCandidate(s, makeCandidate(s), 'Visitor');
  for (let i = 0; i < 24; i++) phone(s, 'A', String(i));
  assert.equal(phoneMessages(s).fresh.length, 24);
  s.readPages = s.pager!.slice(2).map((p) => p.id);
  at(1600);
  assert.equal(at(1630), s.ladder[1].pageId, 'both visitors keep their pages in a full inbox');
  s.time = s.ladder[1].until;
  visitorsLeave(s);
  assert.equal(at(1690), undefined, 'no repeat after the visitors leave');
  assert.equal(phoneMessages(s).fresh.length, 2);
}

export function checkPhone() {
  phoneReminders();
  boardNavigation();
  movePower();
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
  assert.deepEqual(first, { x: 10, y: 4 });
  assert.equal(phoneQuote(s, { type: 'buildArea', item: 'deck', tiles: [[x, y]] }).cost, '$6');
  const [endX, endY] = deckTap(s, first, first)!;
  assert.deepEqual([endX, endY], [12, 3]);
  const tiles = dragTiles(x, y, endX, endY);
  assert.equal(deckTap(s, first, { x: endX, y: endY }), null);
  assert.equal(deckTap(s, { x: x + 1, y }, { x: x + 1, y }), null, 'a custom start releases the suggested corners');
  assert.deepEqual(new Set(tiles), new Set(openingDeck));
  const area: Command = { type: 'buildArea', item: 'deck', tiles };
  const full = phoneQuote(s, area);
  assert.equal(full.count, 6);
  assert.equal(full.cost, '$36', 'the plywood price excludes the goal reward');
  assert.deepEqual(deckTap(s, null, null), [10, 4], 'resetting the quote brings back the first corner');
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
  s.cash = 110;
  assert.equal(deckTap(s, null, null), null, 'a partial purchase retires the rectangle even after cash recovers');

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
