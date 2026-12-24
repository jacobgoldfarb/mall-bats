import { lastHome, mailedParcel, tiptoeing } from './encounters';
import { storefront } from './storefronts';
import { inActiveInspection, activeDale, forecastInspection } from './inspect';
import { orderDay, scheduledJob, setAssignment } from './orders';
import { BUILD, RAID_BONUS, fastRaid, COSTUMES, JOB, LOT, NOOK_SLEEP_SPEED, NOOK_TINKER_SPEED, isHomeJob, isTipJob,
  type JobId } from './defs';
import { E_OPEN, LAYOUT, N, W, edgeBetween, idx, popupFixtures } from './layout';
import { remember, addMood, moodRestMult, moodSalesMult, stat, workMult } from './needs';
import { earn, levelOf, log, moment, pa, pressure, rand, raiseSuspicion, sfx, transmit, unlock } from './ops';
import type { Carry, Crew, GameState, Mover, Npc, Placed } from './state';
import { dayOf, phaseAt, seasonFactor, hourCurve, minuteOfDay, md } from './time';
import { ACCESS_CREW, ACCESS_HOME, originalStoreOpen, besideTiles, blocksWalking, cameraWatching, crewDanger, findPath, getDerived,
  lineOfSight, mallWalkable, markDirty, nodeOf, roomTiles, smoothCeilingPath } from './world';

export { makeLook, makeCandidate, addCrew, bedCapacity } from './recruit';

export const has = (c: Crew, t: string) => c.traits.includes(t as never);

export const costumeOf = (c: Crew) => (c.costume ? COSTUMES[c.costume.id] : null);

export function crewSpeed(c: Crew): number {
  return 0.34 * (has(c, 'quick') ? 1.25 : 1) * (c.energy < 15 ? 0.75 : 1);
}

