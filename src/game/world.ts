import { isInspecting, signCovers } from './inspections/types';
import { shortestPath } from './engine/navigation';
import { runtime } from './engine/runtime';
import { hotTipTarget } from './orders';
import { BUILD, NOOKS, NOOK_RADIUS, fitsSet, STACKED_CRATES, type Rotation, type BuildId, type NookDef, type NookId } from './defs';
import { C_OPEN, E_GATE, E_GLASS, E_OPEN, E_PUBLIC, E_STAFF, H, LAYOUT, N, W, edgeBetween, idx, inBounds } from './layout';
import type { GameState, Mover, Placed } from './state';
import { dayOf, mallHours, minuteOfDay, phaseAt } from './time';

export interface Derived {
  powerSource: Map<number, Placed>;
  objAt: Map<number, Placed>;
  floorAt: Map<number, Placed>;
  drops: Set<number>;
  insulation: Float32Array;
  fanAt: Float32Array;
  periscopeAt: Uint8Array;
  beds: { obj: Placed; slots: number }[];
  foodCap: number;
  partsCap: number;
  goodsCap: number;
  comfort: number;
  bedComfort: number[];
  hotPlates: Placed[];
  workbenches: Placed[];
  leisure: Placed[];
  pc: Placed | null;
  scanner: boolean;
  fridge: boolean;
  hasThrone: boolean;
  signs: Placed[];
  nooks: Nook[];
  nookSet: Set<NookId>;
}

export interface Nook {
  def: NookDef;
  members: Placed[];
}

const cache = new WeakMap<GameState, { derived: Derived; dark: boolean }>();
export function markDirty(s: GameState) {
  cache.delete(s);
}

export function addObject(s: GameState, type: BuildId, x: number, y: number, rotation: Rotation = 0): Placed {
  const o: Placed = { id: s.nextId++, placedAt: s.time, catalogueCost: BUILD[type].cost, type, x, y, powered: false, tapRoom: -1,
    usedUntil: 0, supplyLoad: 0, rotation };
  s.objects.push(o);
  markDirty(s);
  return o;
}

export function setDeckTile(s: GameState, i: number, value: number) {
  if (!value && s.flags.starterBoard === i) delete s.flags.starterBoard;
  s.deck[i] = value;
  markDirty(s);
}

export function removeObjects(s: GameState, removed: ReadonlySet<Placed>) {
  s.objects = s.objects.filter((o) => !removed.has(o));
  markDirty(s);
}

export function relocateObject(s: GameState, o: Placed, x: number, y: number) {
  o.x = x;
  o.y = y;
  markDirty(s);
}

export function changeTenant(s: GameState, room: number, tenant: string | undefined) {
  const rs = s.rooms[room];
  rs.vacant = tenant === undefined;
  rs.tenant = tenant;
  rs.power = 0;
  rs.complaint = 0;
  rs.strain = 0;
  markDirty(s);
}

export function setPopup(s: GameState, room: number, open: boolean) {
  s.rooms[room].popup = open;
  s.business.popupRoom = open ? room : -1;
  markDirty(s);
}

export function getDerived(s: GameState): Derived {
  const dark = (s.flags.blackoutUntil ?? 0) > s.time;
  const hit = cache.get(s);
  if (hit && hit.dark === dark) return hit.derived;
  const derived = computeDerived(s);
  cache.set(s, { derived, dark });
  return derived;
}

export function originalStoreOpen(s: GameState, room: number) {
  const rs = s.rooms[room];
  return !!rs && !rs.vacant && !rs.tenant && !rs.popup;
}

// Temporary outages only restrict new deliveries. Permanent storage loss also spills excess stock.
export function trimStorage(s: GameState) {
  const d = getDerived(s);
  s.parts = Math.min(s.parts, d.partsCap);
  s.goods = Math.min(s.goods, d.goodsCap);
  const installed = s.objects.reduce((cap, o) => cap + (BUILD[o.type].foodCap ?? 0), BASE_FOOD_CAP);
  s.food = Math.min(s.food, installed);
}

export function storeHasPower(s: GameState, roomIdx: number): boolean {
  const rs = s.rooms[roomIdx];
  return !rs.vacant || rs.popup;
}

