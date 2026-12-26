import { BUILD } from '../defs';
import { C_AC, LAYOUT, W, idx, inBounds } from '../layout';
import type { GameState, Inspection, Placed } from '../state';
import { ACCESS_STAFF, findPath, getDerived, markDirty, nearestWalkableInRoom } from '../world';
import { INSPECTORS } from './types';

export function inActiveInspection(s: GameState, x: number, y: number): boolean {
  return s.inspections.some((ins) => isInspecting(ins) && (inZone(ins, x, y) || searchTiles(s, ins).visible.has(idx(x, y))));
}

export function inZone(ins: Inspection, x: number, y: number): boolean {
  return Math.max(Math.abs(x - ins.x), Math.abs(y - ins.y)) <= ins.radius;
}

export const isInspecting = (ins: Inspection) => ins.state === 'walking' || ins.state === 'climbing';
export const activeDale = (s: GameState) => s.inspections.find((i) => i.kind === 'complaint' && isInspecting(i));
export const SEARCH_MINUTES = 50;
export const beamAngle = (ins: Inspection, remaining: number) => (ins.facing ?? 0) + (0.5 - remaining / SEARCH_MINUTES) * Math.PI / 2;

export function inBeam(ins: Inspection, tile: Tile, remaining: number) {
  return (tile.x === ins.x && tile.y === ins.y) || Math.cos(bearing(ins, tile) - beamAngle(ins, remaining)) > 0.97;
}

type Tile = { x: number; y: number };
export const distance = (from: Tile, to: Tile) => Math.hypot(to.x - from.x, to.y - from.y);
export const bearing = (from: Tile, to: Tile) => Math.atan2(to.y - from.y, to.x - from.x);

export const westDoor = idx(10, 1);
export const eastDoor = idx(33, 1);

// A food counter may have only one walkable tile. The second officer can
// set up just outside it, still inside the advertised search area.
export function secondLadder(s: GameState, ins: Inspection) {
  const first = nearestWalkableInRoom(ins.room, ins.x, ins.y);
  const reachable = (sameRoom: boolean) =>
    findPath(s, eastDoor, (i) => {
      const room = LAYOUT.roomAt[i];
      if (sameRoom ? room !== ins.room : !LAYOUT.rooms[room]?.ceiling) return false;
      const point = { x: i % W, y: Math.floor(i / W) };
      return inZone(ins, point.x, point.y) && distance(point, ins) >= 2 && distance(point, first) >= 2;
    }, ACCESS_STAFF);
  const goal = (reachable(true) ?? reachable(false))?.at(-1);
  if (goal !== undefined) return { x: goal % W, y: Math.floor(goal / W), npcId: -1 };
}

export function setLightsOut(s: GameState, ins: Inspection, off: boolean) {
  if (ins.kind !== 'complaint' || ins.state === 'done') return;
  ins.lightsOut = off;
  if (off) ins.exposure = {};
  if (isInspecting(ins)) markDirty(s);
}

// Dale checks the ladder tile and a 90-degree arc. Trace in tile space so
// the board, forecast and actual search all agree about cover.
function localTiles(s: GameState, ins: Inspection) {
  const visible = new Set<number>();
  const d = getDerived(s);
  const r = ins.lightsOut ? Math.min(1, ins.radius) : ins.radius;
  for (let dy = -r; dy <= r; dy++) {
    tile: for (let dx = -r; dx <= r; dx++) {
      const x = ins.x + dx, y = ins.y + dy;
      if (!inBounds(x, y)) continue;
      if (INSPECTORS[ins.kind].search === 'beam' && (dx || dy)) {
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

interface Search {
  visible: Set<number>;
  trails: number[][];
  priority?: Placed;
}

const tileOf = (p: Tile) => idx(p.x, p.y);

// The allocator caps draw at capacity. A full splice is as hot as a circuit can get.
function traceWiring(s: GameState, ins: Inspection, search: Search, fullOnly: boolean) {
  const { powerSource } = getDerived(s);
  const loads = s.objects.filter((o) => search.visible.has(tileOf(o)) && powerSource.has(o.id))
    .sort((a, b) => BUILD[b.type].power! - BUILD[a.type].power! || distance(ins, a) - distance(ins, b));
  const traced = new Set<number>();
  for (const load of loads) {
    const source = powerSource.get(load.id)!;
    if (source.type !== 'splice' || traced.has(source.id)) continue;
    if (fullOnly && source.supplyLoad < BUILD.splice.supply!) continue;
    search.visible.add(tileOf(source));
    search.trails.push([tileOf(load), tileOf(source)]);
    if (!fullOnly) {
      search.priority = source;
      return;
    }
    traced.add(source.id);
  }
}

function followScent(s: GameState, search: Search) {
  const maxSteps = 3;
  let peak = -1;
  for (const i of search.visible) {
    if (s.smell[i] > 0 && (peak < 0 || s.smell[i] > s.smell[peak])) peak = i;
  }
  if (peak < 0) return;
  const trail = [peak];
  for (let step = 0; step < maxSteps; step++) {
    const x = peak % W, y = Math.floor(peak / W);
    let next = peak;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      if (!inBounds(x + dx, y + dy)) continue;
      const i = idx(x + dx, y + dy);
      if (s.smell[i] > s.smell[next]) next = i;
    }
    if (next === peak) break;
    peak = next;
    trail.push(peak);
    search.visible.add(peak);
  }
  if (trail.length > 1) search.trails.push(trail);
}

export function searchTiles(s: GameState, ins: Inspection): Search {
  const search: Search = { visible: localTiles(s, ins), trails: [] };
  const method = INSPECTORS[ins.kind].search;
  if (method === 'wiring' || method === 'hazards') traceWiring(s, ins, search, method === 'hazards');
  if (method === 'scent') followScent(s, search);
  return search;
}