export function moveAgent(a: Mover, speed: number, dt: number): boolean {
  let remaining = dt;
  a.moving = false;
  if (a.climb > 0) {
    a.climb = Math.max(0, a.climb - remaining);
    return false;
  }
  while (remaining > 0 && a.pathI < a.path.length) {
    const node = a.path[a.pathI];
    const layer = node >= N ? 1 : 0;
    const i = node % N;
    const tx = (i % W) + 0.5;
    const ty = Math.floor(i / W) + 0.5;
    if (layer !== a.layer) {
      a.layer = layer as 0 | 1;
      a.x = tx;
      a.y = ty;
      a.pathI++;
      a.climb = 3;
      return false;
    }
    const dx = tx - a.x;
    const dy = ty - a.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * remaining;
    a.moving = true;
    if (dist > 0.001) a.facing = Math.atan2(dy, dx);
    if (step >= dist) {
      a.x = tx;
      a.y = ty;
      remaining -= dist / speed;
      a.pathI++;
    } else {
      a.x += (dx / dist) * step;
      a.y += (dy / dist) * step;
      remaining = 0;
    }
  }
  return a.pathI >= a.path.length;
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

export function shiftNow(s: GameState): 'day' | 'night' | null {
  const p = phaseAt(s.time);
  return p === 'open' ? 'day' : p === 'night' ? 'night' : null;
}

export function shiftKey(s: GameState) {
  const shift = shiftNow(s);
  return `${dayOf(shift === 'day' ? s.time : s.time - 360)}:${shift}`;
}

export function assignedJob(s: GameState, c: Crew): JobId {
  const sh = shiftNow(s);
  if (!sh) return 'rest';
  if (sh === 'day' && c.dayOrder?.day !== dayOf(s.time)) return c.dayJob;
  return scheduledJob(s, c, sh);
}

export const TOO_TIRED = 'Too tired to work';
const TIRED_ENERGY = 10;
export const MAX_PER_SPOT = 2;

export function jobUnavailable(s: GameState, c: Crew, job: JobId): string | null {
  if (c.energy < TIRED_ENERGY) return TOO_TIRED;
  if (!isHomeJob(job) && c.waitUntil > s.time) return 'Lying low after being spotted';
  if ((c.jobCooldown[job] ?? 0) > s.time) return "Can't get there right now";
  return jobBlocked(s, c, job);
}

// Stage the runner at the rope while the other Bat gets to Electrical.
// Keep jobBlocked strict so a live sensor can never pay out.
function waitingForCut(s: GameState, c: Crew) {
  return c.layer === 1 && s.score?.id === 'zalez' && s.pools.zalez > 0 && originalStoreOpen(s, LAYOUT.roomIndex.zalez)
    && !(s.flags.blackoutUntil > s.time)
    && s.crew.some((other) => other.state !== 'away' && other.calledOff !== shiftKey(s) && scheduledJob(s, other, 'night') === 'breakers')
    && s.objects.find((o) => o.type === 'rope' && LAYOUT.roomAt[idx(o.x, o.y)] === LAYOUT.roomIndex.zalez);
}

export function planJob(s: GameState, c: Crew): JobId {
  const job = assignedJob(s, c);
  if (c.calledOff === shiftKey(s) || job === 'rest') return 'rest';
  if (job === 'zalez' && waitingForCut(s, c) && c.energy >= TIRED_ENERGY && c.waitUntil <= s.time
    && (c.jobCooldown.zalez ?? 0) <= s.time) return job;
  if (jobUnavailable(s, c, job)) return 'rest';
  return job;
}

export function currentJob(s: GameState, c: Crew): JobId {
  const committed = (c.state === 'toWork' || c.state === 'working') && c.calledOff !== shiftKey(s) && c.activeJob === assignedJob(s, c);
  return committed ? c.activeJob : planJob(s, c);
}

const othersOn = (s: GameState, c: Crew, job: JobId) =>
  s.crew.filter((o) => o !== c && o.activeJob === job && (o.state === 'working' || o.state === 'toWork')).length;

export const onlyToday = (s: GameState, job: JobId) => {
  const only = JOB[job].only;
  if (!only) return true;
  const [m, d] = md(dayOf(s.time));
  return m === only[0] && d === only[1];
};

const RIGGABLE_KWH = 0.5;

function homeObjectReady(s: GameState, job: JobId, o: Placed): boolean {
  if (job === 'rig') return o.tapRoom >= 0 && s.rooms[o.tapRoom].power > RIGGABLE_KWH;
  return true;
}

function homeObjects(s: GameState, c: Crew, job: JobId): Placed[] {
  const types = JOB[job].home!;
  const open = s.objects.filter((o) =>
    types.includes(o.type) && o.powered && homeObjectReady(s, job, o)
    && !s.crew.some((x) => x !== c && x.useObj === o.id && x.state === 'working')
  );
  if (job === 'rig' && open.length > 1) {
    open.sort((a, b) =>
      s.rooms[b.tapRoom].power / LAYOUT.rooms[b.tapRoom].powerCap - s.rooms[a.tapRoom].power / LAYOUT.rooms[a.tapRoom].powerCap
    );
    return [open[0]];
  }
  return open;
}

function homeBlocked(s: GameState, c: Crew, job: JobId): string | null {
  const types = JOB[job].home!;
  const name = BUILD[types[0]].name;
  const built = s.objects.filter((o) => types.includes(o.type));
  if (!built.length) return `Needs a ${name}`;
  if (!built.some((o) => o.powered)) return `The ${name} has no power`;
  if (job === 'rig' && !built.some((o) => o.powered && homeObjectReady(s, job, o))) return 'The meters already read low';
  if (!homeObjects(s, c, job).length) return `Every ${name} is in use`;
  return null;
}

export type Stock = 'parts' | 'goods' | 'food';

export function freeSpace(s: GameState, key: Stock): number {
  const cap = getDerived(s)[`${key}Cap`];
  const incoming = s.crew.reduce((sum, c) => sum + c.carrying[key], 0);
  return Math.max(0, cap - s[key] - incoming);
}

export function jobBlocked(s: GameState, c: Crew, job: JobId): string | null {
  const def = JOB[job];
  if (isTipJob(job)) {
    if (!s.score || !originalStoreOpen(s, s.score.room) || orderDay(s, job) === null) return 'No score tonight';
    if (othersOn(s, c, job) >= s.score.usesLeft) return 'Last haul claimed';
  } else if (levelOf(s) < def.level) return `Unlocks at Level ${def.level}`;
  if (!onlyToday(s, job)) return 'Only on Black Friday';
  if (def.spot && othersOn(s, c, job) >= MAX_PER_SPOT) return 'Two Bats are already on it';
  if (def.home) {
    const why = homeBlocked(s, c, job);
    if (why) return why;
  }
  const closed = (id: string) => !originalStoreOpen(s, LAYOUT.roomIndex[id]);
  switch (job) {
    case 'samples':
      if (!freeSpace(s, 'food')) return 'Food storage full';
      break;
    case 'pallets':
      if (!freeSpace(s, 'parts')) return 'Parts storage full';
      break;
    case 'dumpster':
      if (!freeSpace(s, 'food') && !freeSpace(s, 'parts')) return 'Food and parts full';
      break;
    case 'stockroom':
      if (!freeSpace(s, 'goods')) return 'Goods storage full';
      break;
    case 'kiosk':
      if (!s.business.kiosk) return 'Lease the kiosk first (Work tab)';
      if (s.goods < 1) return 'No goods to sell';
      break;
    case 'popup': {
      if (s.business.popupRoom < 0) return 'Open a pop-up first (Work tab)';
      if (s.goods < 1) return 'Out of Goods · Tinker or raid the stockroom';
      break;
    }
    case 'returns':
      if (s.goods < 1) return 'No goods to return';
      break;
    case 'tinker':
      if (s.parts < 2 * LOT) return `Needs ${2 * LOT} parts`;
      if (freeSpace(s, 'goods') < LOT) return `Needs room for ${LOT} goods`;
      break;
    case 'listings':
      if ((s.flags.blackoutUntil ?? 0) > s.time) return 'Mall phone lines down during blackout';
      if (s.goods < 1) return 'No goods to sell';
      break;
    case 'gary':
      if (s.gary.recruited) return 'Gary is one of us now';
      if (s.gary.insider) return "Gary's already on your side";
      if (s.food < 2) return 'Needs 2 food';
      if (s.flags.garyGiftDay === nightKey(s)) return 'Already left a gift tonight';
      break;
    case 'radiohut':
      if (closed('radiohut')) return 'The Source has closed';
      if (!freeSpace(s, 'parts')) return 'Parts storage full';
      break;
    case 'arcade':
      if (closed('funzone')) return 'Galaxy has closed';
      break;
    case 'boundaries':
      if (closed('boundaries')) return 'Coles has closed';
      break;
    case 'zalez':
      if (closed('zalez')) return 'Charm has closed';
      if ((s.pools.zalez ?? 0) <= 0) return 'Already cleaned out';
      if (!s.objects.some((o) => o.type === 'rope' && LAYOUT.roomAt[idx(o.x, o.y)] === LAYOUT.roomIndex['zalez']))
        return 'Needs a Rope Drop into Charm';
      if ((s.flags.blackoutUntil ?? 0) <= s.time) return 'Motion sensors live';
      break;
    case 'breakers':
      if ((s.flags.blackoutUntil ?? 0) > s.time) return 'Power is already out';
      break;
    case 'score':
      if (s.score?.needsRope && !s.gary.recruited
        && !s.objects.some((o) => o.type === 'rope' && LAYOUT.roomAt[idx(o.x, o.y)] === s.score!.room))
        return `Needs a Rope Drop into ${LAYOUT.rooms[s.score.room].name}`;
      break;
  }
  const pool = POOL_OF[job];
  if (pool && (s.pools[pool] ?? 0) <= 0) return 'Picked clean';
  return null;
}

export const POOL_OF: Partial<Record<JobId, string>> = {
  fountain: 'fountain',
  dumpster: 'dumpster',
  vending: 'vending',
  arcade: 'arcade',
  radiohut: 'radiohut',
  pallets: 'pallets',
  lostfound: 'lostfound',
  samples: 'samples',
  stockroom: 'stockroom',
};

const nightKey = (s: GameState) => dayOf(s.time - 360);

function faceObject(c: Crew, o: Placed) {
  c.facing = Math.atan2(o.y + 0.5 - c.y, o.x + 0.5 - c.x);
}

export function useSpots(s: GameState, o: Placed): number[] {
  return BUILD[o.type].seat ? [nodeOf(1, o.x, o.y)] : besideTiles(s, o);
}

function claimedSpots(s: GameState, c: Crew, job: JobId) {
  return new Set(
    s.crew.filter((o) => o !== c && o.activeJob === job && (o.state === 'working' || o.state === 'toWork')).map((o) => o.goal),
  );
}

export function jobTarget(s: GameState, c: Crew, job: JobId): number[] | null {
  const def = JOB[job];
  if (def.home) {
    const spots = homeObjects(s, c, job).flatMap((o) => besideTiles(s, o));
    return spots.length ? spots : null;
  }
  if (job === 'popup') {
    const room = s.business.popupRoom;
    const till = popupFixtures[room]?.[0];
    if (!till) return null;
    const taken = claimedSpots(s, c, job);
    // In Coles and Pet Palace the shelves box in an empty corner.
    const aisle = (i: number) => LAYOUT.roomAt[i] === room && mallWalkable(i);
    const spots = roomTiles(room).filter((i) =>
      mallWalkable(i) && !taken.has(i)
      && [i - 1, i + 1, i - W, i + W].some(aisle)
    );
    // Stand just off the end of the till, clear of both stock and the register.
    const distance = (i: number) => Math.hypot(i % W - till.x - till.w, Math.floor(i / W) - till.y);
    spots.sort((a, b) => distance(a) - distance(b));
    return spots.length ? [spots[0]] : null;
  }
  if (job === 'score') {
    if (!s.score) return null;
    return spreadOut(s, c, job, s.score.x, s.score.y);
  }
  const spot = LAYOUT.spots[def.spot!];
  return spreadOut(s, c, job, spot.x, spot.y);
}

function spreadOut(s: GameState, c: Crew, job: JobId, x: number, y: number): number[] {
  const taken = claimedSpots(s, c, job);
  const spot = nodeOf(0, x, y);
  if (!taken.has(spot)) return [spot];
  const around: number[] = [];
  for (const [tx, ty] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
    const tile = idx(tx, ty);
    if (edgeBetween(LAYOUT, x, y, tx, ty) !== E_OPEN || taken.has(tile)) continue;
    if (mallWalkable(tile) && LAYOUT.roomAt[tile] === LAYOUT.roomAt[spot]) around.push(tile);
  }
  return around.length ? around : [spot];
}

export function crowdNow(s: GameState): number {
  if (phaseAt(s.time) !== 'open') return 0;
  return seasonFactor(dayOf(s.time)) * hourCurve(minuteOfDay(s.time)) * (0.5 + 0.6 * s.mallHealth);
}

const resumeThoughts = new WeakMap<Crew, string>();

function setThought(c: Crew, t: string) {
  resumeThoughts.delete(c);
  c.thought = t;
}

function waitThought(c: Crew, t: string) {
  if (!resumeThoughts.has(c)) resumeThoughts.set(c, c.thought);
  c.thought = t;
}

function resumeThought(c: Crew) {
  const t = resumeThoughts.get(c);
  if (t === undefined) return;
  c.thought = t;
  resumeThoughts.delete(c);
}

const HAUL_KINDS = ['cash', 'food', 'parts', 'goods'] as const;

function bankCash(s: GameState, c: Crew, amount: number, job: JobId): number {
  const got = Math.max(0, Math.round(amount));
  if (!got) return 0;
  earn(s, got);
  c.earned += got;
  if (JOB[job].shift === 'night' && !isHomeJob(job)) {
    if (!s.flags.firstHaul) {
      s.flags.firstPay = got;
      s.flags.firstPayBat = c.id;
    }
    s.flags.firstHaul = 1;
    unlock(s, 'FIRST_NIGHT');
  }
  return got;
}

const LEVEL_UP_LINE: Record<'stealth' | 'charm' | 'handy', (name: string, n: number) => string> = {
  stealth: (name, n) => `${name} knows every blind spot on the concourse now. Stealth ${n}.`,
  charm: (name, n) => `${name} could talk a refund out of a brick wall now. Charm ${n}.`,
  handy: (name, n) => `${name} can fix half this mall with a butter knife now. Handy ${n}.`,
};

function gainXp(s: GameState, c: Crew, st: 'stealth' | 'charm' | 'handy', minutes: number) {
  c.xp ??= { stealth: 0, charm: 0, handy: 0 };
  if (c[st] >= 5) return;
  c.xp[st] += minutes;
  const need = 450 + c[st] * 250;
  if (c.xp[st] >= need) {
    c.xp[st] -= need;
    c[st] = Math.min(5, c[st] + 1);
    log(s, LEVEL_UP_LINE[st](c.name, c[st]), 'good', { x: Math.floor(c.x), y: Math.floor(c.y), layer: c.layer });
    c.bubble = { text: `+1 ${st}`, until: s.time + 12, tone: 'happy' };
    sfx('levelup');
  }
}

function haulBubble(s: GameState, c: Crew, before: Carry, cashGained = 0) {
  if ((c.bubble?.until ?? 0) > s.time + 7) return;
  const parts: string[] = [];
  if (cashGained > 0) parts.push(`+$${cashGained}`);
  for (const k of HAUL_KINDS) {
    const diff = c.carrying[k] - before[k];
    if (diff > 0) parts.push(k === 'cash' ? `+$${diff}` : `+${diff} ${k}`);
  }
  if (parts.length) c.bubble = { text: parts.join(' '), until: s.time + 8, tone: 'happy' };
}

const pitches = ['It worked yesterday.', 'We have the cord!', 'We can wrap it.', 'Still in the box!', 'For your dad?'];

function pitchPopup(s: GameState, c: Crew) {
  if ((c.bubble?.until ?? 0) > s.time) return;
  const buyer = s.npcs.find((n) =>
    n.kind === 'shopper' && n.layer === 0
    && LAYOUT.roomAt[idx(Math.floor(n.x), Math.floor(n.y))] === s.business.popupRoom && Math.hypot(n.x - c.x, n.y - c.y) < 3
  );
  if (!buyer) return;
  c.facing = Math.atan2(buyer.y - c.y, buyer.x - c.x);
  c.bubble = { text: pitches[(buyer.id + c.id + dayOf(s.time)) % pitches.length], until: s.time + 7 };
}

function faceNearbyFixture(c: Crew) {
  let best: { x: number; y: number } | null = null;
  let bestD = 2.6;
  for (const f of LAYOUT.fixtures) {
    const fx = f.x + f.w / 2;
    const fy = f.y + f.d / 2;
    const d = Math.hypot(Math.max(0, Math.abs(fx - c.x) - f.w / 2), Math.max(0, Math.abs(fy - c.y) - f.d / 2));
    if (d < bestD) {
      bestD = d;
      best = { x: fx, y: fy };
    }
  }
  if (best) c.facing = Math.atan2(best.y - c.y, best.x - c.x);
}

function deposit(s: GameState, c: Crew) {
  const d = getDerived(s);
  const k = c.carrying;
  if (!k.cash && !k.food && !k.parts && !k.goods) return;
  const parts: string[] = [];
  if (k.cash) {
    earn(s, k.cash);
    c.earned += k.cash;
    parts.push(`$${k.cash.toFixed(0)}`);
  }
  const room = (cur: number, cap: number, add: number) => Math.max(0, Math.min(add, cap - cur));
  const food = room(s.food, d.foodCap, k.food);
  const partsIn = room(s.parts, d.partsCap, k.parts);
  const goods = room(s.goods, d.goodsCap, k.goods);
  s.food += food;
  s.parts += partsIn;
  s.goods += goods;
  if (k.food) parts.push(`${k.food} food`);
  if (k.parts) parts.push(`${k.parts} parts`);
  if (k.goods) parts.push(`${k.goods} goods`);
  const lost = k.food - food + (k.parts - partsIn) + (k.goods - goods);
  log(s, `${c.name} brought home ${parts.join(', ')}${lost ? ` (${lost} wasted: stash full)` : ''}.`, 'good', { x: Math.floor(c.x),
    y: Math.floor(c.y), layer: 1 });
  sfx(k.cash ? 'cash' : 'coin');
  c.carrying = { cash: 0, food: 0, parts: 0, goods: 0 };
}

export function saleTerms(s: GameState, c: Crew, job: 'kiosk' | 'popup', crowd: number) {
  const [m, d] = md(dayOf(s.time));
  const bf = m === 11 && d === 26;
  const popup = job === 'popup';
  const bonus = popup && s.business.popupRoom >= 0 ? storefront(s.business.popupRoom).salesBonus : 0;
  const chance = (popup ? 0.45 : 0.3) + stat(s, c, 'charm') * 0.08;
  return {
    chance: Math.min(0.95, chance * Math.min(1.5, crowd) * (has(c, 'salesman') ? 1.5 : 1)),
    attempts: (popup ? (m === 12 ? 3 : 2) : 1) * (bf ? 2 : 1),
    low: popup ? 62 : 42,
    high: popup ? 88 : 62,
    multiplier: moodSalesMult(s) * (bf ? 1.3 : 1) * (1 + bonus / 100),
  };
}

// The board and the simulation share the same skill effects. Keep a useful
// baseline for rookies and cap gains through the existing daily stock pools.
export function jobSkill(s: GameState, c: Crew, job: JobId) {
  const key = job === 'score' && s.score ? s.score.stat : JOB[job].stat;
  const rank = stat(s, c, key);
  return {
    key,
    rank,
    samples: 3 + Math.ceil(rank / 2),
    salvage: 0.2 + rank * 0.08,
    jiggle: rank - 2,
    pallets: rank - 2,
    reading: 9 + rank,
    refund: 0.86 + rank * 0.05,
    blackout: 150 + 10 * rank,
  };
}

export const LOST_FOUND = { goods: 5, parts: 10, minCash: 20, maxCash: 90 };
export const charmValue = (s: GameState, c: Crew) => 1600 + stat(s, c, 'stealth') * 250;

function doCycle(s: GameState, c: Crew, job: JobId): { more: boolean; cash: number } {
  const k = c.carrying;
  const take = (pool: string, want: number) => {
    const got = Math.min(s.pools[pool] ?? 0, want);
    s.pools[pool] = (s.pools[pool] ?? 0) - got;
    return got;
  };
  const pack = (key: Stock, amount: number) => {
    k[key] += Math.min(freeSpace(s, key), amount);
  };
  const stealthy = 1.3 - stat(s, c, 'stealth') * 0.15;
  const shrinkage = (roomId: string, amt: number) =>
    raiseSuspicion(s, amt * stealthy, `${LAYOUT.rooms[LAYOUT.roomIndex[roomId]].name} reported missing stock`);
  const crowd = crowdNow(s);
  const [m, d] = md(dayOf(s.time));
  const boxingDay = m === 12 && d === 26;
  const salesMult = moodSalesMult(s);
  const skill = jobSkill(s, c, job);
  gainXp(s, c, skill.key, JOB[job].cycle);
  let banked = 0;
  const bank = (amt: number) => {
    const g = bankCash(s, c, amt, job);
    banked += g;
    return g;
  };
  switch (job) {
    case 'fountain': {
      const raw = take('fountain', (2.5 + stat(s, c, 'handy') * 1.2) * rand.range(0.7, 1.3));
      const got = bank(raw);
      s.stats.fountainCash += got;
      if (s.time >= s.flags.pretzelWheel + 2 * 1440) {
        delete s.flags.pretzelWheel;
        log(s, `${c.name} fished a wheel out of the fountain. It still had pretzel salt in the spokes.`, 'info', { ...LAYOUT.spots.fountain,
          layer: 0 });
      }
      if (s.stats.fountainCash >= 100) unlock(s, 'WISHING_WELL');
      if (got) c.bubble = { text: `+$${got}`, until: s.time + 8, tone: 'happy' };
      sfx('coin');
      return { more: raw > 0, cash: banked };
    }
    case 'dumpster': {
      const got = take('dumpster', rand.int(2, 4));
      pack('food', got);
      if (rand.chance(skill.salvage)) pack('parts', 5);
      return { more: got > 0, cash: 0 };
    }
    case 'vending': {
      pack('food', take('vending', 2));
      bank(rand.int(3, 6) + skill.jiggle);
      return { more: (s.pools.vending ?? 0) > 0, cash: banked };
    }
    case 'arcade': {
      const raw = take('arcade', (4 + stat(s, c, 'handy') * 2.2) * rand.range(0.8, 1.2));
      const got = bank(raw);
      shrinkage('funzone', 0.1);
      if (got) c.bubble = { text: `+$${got}`, until: s.time + 8, tone: 'happy' };
      sfx('coin');
      return { more: raw > 0, cash: banked };
    }
    case 'radiohut': {
      const got = take('radiohut', Math.min(freeSpace(s, 'parts'), stat(s, c, 'stealth') >= 4 ? 15 : 10));
      pack('parts', got);
      if (got && freeSpace(s, 'goods') >= 5 && rand.chance(0.2)) pack('goods', 5);
      shrinkage('radiohut', 0.036 * got);
      return { more: got > 0, cash: 0 };
    }
    case 'pallets': {
      k.parts += take('pallets', Math.min(freeSpace(s, 'parts'), rand.int(5, 10) + skill.pallets));
      return { more: (s.pools.pallets ?? 0) > 0, cash: 0 };
    }
    case 'stockroom': {
      const got = take('stockroom', Math.min(2, freeSpace(s, 'goods')));
      pack('goods', got);
      if (got) {
        const reason = 'Stockroom counts are off';
        if (!s.tally.suspicion[reason]) transmit(s, 'security', 'Stockroom count came up short. Give the loading dock another pass.');
        raiseSuspicion(s, 0.16 * got * stealthy, reason);
      }
      return { more: (s.pools.stockroom ?? 0) > 0, cash: 0 };
    }
    case 'lostfound': {
      take('lostfound', 1);
      const r = rand.next();
      if (r < 0.4) pack('goods', LOST_FOUND.goods);
      else if (r < 0.7) {
        bank(rand.int(LOST_FOUND.minCash, LOST_FOUND.maxCash));
        sfx('cash');
      } else if (r < 0.85) pack('parts', LOST_FOUND.parts);
      raiseSuspicion(s, 0.55 * stealthy, 'Lost & Found items missing');
      return { more: (s.pools.lostfound ?? 0) > 0, cash: banked };
    }
    case 'gary': {
      if (s.food < 2) return { more: false, cash: 0 };
      s.food -= 2;
      s.gary.affinity = Math.min(100, s.gary.affinity + 6 + stat(s, c, 'charm') * 2);
      s.flags.garyGiftDay = nightKey(s);
      log(s, `${c.name} left a sleeve of NY Fries outside the Security Office. Gary's goodwill: ${s.gary.affinity.toFixed(0)}/100.`,
        'good');
      return { more: false, cash: 0 };
    }
    case 'busk': {
      const got = bank(
        (1 + stat(s, c, 'charm')) * Math.min(1.6, crowd) * (has(c, 'performer') ? 1.6 : 1) * (costumeOf(c)?.busk ?? 1) * salesMult
          * rand.range(0.6, 1.4),
      );
      if (got) c.bubble = { text: `+$${got}`, until: s.time + 8, tone: 'happy' };
      return { more: true, cash: banked };
    }
    case 'samples': {
      const got = take('samples', Math.min(freeSpace(s, 'food'), skill.samples));
      pack('food', got);
      return { more: got > 0, cash: 0 };
    }
    case 'boundaries': {
      addMood(s, skill.reading);
      c.heat = Math.max(0, c.heat - skill.rank);
      gainXp(s, c, rand.pick(['stealth', 'charm', 'handy']), 45);
      return { more: true, cash: 0 };
    }
    case 'returns': {
      if (s.goods < 1) return { more: false, cash: 0 };
      const lot = Math.min(LOT, s.goods);
      s.goods -= lot;
      const pro = has(c, 'returnspro');
      const got = bank(rand.range(50, 80) * skill.refund * (lot / LOT) * (pro ? 1.4 : 1) * (boxingDay ? 1.8 : 1));
      heatTick(s, c, pro ? 4 : 8, 1);
      if (c.state === 'away') return { more: false, cash: banked };
      c.bubble = { text: `+$${got}`, until: s.time + 8, tone: 'happy' };
      sfx('cash');
      return { more: s.goods > 0, cash: banked };
    }
    case 'kiosk':
    case 'popup': {
      const { chance, attempts, low, high, multiplier } = saleTerms(s, c, job, crowd);
      if (s.goods < 1) return { more: false, cash: 0 };
      for (let i = 0; i < attempts && s.goods > 0; i++) {
        if (rand.chance(chance)) {
          const lot = Math.min(LOT, s.goods);
          s.goods -= lot;
          const price = bank(rand.range(low, high) * (lot / LOT) * multiplier);
          c.bubble = { text: `SOLD $${price}`, until: s.time + 8, tone: 'happy' };
          sfx('cash');
        }
      }
      c.heat = Math.max(0, c.heat - 3);
      if (job === 'popup' && !banked) pitchPopup(s, c);
      return { more: s.goods > 0, cash: banked };
    }
    case 'tinker': {
      if (s.parts < 2 * LOT || freeSpace(s, 'goods') < LOT) return { more: false, cash: 0 };
      s.parts -= 2 * LOT;
      s.goods += LOT;
      s.stats.goodsCrafted += LOT;
      c.bubble = { text: `+${LOT} goods`, until: s.time + 8, tone: 'happy' };
      return { more: s.parts >= 2 * LOT && freeSpace(s, 'goods') >= LOT, cash: 0 };
    }
    case 'rig': {
      const splice = s.objects.find((o) => o.id === c.useObj);
      if (!splice || splice.tapRoom < 0) return { more: false, cash: 0 };
      const rs = s.rooms[splice.tapRoom];
      rs.power = Math.max(0, rs.power - (2.5 + stat(s, c, 'handy') * 0.7));
      c.bubble = { text: 'meter ↓', until: s.time + 8, tone: 'happy' };
      return { more: rs.power > RIGGABLE_KWH, cash: 0 };
    }
    case 'listings': {
      if (s.goods < 1 || (s.flags.blackoutUntil ?? 0) > s.time) return { more: false, cash: 0 };
      const lot = Math.min(LOT, s.goods);
      s.goods -= lot;
      const got = bank(rand.range(36, 58) * (lot / LOT) * (1.05 + stat(s, c, 'charm') * 0.12) * salesMult);
      s.stats.ebaySold += lot;
      mailedParcel(s);
      if (s.stats.ebaySold >= 50) unlock(s, 'POWERSELLER');
      c.bubble = { text: `+$${got}`, until: s.time + 8, tone: 'happy' };
      sfx('cash');
      return { more: s.goods > 0, cash: banked };
    }
    case 'doorbuster': {
      const got = bank((3 + stat(s, c, 'charm') * 2) * salesMult * rand.range(0.7, 1.3));
      c.bubble = { text: `+$${got}`, until: s.time + 8, tone: 'happy' };
      return { more: true, cash: banked };
    }
    case 'zalez': {
      if (!s.score || !take('zalez', 1)) return { more: false, cash: 0 };
      const got = bank(charmValue(s, c) * rand.range(0.9, 1.1));
      pack('goods', s.score.goods);
      s.score = null;
      s.flags.zalezHit = 1;
      remember(s, 'score', 'The Charm job', 12, 3);
      moment('heist', `${c.name} lifted $${got.toLocaleString()} in diamonds`, 'The case is empty. Time to go.');
      c.bubble = { text: `+$${got}`, until: s.time + 10, tone: 'happy' };
      log(s, `${c.name} emptied a display case at Charm Diamond Centres for $${got.toLocaleString()}. Now get out.`, 'good', {
        x: Math.floor(c.x),
        y: Math.floor(c.y),
        layer: 0,
      });
      sfx('cash');
      return { more: false, cash: banked };
    }
    case 'breakers': {
      // The outage is logged while the scanner is still live, as previewed.
      raiseSuspicion(s, 6, 'Security lost every camera at once');
      transmit(s, 'security', 'Control, I just lost every camera. Anybody in Electrical?');
      s.flags.blackoutUntil = s.time + skill.blackout;
      markDirty();
      moment('blackout', `${c.name} threw the breaker`, 'Cameras and sensors are off for ' + skill.blackout + ' minutes.');
      pa(s, 'Attention: power fault in the north wing. Security cameras and sensors are offline.');
      log(s, `${c.name} threw the main breaker in Electrical. Cameras and Charm's sensors are dark for ${skill.blackout} minutes.`, 'good',
        { x: 38, y: 1, layer: 0 });
      c.bubble = { text: 'LIGHTS OUT', until: s.time + 10, tone: 'happy' };
      sfx('alert');
      return { more: false, cash: 0 };
    }
    case 'score': {
      if (!s.score || s.score.usesLeft <= 0) return { more: false, cash: 0 };
      const sc = s.score;
      const mult = 0.85 + stat(s, c, sc.stat) * 0.08;
      const got = bank(sc.cash * mult);
      if (sc.goods) pack('goods', sc.goods);
      if (sc.parts) pack('parts', sc.parts);
      sc.usesLeft--;
      remember(s, 'score', sc.name, 7);
      raiseSuspicion(s, 1.5, sc.name);
      if (got) sfx('cash');
      if (sc.usesLeft <= 0) {
        log(s, `${c.name} cleaned out ${sc.name}.`, 'good', { x: sc.x, y: sc.y, layer: 0 });
        s.score = null;
      }
      return { more: !!s.score && s.score.usesLeft > 0, cash: banked };
    }
  }
  return { more: false, cash: 0 };
}

export function baseCycle(s: GameState, c: Crew, job: JobId): number {
  let len = JOB[job].cycle;
  if (job === 'tinker') {
    const station = s.objects.find((o) => o.id === c.useObj && o.type === 'workbench')
      ?? s.objects.find((o) => o.type === 'workbench' && o.powered && o.upgraded);
    len = len
      / (0.6 + stat(s, c, 'handy') * 0.2)
      / (has(c, 'gearhead') ? 1.5 : 1)
      / (getDerived(s).nookOf.get(c.useObj) === 'workshop' ? NOOK_TINKER_SPEED : 1)
      / (station?.upgraded ? 1.4 : 1);
  }
  if (JOB[job].shift === 'night' && s.gary.recruited) len *= 0.85;
  if (c.wishDone) len *= 0.9;
  return len / workMult(s);
}

function cycleLength(s: GameState, c: Crew, job: JobId): number {
  return baseCycle(s, c, job) * rand.range(0.85, 1.15);
}

let zoneState: GameState | null = null;

export function escapeGoals(n: number) {
  return n >= N && !(zoneState && inActiveInspection(zoneState, (n - N) % W, Math.floor((n - N) / W)));
}

export function sendCrewHome(s: GameState, c: Crew, thought = 'Heading home') {
  if (c.layer === 1) {
    c.state = 'idle';
    return;
  }
  zoneState = s;
  if (goTo(s, c, escapeGoals) || goTo(s, c, (n: number) => n >= N)) {
    c.state = 'toHome';
    setThought(c, thought);
  } else {
    c.state = 'idle';
  }
}

function pickBed(s: GameState, c: Crew): number | null {
  const d = getDerived(s);
  const taken = new Map<number, number>();
  for (const o of s.crew) if (o !== c && o.bedId >= 0) taken.set(o.bedId, (taken.get(o.bedId) ?? 0) + 1);
  if (c.bedId >= 0 && d.beds.some((b) => b.obj.id === c.bedId)) {
    const b = d.beds.find((b) => b.obj.id === c.bedId)!;
    return nodeOf(1, b.obj.x, b.obj.y);
  }
  for (const b of d.beds) {
    if ((taken.get(b.obj.id) ?? 0) < b.slots) {
      c.bedId = b.obj.id;
      return nodeOf(1, b.obj.x, b.obj.y);
    }
  }
  c.bedId = -1;
  return null;
}

const isObstacle = (d: ReturnType<typeof getDerived>, i: number) => {
  const o = d.objAt.get(i);
  return !!o && blocksWalking(o);
};

function randomDeck(s: GameState, near?: { x: number; y: number }): number | null {
  const d = getDerived(s);
  const tiles: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!s.deck[i] || isObstacle(d, i)) continue;
    if (near && Math.hypot((i % W) - near.x, Math.floor(i / W) - near.y) > 4) continue;
    tiles.push(i);
  }
  if (!tiles.length) return null;
  return N + rand.pick(tiles);
}