export function foodStorage(s: GameState) {
  if (getDerived(s).fridge || s.food < 8) return;
  return s.objects.find((o) => o.type === 'cooler' || o.type === 'crate') ?? LAYOUT.hatch;
}

function allocatePower(s: GameState, objects: Placed[], powerSource?: Map<number, Placed>) {
  const lightsOut = s.inspections.some((i) => i.lightsOut && isInspecting(i));
  const sources = objects.filter((o) => BUILD[o.type].supply);
  const remaining = new Map<number, number>();
  for (const src of sources) {
    src.supplyLoad = 0;
    const room = LAYOUT.roomAt[idx(src.x, src.y)];
    const live = !lightsOut && (BUILD[src.type].offGrid || (!((s.flags.blackoutUntil ?? 0) > s.time) && storeHasPower(s, room)));
    src.powered = live;
    src.tapRoom = BUILD[src.type].offGrid ? -1 : room;
    remaining.set(src.id, live ? BUILD[src.type].supply! : 0);
  }
  const consumers = objects.filter((o) => BUILD[o.type].power);
  consumers.sort((a, b) => BUILD[b.type].power! - BUILD[a.type].power!);
  for (const o of consumers) {
    const need = BUILD[o.type].power!;
    let best: Placed | null = null;
    let bestD = Infinity;
    for (const src of sources) {
      const def = BUILD[src.type];
      const dist = Math.hypot(src.x - o.x, src.y - o.y);
      if (dist <= def.radius! + 0.01 && (remaining.get(src.id) ?? 0) >= need && dist < bestD) {
        best = src;
        bestD = dist;
      }
    }
    if (best) {
      remaining.set(best.id, remaining.get(best.id)! - need);
      best.supplyLoad += need;
      powerSource?.set(o.id, best);
      o.powered = true;
      o.tapRoom = best.tapRoom;
    } else {
      o.powered = false;
      o.tapRoom = -1;
    }
  }
  for (const o of objects) {
    const def = BUILD[o.type];
    if (!def.power && !def.supply) o.powered = true;
  }
}

const previews = new WeakMap<Derived,
  { type: BuildId; x: number; y: number; moving: number | null;
    result: { candidate: Placed; disconnected: Placed[]; objects: Placed[] } }>();

// Use the live priority and distance rules on copies. Never disturb the derived cache.
export function previewPower(s: GameState, type: BuildId, x: number, y: number, moving: number | null) {
  const def = BUILD[type];
  if (!def.power && !def.supply) return null;
  const derived = getDerived(s);
  const lastPreview = previews.get(derived);
  if (lastPreview && lastPreview.type === type && lastPreview.x === x && lastPreview.y === y
    && lastPreview.moving === moving) return lastPreview.result;
  const previous = s.objects.find((o) => o.id === moving);
  if (canPlace(s, type, x, y, previous)) return null;
  const objects = s.objects.map((o) => ({ ...o }));
  const candidate: Placed = objects.find((o) => o.id === moving)
    ?? { id: -1, type, x, y, rotation: 0, powered: false, supplyLoad: 0, tapRoom: -1, usedUntil: 0 };
  candidate.type = type;
  candidate.x = x;
  candidate.y = y;
  if (!previous) objects.push(candidate);
  allocatePower(s, objects);
  const disconnected = s.objects.filter((o, i) => o.id !== moving && o.powered && !objects[i].powered);
  const result = { candidate, disconnected, objects };
  previews.set(derived, { type, x, y, moving, result });
  return result;
}

// Run power and furnishing previews on copies, never on the live board.
export function powerLoss(s: GameState, remove?: number): Placed[] {
  const objects = s.objects.filter((o) => o.id !== remove).map((o) => ({ ...o }));
  allocatePower(remove === undefined ? { ...s, flags: { ...s.flags, blackoutUntil: s.time + 1 } } : s, objects);
  return objects.filter((o) => BUILD[o.type].power && !o.powered && s.objects.some((old) => old.id === o.id && old.powered));
}

