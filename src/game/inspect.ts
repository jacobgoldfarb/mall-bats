import { remember } from './needs';
import { BUILD, TENANT_BY_ID, type BuildId } from './defs';
import { C_AC, LAYOUT, N, W, idx, inBounds } from './layout';
import { log, moment, pa, phone, pressure, rand, raiseSuspicion, suspicionGain, sfx, transmit, unlock } from './ops';
import type { GameState, Inspection, InspectionKind, Placed } from './state';
import { dayOf, minuteOfDay, morningOf, weekOf } from './time';
import { getDerived, markDirty, removeObjects, setDeckTile, roomTiles, revalidateRoutes, trimStorage } from './world';

const RADIUS: Record<InspectionKind, number> = { complaint: 3, power: 2, pest: 3, fire: 4, sweep: 5 };

export const INSPECTORS: Record<InspectionKind, { npc: string; who: string; label: string }> = {
  complaint: { npc: 'Dale (Maintenance)', who: 'Dale', label: 'Maintenance' },
  power: { npc: 'Electrician', who: 'The electrician', label: 'Electrician' },
  pest: { npc: 'Pest Control', who: 'Pest control', label: 'Pest control' },
  fire: { npc: 'Fire Marshal', who: 'The Fire Marshal', label: 'Fire marshal' },
  sweep: { npc: 'Police', who: 'The police', label: 'Police sweep' },
};

export const DECOY_PRICES = [25, 40, 60, 90];

export const decoyPrice = (s: GameState, room: number) => {
  if (room >= 0 && LAYOUT.rooms[room].id === 'petpalace') return DECOY_PRICES[0];
  return DECOY_PRICES[Math.min(DECOY_PRICES.length - 1, room >= 0 ? s.rooms[room].decoys : 0)];
};