function decide(s: GameState, c: Crew) {
  const job = planJob(s, c);
  const canWork = job !== 'rest';
  const phase = phaseAt(s.time);

  if (c.layer === 0) {
    if (canWork) startWork(s, c, job);
    else {
      const assigned = assignedJob(s, c);
      const why = assigned !== 'rest' && jobUnavailable(s, c, assigned);
      sendCrewHome(s, c, why ? `Heading home. ${why}` : 'Heading home');
    }
    return;
  }
  if (c.energy > ERRAND_MIN_ENERGY && startErrand(s, c)) return;
  if (canWork) return startWork(s, c, job);
  if (assignedJob(s, c) !== 'rest' && c.calledOff !== shiftKey(s) && jobUnavailable(s, c, assignedJob(s, c)) === TOO_TIRED) {
    c.calledOff = shiftKey(s);
    const today = dayOf(s.time);
    if ((s.flags[`tired_${c.id}`] ?? -1) !== today) {
      log(s, `${c.name} is too tired to go out. They're sleeping this shift off.`, 'warn', { x: Math.floor(c.x), y: Math.floor(c.y),
        layer: 1 });
      s.flags[`tired_${c.id}`] = today;
    }
  }
  const sleepy = c.energy < 40 || (phase === 'night' && c.energy < 92) || (phase !== 'open' && c.energy < 70);
  if (sleepy) return startSleep(s, c);
  startLeisure(s, c);
  const assigned = assignedJob(s, c);
  const why = assigned !== 'rest' && jobUnavailable(s, c, assigned);
  if (why) setThought(c, `${JOB[assigned].name}: ${why.toLowerCase()}`);
}