export function previewHome(s: GameState, type: BuildId, x: number, y: number, moving: number | null) {
  const objects = s.objects.map((o) => ({ ...o }));
  const old = objects.find((o) => o.id === moving);
  if (old) Object.assign(old, { type, x, y });
  else objects.push({ id: -1, type, x, y, rotation: 0, powered: false, tapRoom: -1, usedUntil: 0, supplyLoad: 0 });
  return computeDerived({ ...s, objects }, true);
}

const BASE_FOOD_CAP = 12;

function computeDerived(s: GameState, preview = false): Derived {
  const objAt = new Map<number, Placed>();
  const drops = new Set<number>();
  const insulation = new Float32Array(N).fill(1);
  for (let i = 0; i < N; i++) if (s.deck[i] >= 2) insulation[i] = 0.65;
  const fanAt = new Float32Array(N);
  const periscopeAt = new Uint8Array(N);
  const d: Derived = {
    powerSource: new Map(),
    objAt,
    floorAt: new Map(),
    drops,
    insulation,
    fanAt,
    periscopeAt,
    beds: [],
    foodCap: BASE_FOOD_CAP,
    partsCap: 50,
    goodsCap: 30,
    comfort: 0,
    bedComfort: [],
    hotPlates: [],
    workbenches: [],
    leisure: [],
    pc: null,
    scanner: false,
    fridge: false,
    hasThrone: false,
    signs: [],
    nooks: [],
    nookSet: new Set(),
  };

  for (const o of s.objects) (BUILD[o.type].floor ? d.floorAt : objAt).set(idx(o.x, o.y), o);
  if (!preview) markFloorAvoid(s);

  allocatePower(s, s.objects, d.powerSource);

  const copies = new Map<BuildId, number>();
  const spencersRi = LAYOUT.roomIndex['spenceleys'];
  for (const o of s.objects) {
    const def = BUILD[o.type];
    if (def.drop) drops.add(idx(o.x, o.y));
    if (def.beds) d.beds.push({ obj: o, slots: def.beds });
    if (def.foodCap && o.powered) d.foodCap += def.foodCap;
    const crates = o.type === 'crate' && o.upgraded ? STACKED_CRATES : 1;
    if (def.partsCap) d.partsCap += crates * def.partsCap;
    if (def.goodsCap) d.goodsCap += crates * def.goodsCap;
    if (def.comfort && o.powered) {
      const spencersBonus = originalStoreOpen(s, spencersRi) && LAYOUT.roomAt[idx(o.x, o.y)] === spencersRi ? 1 : 0;
      const comfort = def.comfort + spencersBonus;
      if (def.beds) {
        for (let i = 0; i < def.beds; i++) d.bedComfort.push(comfort / def.beds);
      } else {
        const n = copies.get(o.type) ?? 0;
        copies.set(o.type, n + 1);
        d.comfort += comfort * (!n ? 1 : n === 1 ? 0.5 : n < 4 ? 0.25 : 0);
      }
    }
    if (o.type === 'hot_plate' && o.powered) d.hotPlates.push(o);
    if (o.type === 'workbench' && o.powered) d.workbenches.push(o);
    if (def.hangout && o.powered) d.leisure.push(o);
    if (o.type === 'pc' && o.powered) d.pc = o;
    if (o.type === 'scanner' && o.powered) d.scanner = true;
    if (o.type === 'fridge' && o.powered) d.fridge = true;
    if (o.type === 'throne' && o.powered) d.hasThrone = true;
    if (def.insulation) {
      const r = def.insulationRadius!;
      for (let y = o.y - r; y <= o.y + r; y++)
        for (let x = o.x - r; x <= o.x + r; x++)
          if (inBounds(x, y)) insulation[idx(x, y)] = Math.min(insulation[idx(x, y)], 1 - def.insulation);
    }
    if (def.fanRadius && o.powered) {
      const r = def.fanRadius;
      for (let y = o.y - r; y <= o.y + r; y++)
        for (let x = o.x - r; x <= o.x + r; x++) if (inBounds(x, y)) fanAt[idx(x, y)] += o.upgraded ? 2 : 1;
    }
    if (def.periscope && o.powered) {
      for (let y = o.y - 6; y <= o.y + 6; y++)
        for (let x = o.x - 6; x <= o.x + 6; x++) if (inBounds(x, y) && Math.hypot(x - o.x, y - o.y) <= 6) periscopeAt[idx(x, y)] = 1;
    }
    if (def.deterRadius && (!def.floor || o.delivered)) d.signs.push(o);
  }
  // Score the best sleeping places without changing the order used for pathfinding.
  d.bedComfort.sort((a, b) => b - a);
  findNooks(s, d);
  for (const n of d.nooks) {
    d.nookSet.add(n.def.id);
  }
  return d;
}

