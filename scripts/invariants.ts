import { BUILD, JOB } from '../src/game/defs';
import { idx, inBounds, N } from '../src/game/layout';
import type { GameState } from '../src/game/state';

// Check committed state directly. Reading derived data here would allocate power and could mask a bug.
export function assertInvariants(s: GameState) {
  function fail(message: string): never {
    throw new Error(`Seed ${s.seed}, minute ${s.time}: ${message}`);
  }
  function range(key: string, value: number, max = Infinity) {
    if (!Number.isFinite(value) || value < 0 || value > max) fail(`${key} = ${value}`);
  }
  for (const key of ['cash', 'food', 'parts', 'goods', 'totalEarned'] as const) range(key, s[key]);
  range('suspicion', s.suspicion, 100);
  const occupied = new Set<number>();
  const haulers = new Set<number>();
  const objects = new Set<number>();
  function reserve(id: number, x: number, y: number, floor: boolean) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || !inBounds(x, y)) fail(`object ${id} outside map at ${x},${y}`);
    const tile = idx(x, y) + (floor ? 0 : N);
    if (occupied.has(tile)) fail(`object ${id} overlaps another placement at ${x},${y}`);
    occupied.add(tile);
  }
  for (const o of s.objects) {
    if (objects.has(o.id)) fail(`duplicate object ${o.id}`);
    objects.add(o.id);
    reserve(o.id, o.x, o.y, !!BUILD[o.type].floor);
    if (!o.haul) continue;
    const { bat, x, y, fee } = o.haul;
    reserve(o.id, x, y, false);
    range(`haul ${o.id} fee`, fee);
    if (haulers.has(bat) || !s.crew.some((c) => c.id === bat && c.state === 'hauling')) fail(`invalid hauler ${bat} for object ${o.id}`);
    haulers.add(bat);
  }
  const stations = new Set<number>();
  for (const c of s.crew) {
    range(`${c.name} (${c.id}) energy`, c.energy, 100);
    if (c.state === 'hauling' && !haulers.has(c.id)) fail(`Bat ${c.id} hauling without an object`);
    if (c.state !== 'working') continue;
    const home = JOB[c.activeJob].home;
    if (!home) continue;
    const station = s.objects.find((o) => o.id === c.useObj);
    if (!station || !home.includes(station.type) || stations.has(c.useObj))
      fail(`invalid workstation ${c.useObj} for Bat ${c.id} on ${c.activeJob}`);
    stations.add(c.useObj);
  }
}