const ERRAND_MIN_ENERGY = 15;
const ERRAND_MINUTES = 6;

const onErrand = (c: Crew) => c.state === 'toErrand' || c.state === 'errand';

export const pendingErrands = (s: GameState) => s.objects.filter((o) => BUILD[o.type].floor && !o.delivered);

function startErrand(s: GameState, c: Crew): boolean {
  if (c.calledOff === shiftKey(s)) return false;
  for (const o of pendingErrands(s)) {
    if (s.crew.some((x) => x.useObj === o.id && onErrand(x))) continue;
    if (!goTo(s, c, [nodeOf(0, o.x, o.y)])) continue;
    c.useObj = o.id;
    c.timer = 0;
    c.state = 'toErrand';
    setThought(c, `Carrying a ${BUILD[o.type].name} down`);
    return true;
  }
  return false;
}

function finishErrand(s: GameState, c: Crew) {
  const o = s.objects.find((x) => x.id === c.useObj);
  c.useObj = -1;
  if (o) {
    const def = BUILD[o.type];
    o.delivered = true;
    if (def.lastsDays) o.expires = s.time + def.lastsDays * 1440;
    markDirty();
    log(s, `${c.name} set up the ${def.name}.`, 'good', { x: o.x, y: o.y, layer: 0 });
  }
  sendCrewHome(s, c, 'Errand done. Heading home');
}