function markFloorAvoid(s: GameState) {
  const { floorAvoid } = runtime(s);
  floorAvoid.fill(0);
  for (const o of s.objects) {
    if (o.type !== 'wet_floor' || !o.delivered) continue;
    for (let y = o.y - 1; y <= o.y + 1; y++)
      for (let x = o.x - 1; x <= o.x + 1; x++) if (inBounds(x, y)) floorAvoid[idx(x, y)] += WET_FLOOR_AVOID;
  }
}

function canPlaceFloor(s: GameState, x: number, y: number): string | null {
  const i = idx(x, y);
  if (!mallWalkable(i) || LAYOUT.rooms[LAYOUT.roomAt[i]].kind === 'outside') return 'Needs open mall floor';
  if (getDerived(s).floorAt.has(i)) return 'Something is already set up here';
  return null;
}

export function inNook(d: Derived, objectId: number, set: NookId) {
  return d.nooks.some((n) => n.def.id === set && n.members.some((o) => o.id === objectId));
}

function findNooks(s: GameState, d: Derived) {
  for (const def of NOOKS) {
    // A futon can serve both Movie Night and the Bunk Room, once in each.
    const used = new Set<number>();
    const [anchorType, ...rest] = def.items;
    for (const anchor of s.objects) {
      if (!anchor.powered || !fitsSet(anchorType, anchor.type) || used.has(anchor.id)) continue;
      const members = [anchor];
      for (const type of rest) {
        const pick = s.objects.find((o) =>
          o.powered && fitsSet(type, o.type) && !members.includes(o) && !used.has(o.id)
          && Math.max(Math.abs(o.x - anchor.x), Math.abs(o.y - anchor.y)) <= NOOK_RADIUS
        );
        if (!pick) break;
        members.push(pick);
      }
      if (members.length < def.items.length) continue;
      d.nooks.push({ def, members });
      for (const m of members) used.add(m.id);
    }
  }
}

export const SKIMMABLE = ['store', 'food', 'foodcourt'];

export function canPlace(s: GameState, type: BuildId, x: number, y: number, moving?: Placed): string | null {
  if (!inBounds(x, y)) return 'Out of bounds';
  if (BUILD[type].floor) return canPlaceFloor(s, x, y);
  const i = idx(x, y);
  const def = BUILD[type];
  const ck = LAYOUT.ceilingKind[i];
  if (ck !== C_OPEN) {
    return ck === 1
      ? 'HVAC duct in the way'
      : ck === 2
      ? 'Skylight: everyone below would see you'
      : ck === 4
      ? 'Rooftop AC unit'
      : 'No ceiling access here';
  }
  const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  if (i === hatch) return 'Keep the hatch clear';
  if (type === 'deck' || type === 'carpet') {
    if (type === 'carpet' && s.deck[i]) return s.deck[i] === 1 ? null : 'Already carpeted';
    if (s.deck[i]) return 'Already decked';
    const adj = [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ].some(([nx, ny]) => inBounds(nx, ny) && (s.deck[idx(nx, ny)] || idx(nx, ny) === hatch));
    if (!adj) return 'Must connect to your territory';
    return null;
  }
  if (!s.deck[i]) return 'Needs a deck (plywood or carpet)';
  if (s.objects.some((o) => o.haul?.x === x && o.haul.y === y && o !== moving)) return 'Reserved for a move';
  const here = getDerived(s).objAt.get(i);
  if (here && here !== moving) return 'Something is already here';
  const radius = def.deterRadius;
  if (radius && s.inspections.some((ins) => isInspecting(ins) && signCovers(ins, x, y, radius))) return 'Too late to post a sign here.';
  if (def.unique && s.objects.some((o) => o.type === type && o !== moving)) return 'You can only have one';
  if (type === 'splice') {
    const ri = LAYOUT.roomAt[i];
    if (!storeHasPower(s, ri)) return 'This store is vacant. The power is cut.';
  }
  if (def.racket) {
    const ri = LAYOUT.roomAt[i];
    if (!SKIMMABLE.includes(LAYOUT.rooms[ri].kind) || s.rooms[ri].vacant || s.rooms[ri].popup)
      return 'Needs an open store or restaurant below';
    if (s.objects.some((o) => o.type === type && o !== moving && LAYOUT.roomAt[idx(o.x, o.y)] === ri))
      return 'This store already has a siphon';
  }
  if (def.sabotage) {
    const ri = LAYOUT.roomAt[i];
    if (LAYOUT.rooms[ri].kind !== 'store' || s.rooms[ri].vacant || s.rooms[ri].popup) return 'Needs an open store below';
    if (s.objects.some((o) => o.type === type && o !== moving && LAYOUT.roomAt[idx(o.x, o.y)] === ri))
      return 'Already dripping on this store';
  }
  if (type === 'rope') {
    const fi = LAYOUT.fixtureAt[i];
    if (fi >= 0 && LAYOUT.fixtures[fi].blocks) return 'Something is in the way below';
  }
  return null;
}

