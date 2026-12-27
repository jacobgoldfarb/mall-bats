import { BUILD } from '../defs';
import { LAYOUT, N, W, idx, inBounds, ceilingRoomAt, lastCeilingRow } from '../layout';
import { log, phone, pressure, rand, sfx } from '../ops';
import type { GameState, Inspection, InspectionKind } from '../state';
import { roomLabel } from '../storefronts';
import { dayOf, formatClock, formatDate, minuteOfDay, weekOf } from '../time';
import { getDerived, roomTiles } from '../world';
import { INSPECTORS } from './types';
import { bearing, distance, inZone, secondLadder } from './search';

export function nextMorning(s: GameState, hour = 7): number {
  const day = dayOf(s.time);
  const today = day * 1440 + hour * 60;
  return minuteOfDay(s.time) < hour * 60 - 30 ? today : today + 1440;
}

function firstFreeMorning(s: GameState): number {
  let at = nextMorning(s);
  while (s.inspections.some((i) => i.state !== 'done' && dayOf(i.at) === dayOf(at))) at += 1440;
  return at;
}

export function scheduleInspection(s: GameState, room: number, kind: InspectionKind, reason: string, at?: { x: number; y: number }):
  | Inspection
  | null
{
  if (s.inspections.some((i) => i.room === room && i.state !== 'done' && i.kind === kind)) return null;
  const r = LAYOUT.rooms[room];
  const rs = s.rooms[room];
  let x = at?.x ?? (rs.hotW > 0 ? rs.hotX : rand(s).int(r.x0, r.x1));
  let y = at?.y ?? (rs.hotW > 0 ? rs.hotY : rand(s).int(r.y0, r.y1));
  x = Math.max(r.x0, Math.min(r.x1, x));
  y = Math.max(r.y0, Math.min(lastCeilingRow(r), y));
  const ins: Inspection = {
    id: s.nextId++,
    room,
    x,
    y,
    radius: INSPECTORS[kind].radius,
    kind,
    at: firstFreeMorning(s),
    state: 'scheduled',
    npcId: -1,
    reason,
  };
  if (INSPECTORS[kind].search === 'sweep') ins.partner = secondLadder(s, ins);
  if (INSPECTORS[kind].search === 'beam') {
    // Keep the beam steady while the player rearranges the room.
    const target = s.objects.filter((o) => !BUILD[o.type].floor && inZone(ins, o.x, o.y) && (x !== o.x || y !== o.y))
      .sort((a, b) => distance(ins, a) - distance(ins, b))[0];
    ins.facing = target ? bearing(ins, target) : 0;
    // Under a reported noise Dale lifts the next tile, looking back at the
    // source.
    if (!at && rs.hotW > 0) {
      const beside = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].find(([tx, ty]) =>
        inBounds(tx, ty) && ceilingRoomAt[idx(tx, ty)] === room && !getDerived(s).objAt.has(idx(tx, ty))
      );
      if (beside) {
        [ins.x, ins.y] = beside;
        ins.facing = bearing(ins, { x, y });
      }
    }
  }
  const pending = s.inspections.filter((i) => i.kind === kind && i.state === 'scheduled').length;
  s.inspections.push(ins);
  const when = formatDate(dayOf(ins.at)).slice(0, -6) + ' at ' + formatClock(ins.at);
  const store = roomLabel(s, room);
  const message = INSPECTORS[kind].message(store, when, pending);
  ins.pageId = phone(s, 'Night shift', reason ? `${message} ${reason}` : message, {
    x: ins.x,
    y: ins.y,
    layer: 1,
  });
  if (kind === 'sweep') sfx(s, 'alert');
  return ins;
}

const MAX_PENDING_COMPLAINTS = 2;
const ROUTINE_CHECK_SUSPICION = 20;

export const inspectionChancePerDay = (
  s: GameState,
) => (s.suspicion < ROUTINE_CHECK_SUSPICION ? 0 : (0.06 + (s.suspicion - ROUTINE_CHECK_SUSPICION) * 0.008) * pressure(s, 4, 6));

export function rollInspection(s: GameState) {
  if (s.inspections.filter((i) => i.kind === 'complaint' && i.state !== 'done').length >= MAX_PENDING_COMPLAINTS) return;
  if (!rand(s).chance(inspectionChancePerDay(s) / 24)) return;
  scheduleNear(s, 'complaint', '', 1);
}

export function scheduleNear(s: GameState, kind: InspectionKind, reason: string, count: number) {
  const decks: number[] = [];
  for (let i = 0; i < N; i++) if (s.deck[i]) decks.push(i);
  for (let k = 0; k < count; k++) {
    let x: number;
    let y: number;
    if (decks.length) {
      const t = rand(s).pick(decks);
      x = (t % W) + rand(s).int(-3, 3);
      y = Math.floor(t / W) + rand(s).int(-3, 3);
    } else {
      x = rand(s).int(8, 40);
      y = rand(s).int(4, 21);
    }
    if (!inBounds(x, y)) continue;
    const room = LAYOUT.roomAt[idx(x, y)];
    if (room < 0 || !LAYOUT.rooms[room].ceiling || LAYOUT.rooms[room].kind === 'court') continue;
    scheduleInspection(s, room, kind, reason, { x, y });
  }
}

export const garyCanCover = (s: GameState, ins?: Inspection) =>
  s.gary.insider && !s.gary.replaced && s.gary.coverWeek !== weekOf(dayOf(s.time))
  && (!ins || INSPECTORS[ins.kind].garyCanCancel);

export function coverInspection(s: GameState, ins: Inspection) {
  if (!garyCanCover(s, ins) || ins.state !== 'scheduled') return;
  s.gary.coverWeek = weekOf(dayOf(s.time));
  ins.state = 'done';
  log(s,
    `Gary told ${INSPECTORS[ins.kind].who === 'Dale' ? 'Dale' : 'the front desk'} the ceiling above ${
      roomLabel(s, ins.room)
    } was already checked. He initialed the form himself.`, 'good', { x: ins.x, y: ins.y, layer: 1 });
  sfx(s, 'good');
}

export function inspectionHotspotUpdate(s: GameState, field: Float32Array, smell: number[]) {
  const d = getDerived(s);
  for (let ri = 0; ri < LAYOUT.rooms.length; ri++) {
    const r = LAYOUT.rooms[ri];
    if (!r.ceiling) continue;
    const rs = s.rooms[ri];
    rs.hotW *= 0.995;
    for (const i of roomTiles(ri)) {
      const w = field[i] + smell[i] * 0.05 + (d.drops.has(i) ? 0.5 : 0) + (d.objAt.get(i)?.type === 'siphon' ? 0.7 : 0);
      if (w > rs.hotW) {
        rs.hotW = w;
        rs.hotX = i % W;
        rs.hotY = Math.floor(i / W);
      }
    }
  }
}