function startWork(s: GameState, c: Crew, job: JobId) {
  const rope = job === 'zalez' && waitingForCut(s, c);
  const targets = rope ? [nodeOf(1, rope.x, rope.y)] : jobTarget(s, c, job);
  if (!targets || !goTo(s, c, targets)) {
    c.jobCooldown[job] = s.time + 45;
    setThought(c, `Can't reach ${JOB[job].name}`);
    c.state = 'idle';
    c.timer = 2;
    return;
  }
  c.activeJob = job;
  c.state = 'toWork';
  setThought(c, rope ? 'Getting into position above Charm' : `Off to ${JOB[job].name}`);
}

function startSleep(s: GameState, c: Crew) {
  const bed = pickBed(s, c);
  const target = bed ?? randomDeck(s, LAYOUT.hatch);
  if (target !== null && goTo(s, c, [target])) {
    c.state = 'toBed';
    const salute = s.objects.some((o) => o.type === 'hotdog') ? 'Saluting the hot dog. ' : '';
    setThought(c, tiptoeing(s, c) ? 'Tiptoeing past the beds' : bed ? `${salute}Going to bed` : `${salute}No bed. Sleeping on the floor`);
    return;
  }
  c.bedId = -1;
  c.state = 'sleeping';
  setThought(c, 'Sleeping on the floor');
}

function startLeisure(s: GameState, c: Crew) {
  const d = getDerived(s);
  const options = d.leisure.filter((o) =>
    !s.crew.some((x) => x !== c && x.useObj === o.id && (x.state === 'leisure' || x.state === 'toLeisure'))
  );
  if (options.length && rand.chance(0.75)) {
    // Keep the normal activity roll. A favourite only breaks ties between identical seats.
    const pick = rand.pick(options);
    const usual = c.favouriteSeats?.[pick.type];
    const o = usual === undefined ? pick : options.find((candidate) => candidate.id === usual) ?? pick;
    const spots = useSpots(s, o);
    if (spots.length && goTo(s, c, spots)) {
      c.useObj = o.id;
      c.state = 'toLeisure';
      setThought(c, BUILD[o.type].hangout!);
      return;
    }
  }
  const stroll = strollTarget(s, c);
  if (stroll && goTo(s, c, [stroll.node])) {
    c.useObj = -1;
    c.state = 'toLeisure';
    setThought(c, stroll.thought);
    return;
  }
  c.state = 'leisure';
  c.timer = 30;
  setThought(c, rand.pick(IDLE_THOUGHTS));
}

const STROLL_RADIUS = 5;
const HANGOUT_RADIUS = 1.6;
const IDLE_THOUGHTS = [
  'Pacing the plywood',
  'Writing in a LiveJournal',
  'Listening to the muzak below',
  'Counting ceiling tiles',
  'Playing Snake on a Nokia',
];

const lounging = (c: Crew) => c.layer === 1 && c.state === 'leisure';

function strollTarget(s: GameState, c: Crew): { node: number; thought: string } | null {
  const pals = s.crew.filter((x) => x !== c && lounging(x) && Math.hypot(x.x - c.x, x.y - c.y) < STROLL_RADIUS * 2);
  if (pals.length && rand.chance(0.45)) {
    const pal = rand.pick(pals);
    const spot = openDeckNear(s, c, pal.x, pal.y, HANGOUT_RADIUS, 0.9);
    if (spot !== null) return { node: spot, thought: `Hanging out with ${pal.name}` };
  }
  const spot = openDeckNear(s, c, c.x, c.y, STROLL_RADIUS, 1.5);
  return spot === null ? null : { node: spot, thought: rand.pick(IDLE_THOUGHTS) };
}

function openDeckNear(s: GameState, c: Crew, x: number, y: number, maxR: number, minR: number): number | null {
  const taken = new Set(s.crew.filter((o) => o !== c).flatMap((o) => [o.goal, agentNode(o)]));
  const derived = getDerived(s);
  const tiles: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!s.deck[i] || taken.has(N + i) || isObstacle(derived, i)) continue;
    const d = Math.hypot((i % W) + 0.5 - x, Math.floor(i / W) + 0.5 - y);
    if (d >= minR && d <= maxR) tiles.push(N + i);
  }
  return tiles.length ? rand.pick(tiles) : null;
}