export function mallWalkable(i: number): boolean {
  if (LAYOUT.roomAt[i] < 0) return false;
  const fi = LAYOUT.fixtureAt[i];
  return fi < 0 || !LAYOUT.fixtures[fi].blocks;
}

export interface Access {
  staff: boolean;
  ceiling: boolean;
  public: boolean;
  keys: boolean;
  homeOnly?: boolean;
}

export const ACCESS_CREW: Access = { staff: true, ceiling: true, public: false, keys: false };
export const ACCESS_HOME: Access = { ...ACCESS_CREW, homeOnly: true };
export const ACCESS_STAFF: Access = { staff: true, ceiling: false, public: false, keys: true };
export const ACCESS_SHOPPER: Access = { staff: false, ceiling: false, public: true, keys: false };

interface PathCtx {
  s: GameState;
  gatesOpen: boolean;
  doorsOpen: boolean;
  d: Derived;
}

function gatePass(ctx: PathCtx, ax: number, ay: number, bx: number, by: number, access: Access) {
  if (access.keys) return true;
  const popup = ctx.s.business.popupRoom;
  if (popup >= 0 && access.ceiling && (LAYOUT.roomAt[idx(ax, ay)] === popup || LAYOUT.roomAt[idx(bx, by)] === popup)) return true;
  if (access.ceiling && ctx.s.score && !ctx.s.score.needsRope && hotTipTarget(ctx.s) === 'score') {
    const sr = ctx.s.score.room;
    if (LAYOUT.roomAt[idx(ax, ay)] === sr || LAYOUT.roomAt[idx(bx, by)] === sr) return true;
  }
  if (access.ceiling && ctx.s.gary.recruited) {
    const charm = LAYOUT.roomIndex['zalez'];
    const aRi = LAYOUT.roomAt[idx(ax, ay)];
    const bRi = LAYOUT.roomAt[idx(bx, by)];
    const entersCharm = aRi === charm || bRi === charm;
    const entersVacant = [aRi, bRi].some((ri) =>
      ri >= 0 && (LAYOUT.rooms[ri].kind === 'store' || LAYOUT.rooms[ri].kind === 'food') && ctx.s.rooms[ri].vacant && !ctx.s.rooms[ri].popup
    );
    if (!entersCharm && !entersVacant) return true;
  }
  if (!ctx.gatesOpen) return false;
  for (const [x, y] of [
    [ax, ay],
    [bx, by],
  ]) {
    const ri = LAYOUT.roomAt[idx(x, y)];
    if (ri < 0) continue;
    const kind = LAYOUT.rooms[ri].kind;
    if ((kind === 'store' || kind === 'food') && ctx.s.rooms[ri].vacant && !ctx.s.rooms[ri].popup) return false;
  }
  return true;
}

export function edgePassable(ctx: PathCtx, ax: number, ay: number, bx: number, by: number, access: Access): boolean {
  const e = edgeBetween(LAYOUT, ax, ay, bx, by);
  if (e === E_OPEN) return true;
  if (e === E_STAFF) return access.staff;
  if (e === E_GATE) return gatePass(ctx, ax, ay, bx, by, access);
  if (e === E_PUBLIC) return access.public && ctx.doorsOpen;
  return false;
}

