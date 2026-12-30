import { strict as assert } from 'node:assert';
import { app, type AppState } from '../src/app';
import { execute } from '../src/game/commands';
import { newGame } from '../src/game/create';
import { levelInfo } from '../src/game/defs';
import { rollNightScore } from '../src/game/events';
import { scheduleInspection } from '../src/game/inspect';
import { LAYOUT } from '../src/game/layout';
import { serveMeal } from '../src/game/needs';
import { spawnNpc } from '../src/game/npc';
import { addCrew, makeCandidate } from '../src/game/recruit';
import { deserializeGame, serializeGame } from '../src/game/serialization';
import { tick } from '../src/game/sim';
import { dragTiles } from '../src/render/placement';
import { advanceWithWarnings, canInterrupt, finishLesson, initLessons, setHints, suggestion } from '../src/ui/lessons';

function fixture(level = 1) {
  const s = newGame({ name: 'Pat' }, 'normal', 7);
  s.modals = [];
  s.flags.auctionKnown = 1;
  s.objective = 4;
  s.level = level;
  s.totalEarned = levelInfo(s, level).earned;
  s.cash = 5000;
  s.parts = 50;
  s.food = 6;
  initLessons(s, true);
  const ui: AppState = { ...app, state: s, view: { ...app.view, layer: 1, objectiveOpen: true }, menu: 'none', buildOpen: false,
    paused: false, closeCall: null };
  return { s, ui };
}

function warningPauses() {
  const { s, ui } = fixture();
  s.time = 14 * 1440 + 23 * 60;
  const bat = s.crew[0];
  const guard = spawnNpc(s, 'guard', 13, 7, { name: 'Gary', state: 'patrol' });
  Object.assign(bat, { layer: 0, state: 'working', activeJob: 'fountain', nightJob: 'fountain', detect: .6, spottedBy: guard.id, climb: 0,
    x: 12.5, y: 6.5 });
  assert(!canInterrupt({ ...ui, view: { ...ui.view, build: 'lamp' } }));
  assert(!canInterrupt({ ...ui, mobile: true, buildOpen: true }));
  assert(!canInterrupt({ ...ui, phoneView: { id: 1 } }));
  assert(!canInterrupt({ ...ui, view: { ...ui.view, overlay: 'noise' } }));
  const before = serializeGame(s);
  assert(advanceWithWarnings(s, ui, 8, true, false));
  assert.equal(ui.paused, true);
  assert.equal(s.time, 14 * 1440 + 23 * 60);
  assert.equal(suggestion(s, ui)?.control, 'recall');
  const restored = deserializeGame(serializeGame(s))!;
  initLessons(restored, false);
  assert.equal(suggestion(restored, ui)?.control, 'recall');
  assert(!advanceWithWarnings(restored, { ...ui, paused: false }, 1, true, false));
  execute(s, { type: 'callHome', crewId: bat.id });
  assert.equal(bat.state, 'toHome');
  assert(!suggestion(s, ui));

  const hidden = deserializeGame(before)!;
  setHints(hidden, ui, false);
  const expected = deserializeGame(serializeGame(hidden))!;
  tick(expected, 8);
  assert(!advanceWithWarnings(hidden, ui, 8, true, false));
  assert.equal(serializeGame(expected), serializeGame(hidden));
}

function visitLesson() {
  const { s, ui } = fixture();
  execute(s, { type: 'buildArea', item: 'deck', tiles: dragTiles(10, 4, 14, 3) });
  execute(s, { type: 'build', item: 'splice', x: 10, y: 4 });
  execute(s, { type: 'build', item: 'lamp', x: 12, y: 4 });
  const ins = scheduleInspection(s, LAYOUT.roomIndex.hotspot, 'power', '', { x: 10, y: 4 })!;
  assert(advanceWithWarnings(s, ui, 8, true, false));
  assert.equal(s.flags.guidePaused, ins.id);
  assert.equal(suggestion(s, ui)?.control, 'visit');
  const restored = deserializeGame(serializeGame(s))!;
  assert.equal(suggestion(restored, ui)?.control, 'visit');
  assert.equal(suggestion(restored, { ...ui, phoneView: { id: ins.pageId } })?.control, 'locate');
  ui.view.inspectionId = ins.id;
  const splice = s.objects.find((o) => o.type === 'splice')!;
  assert.equal(suggestion(s, ui)?.tile, splice);
  ui.selectedObj = splice.id;
  assert.equal(suggestion(s, ui)?.control, 'move');
  ui.view.moving = splice.id;
  ui.view.build = 'splice';
  assert.equal(suggestion(s, ui), undefined);
  assert.equal(splice.x, 10);
}