function faceNearestPal(s: GameState, c: Crew) {
  const pal = s.crew.find((x) =>
    x !== c && x.layer === 1 && x.state !== 'away' && Math.hypot(x.x - c.x, x.y - c.y) <= HANGOUT_RADIUS + 0.5
  );
  if (pal) c.facing = Math.atan2(pal.y - c.y, pal.x - c.x);
}

// Time to reach the panel on the current route, before waits for security.
export function panelTravel(s: GameState, c: Crew) {
  if (c.activeJob === 'breakers' && c.state === 'working') return 0;
  const copy = { ...c, state: 'toWork' as const };
  const { x, y } = LAYOUT.spots.breakers;
  if (!goTo(s, copy, [idx(x, y)])) return Infinity;
  let minutes = copy.climb;
  for (const node of copy.path.slice(copy.pathI)) {
    const tx = node % W + 0.5, ty = Math.floor(node % N / W) + 0.5;
    const layer = node >= N ? 1 : 0;
    minutes += copy.layer === layer ? Math.hypot(tx - copy.x, ty - copy.y) / paceOf(copy) : 3;
    copy.layer = layer;
    copy.x = tx;
    copy.y = ty;
  }
  return Math.ceil(minutes);
}

const STROLL_PACE = 0.65;
const DUCK_PACE = 1.35;
const strideOf = (c: Crew) => 0.92 + ((c.id * 37) % 17) / 100;
const paceOf = (c: Crew) => crewSpeed(c) * strideOf(c) * (c.state === 'toLeisure' ? STROLL_PACE : c.state === 'ducking' ? DUCK_PACE : 1);

const COVER_RADIUS = 6;
const COVER_GAP = 5;
const MAX_COVER_WAIT = 40;
const DUCK_MEMORY = 45;
const lastDuck = new WeakMap<Crew, number>();

const watcherName = (n: Npc) => (n.kind === 'janitor' ? 'the janitor' : n.name);

function duck(s: GameState, c: Crew, from: Npc): boolean {
  if (s.time - (lastDuck.get(c) ?? -Infinity) < DUCK_MEMORY) return false;
  const cover = (n: number) => {
    if (n >= N || crewDanger[n] > 0) return false;
    const x = (n % W) + 0.5;
    const y = Math.floor(n / W) + 0.5;
    return Math.hypot(x - c.x, y - c.y) <= COVER_RADIUS && Math.hypot(x - from.x, y - from.y) >= COVER_GAP
      && !lineOfSight(from.x, from.y, x, y);
  };
  if (!goTo(s, c, cover)) return false;
  lastDuck.set(c, s.time);
  c.state = 'ducking';
  c.hiding = false;
  setThought(c, `Ducking out of ${watcherName(from)}'s sight`);
  c.bubble = { text: '!', until: s.time + 5, tone: 'alert' };
  return true;
}

const watcherWithin = (s: GameState, c: Crew, r: number) =>
  s.npcs.some((n) =>
    (n.kind === 'guard' || n.kind === 'janitor') && n.state !== 'asleep' && n.state !== 'offduty' && Math.hypot(n.x - c.x, n.y - c.y) < r
  );