export function makeCtx(s: GameState): PathCtx {
  const p = phaseAt(s.time);
  const hours = mallHours(dayOf(s.time));
  const straggling = p === 'closing' && !!hours && minuteOfDay(s.time) < hours.close + 20;
  return { s, gatesOpen: p === 'open' || straggling, doorsOpen: p === 'open' || p === 'closing', d: getDerived(s) };
}

export const nodeOf = (layer: number, x: number, y: number) => layer * N + idx(x, y);

const WET_FLOOR_AVOID = 8;

export function nodeWalkable(ctx: PathCtx, node: number, access: Access): boolean {
  if (node >= N) {
    const i = node - N;
    return access.ceiling && (ctx.s.deck[i] > 0 || i === idx(LAYOUT.hatch.x, LAYOUT.hatch.y));
  }
  return mallWalkable(node);
}

export const agentNode = (a: Mover) => nodeOf(a.layer, Math.floor(a.x), Math.floor(a.y));

export function goTo(s: GameState, a: Mover, goals: number[] | ((n: number) => boolean), access = ACCESS_CREW): boolean {
  // Indoor trips must never descend through a cheaper rope shortcut.
  if (access === ACCESS_CREW && a.layer === 1 && Array.isArray(goals) && goals.every((n) => n >= N)) access = ACCESS_HOME;
  const path = findPath(s, agentNode(a), goals, access);
  if (!path) return false;
  a.path = smoothCeilingPath(s, path);
  a.pathI = 1;
  a.goal = path[path.length - 1];
  return true;
}

export function findPath(s: GameState, from: number, goals: number[] | ((n: number) => boolean), access: Access, ctxIn?: PathCtx): number[]
  | null
{
  const ctx = ctxIn ?? makeCtx(s);
  const goalSet = Array.isArray(goals) ? new Set(goals) : null;
  const isGoal = Array.isArray(goals) ? (n: number) => goalSet!.has(n) : goals;
  const single = Array.isArray(goals) && goals.length === 1 ? goals[0] : -1;
  const hatchI = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  const hx = (n: number) => {
    if (single < 0) return 0;
    const a = n % N;
    const b = single % N;
    const layerCost = Math.floor(n / N) !== Math.floor(single / N) ? 3 : 0;
    return Math.abs((a % W) - (b % W)) + Math.abs(Math.floor(a / W) - Math.floor(b / W)) + layerCost;
  };
  const { path, crewDanger, floorAvoid } = runtime(s);
  return shortestPath(path, from, isGoal, hx, (cur, tryNode) => {
    const layer = cur >= N ? 1 : 0;
    const i = cur % N;
    const x = i % W;
    const y = Math.floor(i / W);
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nn = layer * N + idx(nx, ny);
      if (!nodeWalkable(ctx, nn, access)) continue;
      if (layer === 0 && !edgePassable(ctx, x, y, nx, ny, access)) continue;
      tryNode(nn,
        layer === 0
          ? 1 + (access === ACCESS_CREW ? crewDanger[nn] : floorAvoid[nn])
          : ceilingObstacle(ctx.d, nn - N) && !isGoal(nn)
          ? 1 + OBSTACLE_COST
          : 1);
    }
    if (access.ceiling && !access.homeOnly) {
      if (i === hatchI || ctx.d.drops.has(i)) {
        const other = layer === 0 ? N + i : i;
        if (nodeWalkable(ctx, other, access)) tryNode(other, 3);
      }
    }
  });
}

export const blocksWalking = (o: Placed) => !BUILD[o.type].walkable && !BUILD[o.type].drop && !BUILD[o.type].floor;
const OBSTACLE_COST = 12;

const ceilingObstacle = (d: Derived, i: number) => {
  const o = d.objAt.get(i);
  return !!o && blocksWalking(o);
};

export function besideTiles(s: GameState, o: Placed): number[] {
  const d = getDerived(s);
  const out: number[] = [];
  for (const [dx, dy] of DIRS) {
    const x = o.x + dx;
    const y = o.y + dy;
    if (inBounds(x, y) && s.deck[idx(x, y)] && !ceilingObstacle(d, idx(x, y))) out.push(nodeOf(1, x, y));
  }
  return out;
}