export function inActiveInspection(s: GameState, x: number, y: number): boolean {
  return s.inspections.some((ins) => isInspecting(ins) && inZone(ins, x, y));
}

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
  y = Math.max(r.y0, Math.min(r.y1, y));
  const ins: Inspection = {
    id: s.nextId++,
    room,
    x,
    y,
    radius: RADIUS[kind],
    kind,
    at: firstFreeMorning(s),
    state: 'scheduled',
    npcId: -1,
    reason,
  };
  if (kind === 'complaint') {
    // Keep the beam steady while the player rearranges the room.
    const target = s.objects.filter((o) => !BUILD[o.type].floor && inZone(ins, o.x, o.y) && (x !== o.x || y !== o.y))
      .sort((a, b) => distance(ins, a) - distance(ins, b))[0];
    ins.facing = target ? bearing(ins, target) : 0;
    // Under a reported noise Dale lifts the next tile, looking back at the
    // source. A knock can then draw his attention away from the culprit.
    if (!at && rs.hotW > 0) {
      const beside = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].find(([tx, ty]) =>
        inBounds(tx, ty) && LAYOUT.roomAt[idx(tx, ty)] === room && !getDerived(s).objAt.has(idx(tx, ty))
      );
      if (beside) {
        [ins.x, ins.y] = beside;
        ins.facing = bearing(ins, { x, y });
      }
    }
  }
  s.inspections.push(ins);
  const when = morningOf(dayOf(s.time), dayOf(ins.at));
  const store = (rs.tenant && TENANT_BY_ID[rs.tenant]?.name) || r.name;
  ins.pageId = phone(s, INSPECTORS[kind].label, `${INSPECTORS[kind].who} will check the ceiling above ${store} ${when}. ${reason}`, {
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
  scheduleNear(s, 'complaint', 'Management ordered a routine ceiling check.', 1);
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

export function inZone(ins: Inspection, x: number, y: number): boolean {
  return Math.max(Math.abs(x - ins.x), Math.abs(y - ins.y)) <= ins.radius;
}

export interface InspectionForecast {
  verdict: 'sign' | 'raccoon' | 'search';
  exposed: Placed[];
  confiscated: Placed[];
  stashed: Placed[];
  decoy: Placed | null;
  sign: Placed | null;
  deckTiles: number[];
  crewHome: boolean;
  value: number;
  splits: boolean;
  visible: Set<number>;
  haulers: number[];
}

const homeCrew = (s: GameState) => s.crew.filter((c) => c.layer === 1 && c.state !== 'away');

function splitsHome(s: GameState, torn: Set<number>): boolean {
  const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  const seen = new Set([hatch]);
  const queue = [hatch];
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % W;
    const y = Math.floor(i / W);
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ]) {
      if (!inBounds(nx, ny)) continue;
      const n = idx(nx, ny);
      if (seen.has(n) || !s.deck[n] || torn.has(n)) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return s.deck.some((v, i) => v && !torn.has(i) && !seen.has(i));
}

export const isInspecting = (ins: Inspection) => ins.state === 'walking' || ins.state === 'climbing';
export const activeDale = (s: GameState) => s.inspections.find((i) => i.kind === 'complaint' && isInspecting(i));
export const HAUL_ENERGY = 8;
export const SEARCH_MINUTES = 50;
export const COVER_ENERGY = 5;
export function takeCover(s: GameState, ins: Inspection) {
  if (ins.cover || activeDale(s) !== ins) return;
  ins.cover = true;
  ins.exposure = {};
  for (const c of homeCrew(s)) {
    c.energy = Math.max(0, c.energy - COVER_ENERGY);
    c.hiding = true;
    c.moving = false;
  }
}

export const beamAngle = (ins: Inspection, remaining: number) => (ins.facing ?? 0) + (0.5 - remaining / SEARCH_MINUTES) * Math.PI / 2;

export function inBeam(ins: Inspection, tile: Tile, remaining: number) {
  return (tile.x === ins.x && tile.y === ins.y) || Math.cos(bearing(ins, tile) - beamAngle(ins, remaining)) > 0.97;
}

export function inDaleSearch(s: GameState, ins: Inspection, report: InspectionForecast, tile: number) {
  return report.verdict === 'search' && !ins.cover && !ins.lightsOut && tile !== idx(LAYOUT.hatch.x, LAYOUT.hatch.y)
    && report.visible.has(tile) && getDerived(s).objAt.get(tile)?.type !== 'crate';
}

// The forecast covers the entire arc. Only sustained exposure in the moving beam counts.
export function sweepCrew(s: GameState, ins: Inspection, remaining: number, dt: number) {
  const report = forecastInspection(s, ins);
  if (report.verdict !== 'search') {
    ins.exposure = {};
    return;
  }
  const findings = ins.findings ??= [];
  for (const o of report.exposed) {
    if (inBeam(ins, o, remaining) && !findings.includes(o.type)) findings.push(o.type);
  }
  const exposure = ins.exposure ??= {};
  const seen = ins.seen ??= [];
  const present = homeCrew(s);
  for (const id of Object.keys(exposure)) if (!present.some((c) => c.id === Number(id))) delete exposure[Number(id)];
  for (const c of present) {
    if (seen.includes(c.id)) continue;
    const x = Math.floor(c.x), y = Math.floor(c.y);
    const tile = idx(x, y);
    const lit = inDaleSearch(s, ins, report, tile)
      && inBeam(ins, { x, y }, remaining);
    exposure[c.id] = lit ? (exposure[c.id] ?? 0) + dt : 0;
    if (exposure[c.id] >= 8) {
      seen.push(c.id);
      exposure[c.id] = 0;
      c.bubble = { text: '!', until: s.time + 12, tone: 'alert' };
      if (seen.length === 1) sfx(s, 'huh');
    }
  }
}

type Tile = { x: number; y: number };
const distance = (from: Tile, to: Tile) => Math.hypot(to.x - from.x, to.y - from.y);
export const bearing = (from: Tile, to: Tile) => Math.atan2(to.y - from.y, to.x - from.x);

export function setLightsOut(s: GameState, ins: Inspection, off: boolean) {
  if (ins.kind !== 'complaint' || ins.state === 'done') return;
  ins.lightsOut = off;
  if (off) ins.exposure = {};
  if (isInspecting(ins)) markDirty(s);
}

// Dale checks the ladder tile and a 90-degree arc. Trace in tile space so
// the board, forecast, knock preview and actual search all agree about cover.
function searchTiles(s: GameState, ins: Inspection) {
  const visible = new Set<number>();
  const d = getDerived(s);
  const r = ins.lightsOut ? Math.min(1, ins.radius) : ins.radius;
  for (let dy = -r; dy <= r; dy++) {
    tile: for (let dx = -r; dx <= r; dx++) {
      const x = ins.x + dx, y = ins.y + dy;
      if (!inBounds(x, y)) continue;
      if (ins.kind === 'complaint' && (dx || dy)) {
        if (Math.cos(Math.atan2(dy, dx) - (ins.facing ?? 0)) < Math.SQRT1_2 - 1e-8) continue;
        const steps = Math.max(Math.abs(dx), Math.abs(dy));
        for (let k = 1; k < steps; k++) {
          const i = idx(ins.x + Math.round(dx * k / steps), ins.y + Math.round(dy * k / steps));
          if (d.objAt.get(i)?.type === 'crate' || LAYOUT.ceilingKind[i] === C_AC) continue tile;
        }
      }
      visible.add(idx(x, y));
    }
  }
  return visible;
}

export const canDecoy = (kind: InspectionKind) => kind === 'complaint' || kind === 'pest';

function evidence(kind: InspectionKind, type: BuildId) {
  switch (kind) {
    case 'power':
      return type === 'splice';
    case 'fire':
      return type === 'splice' || type === 'heater' || type === 'hot_plate' || type === 'hot_tub';
    case 'pest':
      return BUILD[type].category === 'food';
    case 'complaint':
      return type !== 'crate' && type !== 'foam' && type !== 'asbestos' && type !== 'raccoon';
    case 'sweep':
      return true;
  }
}

export function forecastInspection(s: GameState, ins: Inspection): InspectionForecast {
  const d = getDerived(s);
  const helpers = homeCrew(s);
  const crewHome = helpers.length > 0;
  const visible = searchTiles(s, ins);
  const base = { visible, exposed: [], haulers: [], confiscated: [], stashed: [], decoy: null, sign: null, deckTiles: [], crewHome,
    value: 0, splits: false };
  const sign = ins.kind === 'fire' || ins.kind === 'sweep'
    ? undefined
    : d.signs.find((o) => Math.max(Math.abs(o.x - ins.x), Math.abs(o.y - ins.y)) <= BUILD[o.type].deterRadius!);
  const witnessed = !!(ins.findings?.length || ins.seen?.length);
  if (sign && !witnessed) return { ...base, verdict: 'sign', sign };

  const inside = s.objects.filter((o) => !BUILD[o.type].floor && visible.has(idx(o.x, o.y)));
  const found = inside.filter((o) => evidence(ins.kind, o.type)).sort((a, b) => distance(ins, a) - distance(ins, b));
  const available = ins.pack ? helpers.filter((c) => c.energy >= HAUL_ENERGY).sort((a, b) => b.energy - a.energy) : [];
  const carried = found.filter((o) => !BUILD[o.type].portable && !BUILD[o.type].drop && o.type !== 'splice')
    .sort((a, b) => BUILD[b.type].cost - BUILD[a.type].cost).slice(0, available.length);
  const stashed = found.filter((o) => (crewHome && BUILD[o.type].portable) || carried.includes(o));
  const exposed = found.filter((o) => !stashed.includes(o));
  const haulers = available.slice(0, carried.length).map((c) => c.id);
  const decoy = canDecoy(ins.kind) && inside.filter((o) => BUILD[o.type].decoy).sort((a, b) => distance(ins, a) - distance(ins, b))[0];
  if (!witnessed && decoy && (!exposed.length || distance(ins, decoy) <= distance(ins, exposed[0]))) {
    return { ...base, verdict: 'raccoon', decoy, haulers, stashed };
  }

  // Inspectors report evidence. Only an electrician or the police can remove it.
  const confiscated = ins.kind === 'sweep' ? exposed : ins.kind === 'power' ? exposed.slice(0, 1) : [];
  const deckTiles: number[] = [];
  if (ins.kind === 'sweep') {
    const kept = new Set(stashed.map((o) => idx(o.x, o.y)));
    const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
    for (const i of visible) if (s.deck[i] && i !== hatch && !kept.has(i)) deckTiles.push(i);
  }
  const value = confiscated.reduce((a, o) => a + BUILD[o.type].cost, 0)
    + deckTiles.reduce((sum, i) => sum + (s.deck[i] >= 2 ? BUILD.carpet.cost : BUILD.deck.cost), 0);
  return { visible, haulers, verdict: 'search', exposed, confiscated, stashed, deckTiles, value, crewHome, decoy: null, sign: null,
    splits: deckTiles.length > 0 && splitsHome(s, new Set(deckTiles)) };
}

export const signUsesLeft = (o: Placed) => (BUILD[o.type].deterUses ?? Infinity) - (o.deterred ?? 0);

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

// One report for the whole room. Multiple copies of the same object don't stack.
// Workshop clutter is ambiguous. A bedroom or kitchen is much harder to explain.
function weight(type: BuildId) {
  const def = BUILD[type];
  if (def.beds || type === 'hot_tub' || type === 'fridge' || type === 'hot_plate') return 6;
  if (def.category === 'living' || def.category === 'food' || type === 'pc') return 4;
  return 2;
}

const remarks: Partial<Record<BuildId, string>> = {
  pc: 'Somebody left a computer up here.',
  workbench: 'There’s a workbench up here. Whose tools are these?',
  splice: 'That wire isn’t on the drawings.',
  sleeping_bag: 'Somebody’s been sleeping up here.',
  bunk: 'Somebody made both beds.',
  hammock: 'There’s a hammock tied to the joists.',
  futon: 'They’ve got a pullout couch.',
  fridge: 'There’s milk in the fridge.',
  hot_plate: 'Somebody’s been cooking up here.',
  hot_tub: 'How did they get a hot tub up here?',
  tv: 'Who paused the game?',
  rope: 'This rope goes right down to the floor.',
  arcade: 'That’s the machine we lost in August.',
  heater: 'That heater’s a fire hazard.',
};

export function finding(types: BuildId[], sawBat: boolean) {
  if (sawBat) return { points: 10, evidence: 'Spotted a Bat', quote: 'I saw somebody up there. They saw me too.' };
  const sorted = [...new Set(types)].sort((a, b) => weight(b) - weight(a));
  const first = sorted[0];
  if (!first) return { points: 0, evidence: 'Nothing found', quote: 'Dust and a couple of loose tiles.' };
  if (sorted.length > 1 && weight(sorted[1]) >= 4) {
    return { points: 8, evidence: BUILD[first].name + ' and ' + BUILD[sorted[1]].name,
      quote: `${BUILD[first].name}. ${BUILD[sorted[1]].name}. Someone lives up here.` };
  }
  if (first === 'pc' && sorted.includes('workbench')) {
    return { points: 4, evidence: 'Workbench and PC', quote: 'Workbench, computer… Who’s running a shop up here?' };
  }
  return { points: weight(first), evidence: BUILD[first].name,
    quote: remarks[first] ?? `${BUILD[first].name}, up in the ceiling. That’s new.` };
}

export const garyCanCover = (s: GameState, ins?: Inspection) =>
  s.gary.insider && !s.gary.replaced && s.gary.coverWeek !== weekOf(dayOf(s.time))
  && (!ins || (ins.kind !== 'fire' && ins.kind !== 'sweep'));

export function coverInspection(s: GameState, ins: Inspection) {
  if (!garyCanCover(s, ins) || ins.state !== 'scheduled') return;
  s.gary.coverWeek = weekOf(dayOf(s.time));
  ins.state = 'done';
  log(s,
    `Gary told ${INSPECTORS[ins.kind].who === 'Dale' ? 'Dale' : 'the front desk'} the ceiling above ${
      LAYOUT.rooms[ins.room].name
    } was already checked. He initialed the form himself.`, 'good', { x: ins.x, y: ins.y, layer: 1 });
  sfx(s, 'good');
}

export function revealInspection(s: GameState, ins: Inspection) {
  const forecast = forecastInspection(s, ins);
  ins.state = 'done';
  if (ins.lightsOut) markDirty(s);
  s.stats.inspections++;
  const rs = s.rooms[ins.room];
  const room = rs.tenant ? TENANT_BY_ID[rs.tenant] : LAYOUT.rooms[ins.room];
  const focus = { x: ins.x, y: ins.y, layer: 1 as const };
  const who = INSPECTORS[ins.kind].who;

  const title = (ins.kind === 'complaint' ? 'Dale' : INSPECTORS[ins.kind].label) + ' · ' + room.name;
  const { confiscated, stashed, deckTiles, value, splits } = forecast;
  const reporting = ins.kind === 'complaint' || ins.kind === 'pest' || ins.kind === 'fire';
  if (forecast.verdict !== 'search') {
    const detail = forecast.verdict === 'sign' ? 'They saw the sign and left.' : 'They blamed the raccoon.';
    moment(s, 'clear', title, detail);
  }

  if (forecast.verdict === 'sign') {
    rs.complaint = Math.max(0, rs.complaint - 30);
    s.stats.inspectionsFoundNothing++;
    const sign = forecast.sign!;
    const second = (sign.deterred ?? 0) > 0;
    sign.deterred = (sign.deterred ?? 0) + 1;
    const spent = signUsesLeft(sign) <= 0;
    if (spent) {
      removeObjects(s, new Set([sign]));
    }
    const aside = spent
      ? ' On the way out, they peeled the sign off and took it.'
      : second
      ? ' They did squint at it longer this time.'
      : '';
    log(s, `${who} shined a flashlight on the ASBESTOS sign above ${room.name}, said "nope," and wrote it up as checked.${aside}`, 'good',
      focus);
    sfx(s, 'good');
    return;
  }

  for (const c of s.crew) {
    if (forecast.haulers.includes(c.id)) c.energy = Math.max(0, c.energy - HAUL_ENERGY);
  }

  if (forecast.verdict === 'raccoon') {
    const pair = s.objects.some((o) =>
      o.type === 'raccoon' && o !== forecast.decoy
      && forecast.visible.has(idx(o.x, o.y)) && distance(o, forecast.decoy!) <= Math.SQRT2
    );
    const again = rs.decoys > 0 && room.id !== 'petpalace';
    const nextPrice = room.id === 'petpalace' ? DECOY_PRICES[0] : DECOY_PRICES[Math.min(DECOY_PRICES.length - 1, rs.decoys + 1)];
    if (room.id !== 'petpalace') rs.decoys++;
    rs.complaint = 0;
    s.stats.raccoons++;
    transmit(s, 'maintenance', `Found a raccoon above ${room.name}. Tell the staff they can stop calling.`);
    if (forecast.decoy) removeObjects(s, new Set([forecast.decoy]));
    unlock(s, 'RACCOONS');
    sfx(s, 'squeak');
    pa(s, pair
      ? `Pest Control reports a breeding pair of raccoons above ${room.name}. Please do not feed them.`
      : `Maintenance update: the noises in ${room.name} were a RACCOON. Pest control has been notified. Carry on, shoppers.`);
    log(
      s,
      again
        ? `"Another raccoon? Same one?" The decoy above ${room.name} worked. The next one here costs $${nextPrice}.`
        : `"IT WAS RACCOONS." Pest control hauled the decoy out of the ceiling above ${room.name}. Worth every penny.`,
      'good',
      focus,
    );
    return;
  }

  if (reporting) {
    // Direct resolution and legacy saves may have no recorded sweep.
    const types = ins.findings ?? forecast.exposed.map((o) => o.type);
    const result = finding(types, !!ins.seen?.length);
    const positive = result.points > 0;
    transmit(s, 'maintenance', `${who} at ${room.name}. ${result.quote}`);
    // Older saves applied a sighting immediately. Never collect that penalty twice.
    const gain = ins.sightingGain
      ?? raiseSuspicion(s, positive ? result.points : -2, who + ' above ' + room.name + ' · ' + result.evidence);
    if (positive) {
      rs.complaint = 0;
      sfx(s, 'bad');
    } else {
      rs.complaint = Math.max(0, rs.complaint - 20);
      s.stats.inspectionsFoundNothing++;
      unlock(s, 'NOTHING');
      sfx(s, 'good');
    }
    const detail = '“' + result.quote + '” · ' + suspicionGain(gain) + ' Suspicion';
    moment(s, positive ? ins.kind : 'clear', title, detail);
    log(s, who + ' above ' + room.name + ' · ' + detail, positive ? 'warn' : 'good', focus);
    return;
  }

  const decks = deckTiles.length;
  const lost = new Set(confiscated);
  for (const i of deckTiles) setDeckTile(s, i, 0);
  for (const c of s.crew) {
    if (confiscated.some((o) => o.id === c.bedId)) c.bedId = -1;
    if (confiscated.some((o) => o.id === c.useObj)) c.useObj = -1;
  }
  if (stashed.length)
    log(s, `The Bats scrambled and carried ${count(stashed.length, 'item')} out of the zone before the ladder went up.`, 'info', focus);
  if (confiscated.length || decks) {
    removeObjects(s, lost);
    trimStorage(s);
    const raid = ins.kind === 'sweep';
    if (raid) revalidateRoutes(s);
    if (confiscated.some((o) => s.crew.some((c) => Object.values(c.favouriteSeats ?? {}).includes(o.id)))) {
      remember(s, 'loss', 'Lost a favourite seat', -5, 1);
    }
    const gain = raiseSuspicion(s, raid ? Math.min(13, 4 + confiscated.length * 1.1 + decks * 0.08) : 4, `Evidence above ${room.name}`);
    rs.complaint = 0;
    sfx(s, 'bad');
    moment(s, ins.kind, raid ? 'Police found evidence' : 'Electrician cut the splice',
      (raid ? count(decks, 'deck') + ' and ' + count(confiscated.length, 'item') : BUILD[confiscated[0].type].name)
        + ' lost · $' + value + ' · ' + suspicionGain(gain) + ' Suspicion');
    if (raid) {
      pa(s, `Attention staff. Evidence of trespassers found above ${room.name}.`);
      log(s, `Police tore out ${count(decks, 'deck')} and took ${count(confiscated.length, 'item')} worth $${value} in all.`, 'bad', focus);
    } else {
      log(s, `The electrician disconnected a power splice above ${room.name} ($${value}).`, 'bad', focus);
    }
    if (splits) log(s, 'The missing deck tiles cut home in two. Lay a new path back to the hatch.', 'warn', focus);
  } else {
    moment(s, 'clear', title, 'Nothing found.');
    s.stats.inspectionsFoundNothing++;
    if (ins.kind === 'sweep') {
      log(s, `The police swept the ceiling above ${room.name} and came up empty. They left boot marks on the drywall.`, 'info', focus);
    } else {
      rs.complaint = Math.max(0, rs.complaint - 20);
      raiseSuspicion(s, -2, 'nothing found');
      unlock(s, 'NOTHING');
      log(s, `${who} poked a head into the ceiling above ${room.name}. "Nothing up here but dust. Must be the pipes."`, 'good', focus);
      sfx(s, 'good');
    }
  }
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