export function updateCrew(s: GameState, c: Crew, dt: number) {
  if (c.state === 'away') {
    if (s.time >= c.awayUntil) {
      setAssignment(s, c, 'day', 'rest');
      setAssignment(s, c, 'night', 'rest');
      c.activeJob = 'rest';
      c.calledOff = '';
      c.timer = c.workTimer = 0;
      c.hiding = false;
      setThought(c, 'Settling in');
      c.state = 'idle';
      c.layer = 1;
      c.x = LAYOUT.hatch.x + 0.5;
      c.y = LAYOUT.hatch.y + 0.5;
      c.path = [];
      c.detect = 0;
      remember(s, 'return', c.name + ' came home', 8);
      moment('returned', `${c.name} is back`, 'Out of county and up the ladder.', { bat: c });
      log(s, `${c.name} is back from county lockup, climbing up the ladder.`, 'info');
    }
    return;
  }
  const phase = phaseAt(s.time);
  const night = phase === 'night';
  const working = c.state === 'working' || c.state === 'toWork';
  const derived = getDerived(s);
  if (c.state === 'sleeping') {
    let bedBonus = c.bedId < 0 ? 7 : derived.nookOf.get(c.bedId) === 'bunkroom' ? 14 * NOOK_SLEEP_SPEED : 14;
    bedBonus *= moodRestMult(s);
    if (derived.nookSet.has('spa')) bedBonus *= 1.4;
    c.energy = Math.min(100, c.energy + (bedBonus * (has(c, 'lightsleeper') ? 1.3 : 1) * dt) / 60);
  } else {
    let drain = working ? 6 : 4.2;
    if (night && has(c, 'nightowl')) drain *= 0.6;
    if (!night && has(c, 'earlybird')) drain *= 0.6;
    if (derived.nookSet.has('rumpus')) drain *= 0.85;
    c.energy = Math.max(0, c.energy - (drain * dt) / 60);
  }
  if (s.missedMeals > 0) c.energy = Math.max(0, c.energy - (1.5 * dt) / 60);

  const prevLayer = c.layer;
  if (c.state === 'fleeing') {
    const arrived = moveAgent(c, 0.58 * (has(c, 'quick') ? 1.2 : 1), dt);
    if (prevLayer === 0 && c.layer === 1) {
      escaped(s, c);
      return;
    }
    if (arrived && c.layer === 0) startFlee(s, c);
    return;
  }

  // Never take a detour through the mall to hide. Even a one-tile home
  // has somewhere to duck, and hiding costs no job assignment or loot.
  if (c.layer === 1 && s.inspections.some((i) => i.state === 'climbing')) {
    if (c.state !== 'evacuating') {
      const dale = activeDale(s);
      const beam = dale && forecastInspection(s, dale).visible;
      const safe = (n: number) =>
        n >= N && (beam
          ? !beam.has(n - N) || n - N === idx(LAYOUT.hatch.x, LAYOUT.hatch.y) || getDerived(s).objAt.get(n - N)?.type === 'crate'
          : !inActiveInspection(s, (n - N) % W, Math.floor((n - N) / W)));
      if (safe(agentNode(c)) || !goTo(s, c, safe, ACCESS_HOME)) c.path = [];
      c.state = 'evacuating';
      c.useObj = -1;
      c.climb = 0;
      if (c.path.length) c.bubble = { text: 'Ladder!', until: s.time + 6, tone: 'alert' };
      setThought(c, 'Ladder! Everybody hide!');
    }
    // Duck in place if the ladder beats the Bat to the edge of the room.
    c.hiding = s.inspections.some((i) => i.cover && i.state === 'climbing') || moveAgent(c, crewSpeed(c), dt);
    if (c.hiding) {
      c.moving = false;
      setThought(c, 'Hiding until the ladder comes down');
    }
    return;
  }
  if (c.state === 'evacuating') {
    c.hiding = false;
    c.state = 'idle';
    return decide(s, c);
  }

  if (c.layer === 0 && c.climb <= 0) {
    const ducking = c.state === 'ducking';
    if (c.detect > 0.22 && !(ducking && c.detect <= 0.75)) {
      const source = s.npcs.find((n) => n.id === c.spottedBy);
      const close = !!source && Math.hypot(source.x - c.x, source.y - c.y) < 4.5;
      if (close && c.detect <= 0.75 && c.state !== 'toHome' && duck(s, c, source)) return;
      if (close || c.detect > 0.75) {
        c.hiding = false;
        if (c.state !== 'toHome') {
          c.waitUntil = s.time + 50;
          c.useObj = -1;
          c.bubble = { text: '!?', until: s.time + 8, tone: 'alert' };
          sendCrewHome(s, c, source ? `${source.name} is coming. Backing off` : 'Too exposed. Backing off');
        }
        moveAgent(c, crewSpeed(c) * 1.3, dt);
        if ((c.layer as number) === 1) {
          deposit(s, c);
          c.state = 'idle';
        }
        return;
      }
      if (!c.hiding) {
        c.hiding = true;
        waitThought(c, 'Hiding. Holding breath.');
        c.bubble = { text: '...', until: s.time + 6 };
      }
      c.moving = false;
      return;
    }
    if (c.hiding && c.state !== 'idle') {
      if (c.detect > 0.04) {
        c.moving = false;
        return;
      }
      c.hiding = false;
      resumeThought(c);
    }
  } else c.hiding = false;

  const moving = ['toWork', 'toHome', 'toBed', 'toLeisure', 'toErrand', 'ducking'].includes(c.state);
  if (moving) {
    if (c.state === 'toWork' && currentJob(s, c) !== c.activeJob) return decide(s, c);
    if (c.state === 'toWork' && c.activeJob === 'zalez' && c.layer === 1) {
      if (assignedJob(s, c) !== 'zalez' || c.calledOff === shiftKey(s)) return decide(s, c);
      const rope = waitingForCut(s, c);
      if (rope && c.goal !== nodeOf(1, rope.x, rope.y)) return decide(s, c);
      if (rope && c.pathI >= c.path.length) {
        c.moving = false;
        setThought(c, 'At the rope. Waiting for lights out');
        return;
      }
      if (!rope && (c.goal >= N || !(s.flags.blackoutUntil > s.time))) return decide(s, c);
    }
    const next = c.path[c.pathI];
    if (c.layer === 1 && next !== undefined && next < N && c.climb <= 0) {
      const watcher = watcherNear(s, next % W, Math.floor(next / W));
      if (watcher) {
        waitThought(c, `Waiting for ${watcher} to pass`);
        c.moving = false;
        return;
      }
    }
    if (c.layer === 0 && next !== undefined && next < N && phaseAt(s.time) !== 'open' && c.climb <= 0 && c.state !== 'ducking') {
      const nx = (next % W) + 0.5;
      const ny = Math.floor(next / W) + 0.5;
      const here = crewDanger[idx(Math.floor(c.x), Math.floor(c.y))];
      if (s.time >= c.replanAt) {
        c.replanAt = s.time + REPLAN_MINUTES;
        if (c.path.slice(c.pathI, c.pathI + LOOKAHEAD).some((n) => n < N && crewDanger[n] > 0) && c.goal >= 0) goTo(s, c, [c.goal]);
      }
      if (crewDanger[next] >= GUARD_WAIT_DANGER && here < GUARD_WAIT_DANGER / 2 && c.camWait < MAX_WAIT) {
        c.camWait += dt;
        c.moving = false;
        waitThought(c, 'Waiting for the guard to look away');
        return;
      }
      if (cameraWatching(s, nx, ny) && !cameraWatching(s, c.x, c.y) && c.camWait < 25) {
        c.camWait += dt;
        c.moving = false;
        waitThought(c, 'Timing the camera sweep');
        return;
      }
    }
    if (c.camWait > 0 && c.moving !== false) c.camWait = Math.max(0, c.camWait - dt * 0.5);
    const arrived = moveAgent(c, paceOf(c) * (tiptoeing(s, c) ? 0.72 : 1), dt);
    if (c.moving) {
      c.camWait = Math.max(0, c.camWait - dt);
      resumeThought(c);
    }
    if (prevLayer === 0 && c.layer === 1) {
      lastHome(s, c);
      deposit(s, c);
    }
    if (!arrived) {
      c.timer += dt;
      if (c.timer > 30) {
        c.timer = 0;
        if (c.goal >= 0 && !goTo(s, c, [c.goal])) {
          c.state = 'idle';
          c.path = [];
        }
      }
      return;
    }
    c.timer = 0;
    switch (c.state) {
      case 'toWork': {
        const job = currentJob(s, c);
        if (job === 'zalez' && c.activeJob === job && c.layer === 1 && waitingForCut(s, c)) return;
        if (job !== c.activeJob || jobBlocked(s, c, job)) return decide(s, c);
        if (isHomeJob(job)) {
          // The station may have moved or been claimed while we were walking.
          const station = homeObjects(s, c, job).find((o) => besideTiles(s, o).includes(agentNode(c)));
          if (!station) return decide(s, c);
          c.useObj = station.id;
          faceObject(c, station);
        } else if (job === 'popup') {
          const r = LAYOUT.rooms[s.business.popupRoom];
          c.facing = Math.atan2((r.y0 + r.y1 + 1) / 2 - c.y, (r.x0 + r.x1 + 1) / 2 - c.x);
          pitchPopup(s, c);
        } else if (c.layer === 0) faceNearbyFixture(c);
        c.state = 'working';
        c.workTimer = cycleLength(s, c, job);
        setThought(c, job === 'lostfound' && c.archetype === 'gary' ? 'I put that there.' : JOB[job].name);
        return;
      }
      case 'ducking':
        c.state = 'idle';
        c.hiding = true;
        c.timer = rand.range(5, 10);
        setThought(c, 'Hiding until the coast is clear');
        return;
      case 'toHome':
        c.state = 'idle';
        return decide(s, c);
      case 'toBed':
        c.state = 'sleeping';
        setThought(c, c.bedId >= 0 ? 'Sleeping' : 'Sleeping on the floor');
        return;
      case 'toLeisure':
        c.state = 'leisure';
        if (c.useObj >= 0) {
          c.timer = rand.range(40, 90);
          const o = s.objects.find((x) => x.id === c.useObj);
          if (o && !BUILD[o.type].seat) faceObject(c, o);
          else if (o) {
            const seats = c.favouriteSeats ??= {};
            const previous = seats[o.type];
            if (previous === undefined || !s.objects.some((other) => other.id === previous)) seats[o.type] = o.id;
          }
        } else {
          c.timer = rand.range(12, 35);
          faceNearestPal(s, c);
        }
        return;
      case 'toErrand': {
        const o = s.objects.find((x) => x.id === c.useObj);
        if (!o) return sendCrewHome(s, c, 'Errand cancelled. Heading home');
        c.state = 'errand';
        c.timer = ERRAND_MINUTES;
        setThought(c, `Setting up the ${BUILD[o.type].name}`);
        return;
      }
    }
    return;
  }

  c.moving = false;
  switch (c.state) {
    case 'working': {
      const job = currentJob(s, c);
      if (job !== c.activeJob) {
        c.useObj = -1;
        return c.layer === 0 && job === 'rest' ? sendCrewHome(s, c, 'Shift over. Heading home') : decide(s, c);
      }
      if (c.energy <= 0 && c.thought !== 'Overworked') setThought(c, 'Overworked');
      if (isHomeJob(job)) {
        const station = s.objects.find((o) => o.id === c.useObj);
        if (!station?.powered || !homeObjectReady(s, job, station)) {
          c.useObj = -1;
          return decide(s, c);
        }
        if (job === 'listings' && s.flags.blackoutUntil > s.time) return;
        station.usedUntil = s.time + 2;
      }
      c.workTimer -= dt * (fastRaid(job) && s.flags.blackoutUntil > s.time ? 1 + RAID_BONUS : 1);
      if (c.workTimer <= 0) {
        // Another Bat can take the last haul or fill the stash mid-cycle.
        if (jobBlocked(s, c, job)) {
          c.useObj = -1;
          return decide(s, c);
        }
        const before = { ...c.carrying };
        const { more, cash } = doCycle(s, c, job);
        if (c.state !== 'working') return; // A return can trigger an immediate arrest.
        if (c.layer === 0 && JOB[job].shift === 'night') c.workedNight = nightKey(s);
        if (job === 'breakers' || (isTipJob(job) && !more)) {
          for (const bat of s.crew) {
            if (bat !== c && bat.nightOrder?.job !== job) continue;
            bat.calledOff = shiftKey(s);
            delete bat.nightOrder;
          }
        }
        haulBubble(s, c, before, cash);
        if (!more || planJob(s, c) !== job) {
          c.useObj = -1;
          return decide(s, c);
        }
        c.workTimer = cycleLength(s, c, job);
      }
      return;
    }
    case 'errand': {
      c.timer -= dt;
      if (c.timer <= 0) finishErrand(s, c);
      return;
    }
    case 'eating': {
      c.timer -= dt;
      if (c.timer <= 0) {
        c.state = 'idle';
        decide(s, c);
      }
      return;
    }
    case 'sleeping': {
      const wantWork = planJob(s, c) !== 'rest' && c.energy > 45;
      if (c.energy >= 99 || wantWork) {
        c.state = 'idle';
        decide(s, c);
      }
      return;
    }
    case 'leisure': {
      c.timer -= dt;
      if (c.useObj >= 0) {
        const o = s.objects.find((x) => x.id === c.useObj);
        if (!o?.powered) {
          c.useObj = -1;
          return decide(s, c);
        }
        o.usedUntil = s.time + 2;
        if (o.type === 'arcade') gainXp(s, c, 'handy', 0.8 * dt);
        if (o.type === 'ball_pit') addHeat(c, -0.18 * dt);
      }
      if (c.useObj >= 0) remember(s, 'leisure', 'Time to unwind', 4, 0.25);
      if (c.energy > ERRAND_MIN_ENERGY && startErrand(s, c)) return;
      if (c.timer <= 0 || (planJob(s, c) !== 'rest' && c.energy > 20) || c.energy < 30) {
        c.useObj = -1;
        c.state = 'idle';
        decide(s, c);
      }
      return;
    }
    case 'idle':
    default: {
      c.timer -= dt;
      if (c.timer > 0 || (c.hiding && c.timer > -MAX_COVER_WAIT && watcherWithin(s, c, COVER_GAP + 2))) return;
      c.hiding = false;
      decide(s, c);
    }
  }
}