const ceilingWalkable = (s: GameState, x: number, y: number) => s.deck[idx(x, y)] > 0 || (x === LAYOUT.hatch.x && y === LAYOUT.hatch.y);
const EDGE_MARGIN = 0.3;
const MARGIN_OFFSETS = [
  [-EDGE_MARGIN, -EDGE_MARGIN],
  [EDGE_MARGIN, -EDGE_MARGIN],
  [-EDGE_MARGIN, EDGE_MARGIN],
  [EDGE_MARGIN, EDGE_MARGIN],
];

function clearCeilingLine(s: GameState, a: number, b: number): boolean {
  const ax = (a % W) + 0.5;
  const ay = Math.floor(a / W) + 0.5;
  const bx = (b % W) + 0.5;
  const by = Math.floor(b / W) + 0.5;
  const d = getDerived(s);
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.2);
  for (let k = 1; k < steps; k++) {
    const x = ax + ((bx - ax) * k) / steps;
    const y = ay + ((by - ay) * k) / steps;
    for (const [ox, oy] of MARGIN_OFFSETS) {
      const tx = Math.floor(x + ox);
      const ty = Math.floor(y + oy);
      if (!ceilingWalkable(s, tx, ty)) return false;
      const t = idx(tx, ty);
      if (t !== a && t !== b && ceilingObstacle(d, t)) return false;
    }
  }
  return true;
}

// Check the whole remaining route after demolition. Smoothed segments can span
// several tiles that no longer appear as individual waypoints.
export function revalidateRoutes(s: GameState) {
  const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  const drops = getDerived(s).drops;
  function intact(a: Mover) {
    for (let i = a.pathI; i < a.path.length; i++) {
      const from = a.path[i - 1], to = a.path[i];
      if (to >= N && to - N !== hatch && !s.deck[to - N]) return false;
      if (from === undefined) continue;
      if ((from >= N) !== (to >= N) && to % N !== hatch && !drops.has(to % N)) return false;
      if (from >= N && to >= N && !clearCeilingLine(s, from - N, to - N)) return false;
    }
    return true;
  }
  if (s.pet && !intact(s.pet)) s.pet.path = [];
  for (const c of s.crew) {
    if (c.state === 'away') continue;
    const displaced = c.layer === 1 && !ceilingWalkable(s, Math.floor(c.x), Math.floor(c.y));
    if (displaced) {
      // The hatch always survives even if a sweep removes every board.
      c.x = LAYOUT.hatch.x + 0.5;
      c.y = LAYOUT.hatch.y + 0.5;
      c.climb = 0;
    } else if (intact(c)) continue;
    c.path = [];
    c.pathI = 0;
    c.moving = false;
    c.useObj = -1;
    c.timer = 0;
    c.hiding = false;
    if (c.state !== 'fleeing') c.state = 'idle';
  }
}