function morning() {
  const { s, ui } = fixture();
  s.time = 15 * 1440 + 480;
  serveMeal(s);
  delete s.flags.auctionKnown;
  s.objective = 2;
  assert.equal(suggestion(s, ui)?.control, 'stock', 'breakfast is still visible after a recall before payday');
  s.objective = 4;
  s.flags.auctionKnown = 1;
  assert.equal(suggestion(s, ui)?.control, 'stock');
  ui.mobile = true;
  assert.equal(suggestion(s, ui)?.control, 'stats');
  ui.sheet = 'stats';
  assert.equal(suggestion(s, ui)?.control, 'stock');
  finishLesson(s, 'food');
  ui.sheet = undefined;
  assert.equal(suggestion(s, ui)?.shift, 'day');
  finishLesson(s, 'morning');
  s.food = 0;
  assert.equal(suggestion(s, ui)?.id, 'shortage');
  ui.report = 'stock';
  assert.equal(suggestion(s, ui)?.control, 'stockUp');
  assert.equal(suggestion(s, { ...ui, report: 'mood' }), undefined);
}

function complaints() {
  const { s, ui } = fixture();
  const ri = LAYOUT.roomIndex.hotspot;
  s.rooms[ri].smellComplaint = true;
  s.rooms[ri].complaint = 14;
  assert(!suggestion(s, ui));
  s.rooms[ri].complaint = 15;
  assert.equal(suggestion(s, ui)?.control, 'mall');
  ui.view.layer = 0;
  assert(suggestion(s, ui)?.tile);
  ui.selectedStore = ri;
  assert.equal(suggestion(s, ui)?.control, 'source');
  ui.view.overlay = 'smell';
  assert(!suggestion(s, ui));
}

function unlocks() {
  for (const [offset, id] of ['meal', 'tip', 'bench', 'tv', 'kiosk', 'ebay', 'raid', 'popup', 'bid'].entries()) {
    const level = offset + 2;
    const { s, ui } = fixture(level);
    if (level === 2) assert(!suggestion(s, ui), 'no outlet on bare boards');
    execute(s, { type: 'buildArea', item: 'deck', tiles: dragTiles(10, 4, 12, 3) });
    execute(s, { type: 'build', item: 'splice', x: 10, y: 4 });
    if (level === 3) {
      s.time += 4 * 1440;
      rollNightScore(s);
    }
    if (level === 6 || level === 7) s.goods = 1;
    if (level === 8) {
      assert(!suggestion(s, ui), 'solo Bat cannot raid while tripping the breaker');
      addCrew(s, makeCandidate(s, 'goth'));
      assert.equal(suggestion(s, ui)?.job, 'breakers');
      execute(s, { type: 'assignJob', crewId: s.crew[0].id, shift: 'night', job: 'breakers' });
      assert.notEqual(suggestion(s, ui)?.job, 'breakers');
    }
    if (level === 9) s.rooms[LAYOUT.roomIndex.hotspot].vacant = true;
    const cue = suggestion(s, ui);
    assert.equal(cue?.id, id, 'level ' + level);
    finishLesson(s, cue!.id);
    const restored = deserializeGame(serializeGame(s))!;
    assert(!suggestion(restored, ui));
  }
  const { s, ui } = fixture(10);
  delete s.flags.guideFrom;
  initLessons(s, false);
  assert(!suggestion(s, ui), 'no backlog for an established save');
}

export function checkLessons() {
  warningPauses();
  visitLesson();
  morning();
  complaints();
  unlocks();
  console.log('ok  first warnings, optional morning, unlock suggestions and returning saves');
}