function watcherNear(s: GameState, x: number, y: number): string | null {
  for (const n of s.npcs) {
    if (n.kind !== 'guard' && n.kind !== 'janitor' && n.kind !== 'inspector') continue;
    if (n.state === 'asleep' || n.state === 'gone') continue;
    const d = Math.hypot(n.x - (x + 0.5), n.y - (y + 0.5));
    if (d < (n.kind === 'guard' ? 10 : 6.5) && lineOfSight(n.x, n.y, x + 0.5, y + 0.5))
      return n.kind === 'janitor' ? 'the janitor' : n.name;
  }
  return null;
}

export function callOff(s: GameState, c: Crew) {
  c.calledOff = shiftKey(s);
  if (c.state === 'away' || c.state === 'fleeing') return;
  c.useObj = -1;
  if (c.layer === 0) sendCrewHome(s, c, 'Called home. Heading back');
  else if (c.state === 'working' || c.state === 'toWork') {
    c.state = 'idle';
    c.timer = 0;
    setThought(c, 'Off this shift');
  }
}

export const outInTheMall = (c: Crew) =>
  c.state !== 'away' && c.state !== 'fleeing' && (c.layer === 0 || (c.state === 'toWork' && c.goal >= 0 && c.goal < N));

export function callAllHome(s: GameState): number {
  const out = s.crew.filter(outInTheMall);
  for (const c of out) callOff(s, c);
  if (out.length) log(s, `You called everyone home. ${out.map((c) => c.name).join(', ')} dropped what they were doing.`, 'info');
  return out.length;
}

export function startFlee(s: GameState, c: Crew) {
  c.state = 'fleeing';
  setThought(c, 'RUN!');
  c.bubble = { text: '!!', until: s.time + 20, tone: 'alert' };
  zoneState = s;
  if (!goTo(s, c, escapeGoals) && !goTo(s, c, (n: number) => n >= N)) c.path = [];
}

function escaped(s: GameState, c: Crew) {
  c.state = 'idle';
  c.detect = 0;
  c.climb = 0;
  c.timer = 0;
  deposit(s, c);
  log(s, `${c.name} made it back up. That was close.`, 'warn', { x: Math.floor(c.x), y: Math.floor(c.y), layer: 1 });
  sfx('escape');
  for (const n of s.npcs)
    if (n.chaseId === c.id) {
      n.state = 'search';
      n.timer = 20;
      n.chaseId = -1;
      n.path = [];
    }
}

export const BAIL_HOURS = 8;
const REPLAN_MINUTES = 3;
const LOOKAHEAD = 5;
const GUARD_WAIT_DANGER = 8;
const MAX_WAIT = 25;

export function crewCaught(s: GameState, c: Crew, byName: string,
  story = `${byName} caught ${c.name} red-handed in the mall after hours. The police were called.`)
{
  c.state = 'away';
  delete c.workedNight;
  c.awayUntil = Infinity;
  c.useObj = -1;
  c.path = [];
  c.moving = false;
  c.climb = 0;
  c.carrying = { cash: 0, food: 0, parts: 0, goods: 0 };
  c.detect = 0;
  c.bedId = -1;
  c.heat = HEAT_AFTER_ARREST;
  s.stats.caught++;
  remember(s, 'arrest', c.name + ' got arrested', -10);
  const phase = phaseAt(s.time);
  if (phase === 'night' || phase === 'closing') s.spottedTonight = true;
  raiseSuspicion(s, 8, `${c.name} was caught by ${byName}`);
  sfx('caught');
  const prior = s.flags[`arrests_${c.id}`] ?? 0;
  s.flags[`arrests_${c.id}`] = prior + 1;
  const bail = Math.round((80 + s.crew.length * 20 + levelOf(s) * 25) * (1 + prior * 0.75));
  const holdHours = BAIL_HOURS + Math.min(24, prior * 8);
  const repeatNote = prior > 0
    ? `\n\nThe desk sergeant knows ${c.name} by name now—bail is steeper and holding takes ${holdHours} hours.`
    : '';
  s.modals.push({
    id: s.nextId++,
    title: `${c.name} got caught`,
    art: 'caught',
    data: { crewId: c.id },
    body:
      `${story} ${c.name} didn't say a word about the ceiling.${repeatNote}\n\nPost bail and they're out in ${holdHours} hours. Or let them sit it out in county for five days.`,
    choices: [
      { label: `Post bail ($${bail})`, action: `bail:${c.id}:${bail}:${holdHours}`,
        disabled: s.cash < bail ? `$${Math.ceil(bail - s.cash)} short` : undefined },
      { label: 'Let them sit it out (5 days)', action: `wait:${c.id}` },
      ...(s.crew.length > 1 ? [{ label: 'Cut them loose', action: `cut:${c.id}` }] : []),
    ],
  });
}

export function crewLeaves(s: GameState, c: Crew, reason: string) {
  s.crew = s.crew.filter((x) => x !== c);
  moment('left', `${c.name} left the crew`, reason, { bat: c });
  log(s, `${c.name} left the crew. ${reason}`, 'bad');
  sfx('bad');
}

export const HEAT_FADE_PER_DAY = 15;
const SPOTTED_HEAT = 15;
const HEAT_AFTER_ARREST = 40;
export const HEAT_NOTICED = 25;
export const HEAT_WANTED = 60;
export const HEAT_WARNING = HEAT_WANTED;

export type CoverState = 'clean' | 'noticed' | 'wanted';
export const coverState = (c: Crew): CoverState => (c.heat >= HEAT_WANTED ? 'wanted' : c.heat >= HEAT_NOTICED ? 'noticed' : 'clean');

function heatGainMult(s: GameState, c: Crew): number {
  const invisible = (has(c, 'invisible') ? 0.1 : 1) * (costumeOf(c)?.dayHeat ?? 1);
  const crackdown = (s.flags.crackdownUntil ?? 0) > s.time ? 2 : 1;
  const halloween = s.flags.costumeDay === dayOf(s.time) ? 0 : 1;
  const [m, d] = md(dayOf(s.time));
  const blackFridayCrowd = m === 11 && d === 26 ? 0.5 : 1;
  const noticed = 0.35 + 0.65 * pressure(s, 3, 6);
  return invisible * crackdown * halloween * blackFridayCrowd * noticed;
}

export function heatTick(s: GameState, c: Crew, rate: number, dt: number) {
  const before = c.heat;
  addHeat(c, rate * (rate > 0 ? heatGainMult(s, c) : 1) * dt);
  if (before < HEAT_WARNING && c.heat >= HEAT_WARNING)
    log(s, `Security pinned ${c.name}'s photo behind the desk. Lay low or work the kiosk before Officer Dana makes an arrest.`, 'bad', {
      x: Math.floor(c.x),
      y: Math.floor(c.y),
      layer: 0,
    });
  if (c.heat >= 100 && c.state !== 'away') crewArrestedByDay(s, c);
}

export function addHeat(c: Crew, amount: number) {
  c.heat = Math.min(100, Math.max(0, c.heat + amount));
}

export function coolHeat(s: GameState, c: Crew, dt: number) {
  const lyingLow = c.layer === 1 && c.state !== 'away' && (c.dayJob === 'rest' || isHomeJob(c.dayJob)) ? 2 : 1;
  const d = getDerived(s);
  const throneBoost = d.hasThrone ? 1.25 : 1;
  const movieBoost = c.state === 'leisure' && d.nookSet.has('movie') ? 1.5 : 1;
  addHeat(c, (-HEAT_FADE_PER_DAY * lyingLow * throneBoost * movieBoost * dt) / 1440);
}

export function spottedHeat(c: Crew) {
  addHeat(c, SPOTTED_HEAT);
}

export const heatDetectMult = (c: Crew) => 1 + c.heat / 200;

function crewArrestedByDay(s: GameState, c: Crew) {
  crewCaught(s, c, 'Officer Dana',
    `Officer Dana has seen ${c.name} in the mall every day for weeks. Today she ran their name, found nothing, and called the police anyway.`);
}

export function idleBubble(s: GameState, c: Crew) {
  if (c.layer !== 1 || (c.bubble && c.bubble.until > s.time)) return;
  if (c.state === 'sleeping' && has(c, 'snorer')) c.bubble = { text: 'ZZZ', until: s.time + 6 };
  else if (c.state === 'sleeping' && rand.chance(0.05)) c.bubble = { text: 'z', until: s.time + 5 };
}

export function noiseFromCrew(s: GameState, field: Float32Array, spread: (f: Float32Array, x: number, y: number, n: number) => void) {
  for (const c of s.crew) {
    if (c.layer !== 1 || c.state === 'away') continue;
    const x = Math.floor(c.x);
    const y = Math.floor(c.y);
    if (c.moving) spread(field, x, y, has(c, 'loud') ? 0.7 : 0.28);
    if (c.state === 'sleeping' && has(c, 'snorer')) spread(field, x, y, 2.2);
  }
}