export function smoothCeilingPath(s: GameState, path: number[]): number[] {
  const out = [path[0]];
  let i = 0;
  while (i < path.length - 1) {
    let j = i + 1;
    if (path[i] >= N && path[j] >= N) {
      while (j + 1 < path.length && path[j + 1] >= N && clearCeilingLine(s, path[i] - N, path[j + 1] - N)) j++;
    }
    out.push(path[j]);
    i = j;
  }
  return out;
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function sightEdge(ax: number, ay: number, bx: number, by: number): boolean {
  const e = edgeBetween(LAYOUT, ax, ay, bx, by);
  return e === E_OPEN || e === E_GATE || e === E_GLASS || e === E_PUBLIC;
}

function blocksSight(x: number, y: number): boolean {
  const fi = LAYOUT.fixtureAt[idx(x, y)];
  return fi >= 0 && TALL.has(LAYOUT.fixtures[fi].kind);
}

export function sightFraction(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  let x = Math.floor(ax);
  let y = Math.floor(ay);
  const ex = Math.floor(bx);
  const ey = Math.floor(by);
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const deltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const deltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let nextX = dx !== 0 ? (dx > 0 ? x + 1 - ax : ax - x) * deltaX : Infinity;
  let nextY = dy !== 0 ? (dy > 0 ? y + 1 - ay : ay - y) * deltaY : Infinity;
  for (let guard = 0; guard < W + H && (x !== ex || y !== ey); guard++) {
    const corner = Math.abs(nextX - nextY) < 1e-9;
    const t = Math.min(nextX, nextY);
    if (t > 1) return 1;
    const nx = corner || nextX < nextY ? x + stepX : x;
    const ny = corner || nextY < nextX ? y + stepY : y;
    if (!inBounds(nx, ny)) return t;
    const open = corner
      ? (sightEdge(x, y, nx, y) && sightEdge(nx, y, nx, ny)) || (sightEdge(x, y, x, ny) && sightEdge(x, ny, nx, ny))
      : sightEdge(x, y, nx, ny);
    if (!open) return t;
    if (nx !== x) nextX += deltaX;
    if (ny !== y) nextY += deltaY;
    x = nx;
    y = ny;
    if (blocksSight(x, y) && (x !== ex || y !== ey)) return t;
  }
  return 1;
}

export function lineOfSight(ax: number, ay: number, bx: number, by: number): boolean {
  return sightFraction(ax, ay, bx, by) >= 1;
}

export function sightPolygon(x: number, y: number, facing: number, fov: number, range: number): { x: number; y: number }[] {
  const rays = Math.max(16, Math.ceil(fov * range * 8));
  const points = [{ x, y }];
  for (let k = 0; k <= rays; k++) {
    const a = facing - fov / 2 + (fov * k) / rays;
    const tx = x + Math.cos(a) * range;
    const ty = y + Math.sin(a) * range;
    const f = sightFraction(x, y, tx, ty);
    points.push({ x: x + (tx - x) * f, y: y + (ty - y) * f });
  }
  return points;
}

export function cameraAngle(c: { angle: number; sweep: number; phase: number }, t: number) {
  return c.angle + Math.sin(t * 0.35 + c.phase) * c.sweep;
}

export const GUARD_NEAR_FIELD = 0.9;

export function coneSees(nx: number, ny: number, facing: number, fov: number, range: number, x: number, y: number,
  nearField = GUARD_NEAR_FIELD): number
{
  const dx = x - nx;
  const dy = y - ny;
  const d = Math.hypot(dx, dy);
  if (d > range) return 0;
  if (d > nearField) {
    let diff = Math.atan2(dy, dx) - facing;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > fov / 2) return 0;
  }
  if (!lineOfSight(nx, ny, x, y)) return 0;
  return Math.max(0.2, 1.2 - d / range);
}

export const CAMERA_FOV = 0.8;
export const CAMERA_RANGE = 7;

export function cameraWatching(s: GameState, x: number, y: number): boolean {
  if ((s.flags.blackoutUntil ?? 0) > s.time) return false;
  return s.cameras.some((c) => c.active && coneSees(c.x, c.y, cameraAngle(c, s.time), CAMERA_FOV + 0.15, CAMERA_RANGE + 0.5, x, y, 0) > 0);
}

const TALL = new Set([
  'photobooth',
  'fridge',
  'tvstack',
  'pegbench',
  'fountain',
  'palm',
  'shelf',
  'bookshelf',
  'rack',
  'cabinet',
  'vending',
  'boxes',
  'panel',
  'boiler',
  'kiosk',
  'dumpster',
  'prize',
  'ddr',
  'cage',
  'directory',
  'car',
  'oven',
  'lostfound',
]);

export function roomTiles(ri: number): number[] {
  const r = LAYOUT.rooms[ri];
  const out: number[] = [];
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (LAYOUT.roomAt[idx(x, y)] === ri) out.push(idx(x, y));
  return out;
}

export function nearestWalkableInRoom(ri: number, x: number, y: number): { x: number; y: number } {
  let best = { x, y };
  let bd = Infinity;
  for (const i of roomTiles(ri)) {
    if (!mallWalkable(i)) continue;
    const tx = i % W;
    const ty = Math.floor(i / W);
    const dd = Math.hypot(tx - x, ty - y);
    if (dd < bd) {
      bd = dd;
      best = { x: tx, y: ty };
    }
  }
  return best;
}
