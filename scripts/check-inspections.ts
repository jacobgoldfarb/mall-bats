import assert from 'node:assert/strict';
import { execute } from '../src/game/commands';
import { removalCash } from '../src/game/rules/construction';
import { previewPlacement } from '../src/render/placement';
import { kingdomTrial } from '../src/dev/kingdom';
import { forecastInspection, inActiveInspection, revealInspection, scheduleInspection } from '../src/game/inspect';
import { idx, LAYOUT, W, ceilingRoomAt } from '../src/game/layout';
import { deserializeGame, serializeGame } from '../src/game/serialization';
import { addObject, markDirty, roomTiles } from '../src/game/world';
import { startInspector } from '../src/game/npc';
import { dayOf, formatClock, formatDate } from '../src/game/time';
import { tick } from '../src/game/sim';
import type { InspectionKind } from '../src/game/state';

function visit(kind: InspectionKind) {
  const s = kingdomTrial();
  const ins = scheduleInspection(s, LAYOUT.roomAt[idx(12, 16)], kind, 'Fixture', { x: 12, y: 16 })!;
  return { s, ins };
}

function resumeVisit(kind: InspectionKind) {
  let { s, ins } = visit(kind);
  const page = s.pager?.find((p) => p.id === ins.pageId);
  assert.equal(page?.from, 'Night shift', kind);
  assert.ok(page.text.includes('Coles'));
  assert.ok(page.text.includes(formatClock(ins.at)));
  assert.ok(page.text.includes(formatDate(dayOf(ins.at)).slice(0, -6)));
  ins.at = s.time + 1;
  assert.deepEqual(page.focus, { x: ins.x, y: ins.y, layer: 1 });
  const initial = s.stats.inspections;
  const phases = new Set<string>();
  for (let minute = 0; minute < 240; minute++) {
    tick(s, 1);
    if (ins.state === 'done') break;
    if (phases.has(ins.state)) continue;
    phases.add(ins.state);
    if (kind === 'sweep') {
      const lead = s.npcs.find((n) => n.id === ins.npcId)!;
      const partner = s.npcs.find((n) => n.id === ins.partner?.npcId)!;
      assert.ok(partner);
      assert.notEqual(lead.goal, partner.goal);
      if (ins.state === 'walking') assert.ok(lead.x < partner.x);
      if (ins.state === 'climbing') {
        assert.equal(partner.state, 'climb');
        assert.equal(lead.timer, partner.timer);
      }
    }
    const before = forecastInspection(s, ins);
    const restored = deserializeGame(serializeGame(s));
    assert.ok(restored);
    s = restored;
    ins = s.inspections.find((i) => i.id === ins.id)!;
    assert.deepEqual(forecastInspection(s, ins), before);
  }
  assert.deepEqual([...phases], ['walking', 'climbing'], kind);
  assert.equal(ins.state, 'done', kind);
  if (kind === 'sweep') {
    const officers = s.npcs.filter((n) => n.inspectionId === ins.id);
    assert.equal(officers.length, 2);
    assert.ok(officers.every((n) => n.state === 'leave'));
    assert.notEqual(officers[0].goal, officers[1].goal);
  }
  tick(s, 5);
  assert.equal(s.stats.inspections, initial + 1, kind);
}

function policeRoutes() {
  const s = kingdomTrial();
  for (const [room, store] of LAYOUT.rooms.entries()) {
    if (!store.ceiling) continue;
    for (const tile of roomTiles(room)) {
      const at = { x: tile % W, y: Math.floor(tile / W) };
      const ins = scheduleInspection(s, room, 'sweep', 'Fixture', at)!;
      startInspector(s, ins.id);
      const officers = s.npcs.filter((n) => n.inspectionId === ins.id);
      const where = store.name + ' at ' + at.x + ', ' + at.y;
      assert.equal(ceilingRoomAt[idx(ins.x, ins.y)], room, where);
      assert(ins.partner && ceilingRoomAt[idx(ins.partner.x, ins.partner.y)] >= 0, where);
      assert.equal(officers.length, 2, where);
      assert.ok(officers.every((n) => n.goal >= 0), where);
      assert.notEqual(officers[0].goal, officers[1].goal, where);
      s.inspections = [];
      s.npcs = [];
    }
  }
}

function emptyVisit(kind: InspectionKind) {
  const { s, ins } = visit(kind);
  s.objects = [];
  s.rooms[LAYOUT.roomAt[idx(16, 16)]].vacant = false;
  markDirty(s);
  return { s, ins };
}

function dale() {
  const { s, ins } = emptyVisit('complaint');
  ins.facing = 0;
  addObject(s, 'tv', 13, 16);
  addObject(s, 'raccoon', 14, 16);
  assert.equal(forecastInspection(s, ins).verdict, 'raccoon');
  ins.findings = ['tv'];
  assert.equal(forecastInspection(s, ins).verdict, 'search');
}

function warningSigns() {
  const { s, ins } = emptyVisit('power');
  const post = { type: 'build', item: 'asbestos', x: 15, y: 16 } as const;
  const cash = s.cash;
  addObject(s, 'splice', 12, 16);
  assert.equal(execute(s, post), null);
  assert.equal(s.cash, cash - 240);
  assert.equal(forecastInspection(s, ins).verdict, 'sign');
  startInspector(s, ins.id);
  const resumed = deserializeGame(serializeGame(s))!;
  const visit = resumed.inspections.find((i) => i.id === ins.id)!;
  const sign = forecastInspection(resumed, visit).sign!;
  assert.equal(removalCash(sign), 144);
  revealInspection(resumed, visit);
  assert.ok(resumed.objects.some((o) => o.type === 'splice'));
  assert.equal(removalCash(sign), 72);
  const sell = deserializeGame(serializeGame(resumed))!;
  assert.equal(execute(sell, { type: 'demolish', x: sign.x, y: sign.y, layer: 1 }), null);
  assert.equal(sell.cash, cash - 240 + 72);
  revealInspection(resumed, { ...ins, kind: 'complaint' });
  assert.ok(!resumed.objects.includes(sign));

  const late = emptyVisit('power');
  const splice = addObject(late.s, 'splice', 12, 16);
  const outside = { ...post, x: 8 };
  assert.equal(execute(late.s, outside), null);
  const before = late.s.cash;
  startInspector(late.s, late.ins.id);
  for (const phase of ['walking', 'climbing'] as const) {
    late.ins.state = phase;
    const error = previewPlacement(late.s, post.item, post.x, post.y, null).error;
    assert.ok(error);
    assert.equal(execute(late.s, post), error);
    assert.equal(execute(late.s, { type: 'move', objectId: late.s.objects.at(-1)!.id, x: post.x, y: post.y }), error);
    assert.equal(late.s.cash, before);
  }
  assert.deepEqual(forecastInspection(late.s, late.ins).confiscated, [splice]);
  revealInspection(late.s, late.ins);
  assert.ok(!late.s.objects.includes(splice));
}

function wiring() {
  const { s, ins } = emptyVisit('power');
  const nearby = addObject(s, 'splice', 11, 16);
  const source = addObject(s, 'splice', 16, 16);
  addObject(s, 'lamp', 12, 16);
  addObject(s, 'pc', 14, 16);
  const report = forecastInspection(s, ins);
  assert.deepEqual(report.trails, [[idx(14, 16), idx(16, 16)]]);
  assert.deepEqual(report.confiscated, [source]);
  ins.state = 'walking';
  assert.ok(inActiveInspection(s, 16, 16));
  revealInspection(s, ins);
  assert.ok(s.objects.includes(nearby) && !s.objects.includes(source));
  const battery = emptyVisit('power');
  addObject(battery.s, 'battery', 16, 16);
  addObject(battery.s, 'pc', 14, 16);
  assert.equal(forecastInspection(battery.s, battery.ins).trails.length, 0);
}

function hazards() {
  const { s, ins } = emptyVisit('fire');
  const source = addObject(s, 'splice', 17, 16);
  addObject(s, 'arcade', 14, 16);
  assert.equal(forecastInspection(s, ins).visible.has(idx(17, 16)), false);
  addObject(s, 'arcade', 15, 16);
  const report = forecastInspection(s, ins);
  assert.deepEqual(report.exposed, [source]);
  assert.equal(report.trails.length, 1);
  revealInspection(s, ins);
  assert.ok(s.objects.includes(source));
}

function scent() {
  const { s, ins } = emptyVisit('pest');
  const crate = addObject(s, 'crate', 16, 16);
  s.food = 10;
  s.smell.fill(0);
  s.smell[idx(16, 16)] = 10;
  assert.equal(forecastInspection(s, ins).visible.has(idx(16, 16)), false);
  s.smell[idx(15, 15)] = 5;
  const report = forecastInspection(s, ins);
  assert.deepEqual(report.trails, [[idx(15, 15), idx(16, 16)]]);
  assert.ok([...report.exposed, ...report.stashed].includes(crate));
  s.food = 0;
  const empty = forecastInspection(s, ins);
  assert.equal(empty.exposed.length + empty.stashed.length, 0);
}

export function checkInspections() {
  policeRoutes();
  dale();
  warningSigns();
  wiring();
  hazards();
  scent();
  for (const kind of ['complaint', 'power', 'pest', 'fire', 'sweep'] as const) resumeVisit(kind);
}
