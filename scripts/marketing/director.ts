import { app, refresh } from '../../src/app';
import { newGame } from '../../src/game/create';
import { addCrew, makeCandidate } from '../../src/game/crew';
import type { BuildId } from '../../src/game/defs';
import { C_OPEN, H, LAYOUT, W, idx } from '../../src/game/layout';
import { spawnNpc, spawnShopper } from '../../src/game/npc';
import { achievementQueue, levelUpQueue, noticeQueue, rand, sfxQueue } from '../../src/game/ops';
import { tick } from '../../src/game/sim';
import type { Agent, Crew, GameState, Npc, Placed } from '../../src/game/state';
import { addObject, canPlace, getDerived, markDirty } from '../../src/game/world';
import type { ViewState } from '../../src/render/renderer';
import { BEAT, CUTS, duration, type Caption, type Shot } from './timeline';

type Pt = { x: number; y: number };
type Cam = Pt & { z: number };

export interface Scene {
  s: GameState;
  layer?: (t: number) => 0 | 1;
  xray?: boolean;
  overlay?: ViewState['overlay'];
  cam: (t: number) => Cam;
  update?: (t: number, dt: number) => void;
  speed?: number;
  shake?: (t: number) => number;
  frozen?: (t: number) => boolean;
  hud?: 'none' | 'toasts';
  split?: number;
}

const DAY = 14 * 60;
const NIGHT = 23 * 60 + 20;
const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const easeOut = (u: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const drift = (a: Cam, b: Cam, dur: number, curve = ease) => (t: number): Cam => {
  const u = curve(t / dur);
  return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: lerp(a.z, b.z, u) };
};

function clearQueues(s: GameState) {
  s.modals = [];
  s.over = null;
  s.suspicion = 0;
  s.inspections = s.inspections.filter((i) => i.id >= 9000);
  sfxQueue.length = 0;
  noticeQueue.length = 0;
  levelUpQueue.length = 0;
  achievementQueue.length = 0;
}

function baseState(time: number): GameState {
  const s = newGame({ name: 'Jace', sprite: 'char.crew.drifter' }, 'normal', 2004);
  rand.state = 77;
  s.time = time;
  s.lastDay = Math.floor((time - 360) / 1440);
  s.cash = 18420;
  s.totalEarned = 30000;
  s.level = 10;
  s.food = 40;
  s.parts = 200;
  s.goods = 30;
  s.mood = 90;
  s.log = [];
  clearQueues(s);
  return s;
}

function deckOrder(keep: (x: number, y: number) => boolean): number[] {
  const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  const seen = new Set([hatch]);
  const order: number[] = [];
  const queue = [hatch];
  while (queue.length) {
    const i = queue.shift()!;
    const x = i % W;
    const y = Math.floor(i / W);
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ]) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = idx(nx, ny);
      if (seen.has(j) || LAYOUT.ceilingKind[j] !== C_OPEN || !keep(nx, ny)) continue;
      seen.add(j);
      order.push(j);
      queue.push(j);
    }
  }
  return order;
}

const inKingdom = (x: number, y: number) => x >= 6 && x <= 41 && y >= 2 && y <= 10;

const FURNITURE: [BuildId, number, number, boolean?][] = [
  ['splice', 7, 2],
  ['splice', 13, 2],
  ['splice', 19, 2],
  ['splice', 25, 2],
  ['splice', 31, 2],
  ['splice', 37, 2],
  ['splice', 9, 8],
  ['splice', 16, 10],
  ['splice', 21, 10],
  ['splice', 28, 10],
  ['splice', 34, 10],
  ['splice', 40, 7],
  ['battery', 22, 3],
  ['battery', 34, 3],

  ['fridge', 6, 5],
  ['hot_plate', 7, 5],
  ['cooler', 8, 5],
  ['card_table', 9, 6],
  ['fridge', 6, 6],
  ['lamp', 9, 5],
  ['crate', 6, 9],
  ['crate', 6, 10],
  ['bean_bag', 9, 9],
  ['lava_lamp', 8, 10],

  ['tv', 11, 5],
  ['tv', 12, 5],
  ['futon', 11, 7],
  ['futon', 12, 7],
  ['lava_lamp', 10, 5],
  ['lava_lamp', 13, 5],
  ['bean_bag', 10, 8],
  ['bean_bag', 13, 8],
  ['xmas', 10, 10],
  ['xmas', 13, 10],
  ['card_table', 12, 9],

  ['hotdog', 15, 5],
  ['throne', 15, 7],
  ['lamp', 14, 7],
  ['lamp', 16, 7],
  ['xmas', 14, 5],
  ['xmas', 16, 5],
  ['periscope', 17, 6],
  ['scanner', 17, 9],
  ['raccoon', 14, 10],
  ['disco_ball', 15, 9],
  ['foam', 18, 8],
  ['bean_bag', 19, 10],

  ['hot_tub', 21, 7],
  ['hot_tub', 22, 8, true],
  ['hot_tub', 26, 8],
  ['xmas', 20, 5],
  ['xmas', 22, 5],
  ['xmas', 25, 5],
  ['xmas', 27, 5],
  ['hammock', 26, 6],
  ['hammock', 27, 10, true],
  ['heater', 25, 10],
  ['bean_bag', 20, 9],
  ['lava_lamp', 20, 7],
  ['lava_lamp', 23, 10],
  ['disco_ball', 23, 6],
  ['lamp', 27, 7],

  ['workbench', 29, 6],
  ['workbench', 30, 6],
  ['crate', 28, 5],
  ['crate', 28, 6],
  ['lamp', 31, 5],
  ['pc', 30, 8],
  ['siphon', 28, 9],
  ['tv', 31, 9],
  ['bean_bag', 29, 10],
  ['fan', 28, 8],

  ['arcade', 32, 5],
  ['arcade', 33, 5],
  ['arcade', 35, 5],
  ['arcade', 36, 5],
  ['ball_pit', 33, 9],
  ['ball_pit', 35, 9],
  ['disco_ball', 32, 7],
  ['xmas', 36, 7],
  ['bean_bag', 36, 10],
  ['lava_lamp', 32, 10],

  ['bunk', 40, 5],
  ['bunk', 41, 6],
  ['bunk', 40, 9],
  ['sleeping_bag', 37, 9],
  ['sleeping_bag', 38, 10],
  ['foam', 38, 9],
  ['heater', 37, 6],
  ['lava_lamp', 37, 5],
  ['dartboard', 41, 8],
  ['xmas', 39, 5],

  ['dartboard', 27, 3],
  ['raccoon', 30, 3],
];

function put(s: GameState, type: BuildId, x: number, y: number, flipped = false): Placed | null {
  const err = canPlace(s, type, x, y);
  if (err) {
    console.log(`skip ${type} ${x},${y}: ${err}`);
    return null;
  }
  const o = addObject(s, type, x, y, flipped);
  markDirty();
  return o;
}

function kingdom(s: GameState) {
  for (const i of deckOrder(inKingdom)) s.deck[i] = 1;
  markDirty();
  for (const [t, x, y, f] of FURNITURE) put(s, t, x, y, f);
  getDerived(s);
}

const objAt = (s: GameState, type: BuildId, x: number, y: number) => s.objects.find((o) => o.type === type && o.x === x && o.y === y);

interface Pose {
  arch: string;
  name: string;
  x: number;
  y: number;
  facing?: number;
  state?: Crew['state'];
  job?: Crew['activeJob'];
  bed?: [BuildId, number, number];
  costume?: 'hotdog';
}

const POSES: Pose[] = [
  { arch: 'drifter', name: 'Jace', x: 15.5, y: 7.85, facing: -0.6 },
  { arch: 'goth', name: 'Kayla', x: 21.5, y: 7.9, facing: 0.6 },
  { arch: 'santa', name: 'Big Lou', x: 22.5, y: 8.9, facing: 2.4 },
  { arch: 'runaway', name: 'Cody', x: 26.5, y: 8.9, facing: 2.2 },
  { arch: 'skater', name: 'Tyler', x: 33.5, y: 6.35, facing: -Math.PI / 2 },
  { arch: 'kiosk', name: 'Ashley', x: 36.5, y: 6.35, facing: -Math.PI / 2 },
  { arch: 'theater', name: 'Brittany', x: 32.5, y: 8.1, state: 'working', job: 'busk' },
  { arch: 'grandma', name: 'Doris', x: 26.5, y: 6.5, state: 'sleeping', bed: ['hammock', 26, 6] },
  { arch: 'techie', name: 'Dustin', x: 29.5, y: 6.95, facing: -2.2, state: 'working', job: 'tinker' },
  { arch: 'emo', name: 'Raven', x: 35.5, y: 9.75, facing: -0.8 },
  { arch: 'mallrat', name: 'Chad', x: 11.5, y: 7.9, facing: -Math.PI / 2 },
  { arch: 'searz', name: 'Earl', x: 40.5, y: 9.5, state: 'sleeping', bed: ['bunk', 40, 9] },
];

function hold(c: Crew, state: Crew['state'] = 'leisure') {
  c.state = state;
  c.timer = 1e9;
  c.workTimer = 1e9;
  c.path = [];
  c.pathI = 0;
  c.moving = false;
  c.energy = 100;
  c.thought = '';
}

function populate(s: GameState, poses = POSES) {
  s.crew = [];
  for (const p of poses) {
    const cand = makeCandidate(s, p.arch);
    cand.name = p.name;
    if (p.arch === 'drifter') cand.sprite = 'char.crew.drifter';
    const c = addCrew(s, cand, { x: Math.floor(p.x), y: Math.floor(p.y), layer: 1 });
    c.x = p.x;
    c.y = p.y;
    c.facing = p.facing ?? 0.8;
    hold(c, p.state ?? 'leisure');
    if (p.job) c.activeJob = c.dayJob = c.nightJob = p.job;
    if (p.state === 'sleeping') c.energy = 0;
    if (p.costume) c.costume = { id: p.costume, until: 1e9 };
    if (p.bed) {
      const bed = objAt(s, ...p.bed);
      if (bed) {
        c.bedId = bed.id;
        c.x = bed.x + 0.5;
        c.y = bed.y + 0.5;
      }
    }
  }
  s.flags.ferret = 1;
  s.pet = { name: 'Bandit', x: 23.6, y: 8.3, layer: 1, path: [], pathI: 0, goal: -1, facing: 0.8, moving: false, climb: 0, napping: false,
    timer: 1e9 };
}

const crewNamed = (s: GameState, name: string) => s.crew.find((c) => c.name === name)!;

function warm(s: GameState, minutes: number, crowd: number) {
  for (let i = 0; i < crowd; i++) spawnShopper(s);
  for (let m = 0; m < minutes; m += 1) {
    if (m % 4 === 0) { for (let k = 0; k < crowd / 12; k++) spawnShopper(s); }
    tick(s, 1);
    clearQueues(s);
  }
}

function dayWorld(time = DAY, crowd = 70): GameState {
  const s = baseState(time - 50);
  kingdom(s);
  populate(s);
  warm(s, 50, crowd);
  s.time = time;
  populate(s);
  return s;
}

function nightWorld(time = NIGHT): GameState {
  const s = baseState(time);
  kingdom(s);
  populate(s);
  s.npcs = [];
  return s;
}

function along(pts: Pt[], d: number): Pt & { facing: number } {
  let left = Math.max(0, d);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= len || i === pts.length - 2) {
      const u = len ? Math.min(1, left / len) : 1;
      return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), facing: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    left -= len;
  }
  return { ...pts[0], facing: 0 };
}

const pathLength = (pts: Pt[]) => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);

function walkTo(a: Pick<Agent, 'x' | 'y' | 'facing' | 'moving'>, pts: Pt[], d: number) {
  const p = along(pts, d);
  a.moving = d > 0 && d < pathLength(pts);
  a.x = p.x;
  a.y = p.y;
  if (a.moving) a.facing = p.facing;
}

function guard(s: GameState, x: number, y: number, facing: number, name = 'Gary'): Npc {
  const g = spawnNpc(s, 'guard', Math.floor(x), Math.floor(y), { name, isGary: name === 'Gary', state: 'patrol' });
  g.x = x;
  g.y = y;
  g.facing = facing;
  return g;
}

function bubble(a: Agent, s: GameState, text: string, tone?: 'alert' | 'info' | 'happy') {
  a.bubble = { text, until: s.time + 1e6, tone };
}

function moveToMall(c: Crew, x: number, y: number, facing = 0.8) {
  hold(c);
  c.layer = 0;
  c.x = x;
  c.y = y;
  c.facing = facing;
}

let sharedDay: GameState | null = null;
const day = () => (sharedDay ??= dayWorld());
let sharedNight: GameState | null = null;
const night = () => (sharedNight ??= nightWorld(22 * 60 + 40));

const SCENES: Record<string, () => Scene> = {
  'open-wide': () => ({
    s: day(),
    speed: 5,
    layer: () => 0,
    cam: drift({ x: 26, y: 15, z: 0.95 }, { x: 23.5, y: 13, z: 1.12 }, 2.9),
  }),
  'open-foodcourt': () => ({
    s: day(),
    speed: 5,
    layer: () => 0,
    cam: drift({ x: 25, y: 9.5, z: 1.55 }, { x: 28.5, y: 9, z: 1.65 }, 2.7),
  }),
  closing: () => {
    const s = dayWorld(20 * 60 + 52, 80);
    let dark = false;
    return {
      s,
      speed: 6,
      layer: () => 0,
      cam: drift({ x: 23, y: 13.5, z: 1.15 }, { x: 23.5, y: 13.2, z: 1.3 }, 2.4),
      update: (t) => {
        if (t < 1.55 || dark) return;
        dark = true;
        s.time = 22 * 60 + 50;
        s.npcs = [];
        guard(s, 29.5, 13.5, Math.PI);
      },
    };
  },
  'bats-out': () => {
    const s = nightWorld();
    const out: [string, number][] = [
      ['Jace', 0.15],
      ['Kayla', 0.6],
      ['Tyler', 1.05],
    ];
    const path = [
      { x: 9.5, y: 3.5 },
      { x: 10.5, y: 2.9 },
      { x: 15, y: 2.9 },
    ];
    return {
      s,
      layer: () => 0,
      cam: drift({ x: 10.8, y: 3.0, z: 2.8 }, { x: 11.4, y: 3.0, z: 3.0 }, 2.2),
      update: (t) => {
        for (const [name, at] of out) {
          const c = crewNamed(s, name);
          if (t < at) {
            c.layer = 1;
            continue;
          }
          moveToMall(c, 9.5, 3.5);
          walkTo(c, path, (t - at) * 2.2);
        }
      },
    };
  },
  reveal: () => ({
    s: night(),
    layer: () => 1,
    xray: true,
    cam: drift({ x: 22, y: 8.2, z: 2.5 }, { x: 24, y: 6.5, z: 0.92 }, 8 * BEAT, easeOut),
  }),
  build: () => {
    const s = baseState(DAY);
    const order = deckOrder(inKingdom).filter((i) => {
      const x = i % W;
      const y = Math.floor(i / W);
      return y <= 10 && x <= 27;
    });
    const splices = FURNITURE.filter(([t, x]) => (t === 'splice' || t === 'battery') && x <= 27);
    const items = FURNITURE.filter(([t, x]) =>
      t !== 'splice' && t !== 'battery' && x <= 27 && t !== 'raccoon' && t !== 'tamagotchi' && t !== 'pod'
    );
    const hotTubsFirst = [...items.filter(([t]) => t === 'hot_tub'), ...items.filter(([t]) => t !== 'hot_tub')];
    let decked = 0;
    let powered = 0;
    let furnished = 0;
    const view = { overlay: 'none' as ViewState['overlay'] };
    return {
      s,
      layer: () => 1,
      get overlay() {
        return view.overlay;
      },
      cam: (t) => {
        const b = t / BEAT;
        if (b < 4) return { x: 13 + b * 0.6, y: 5 + b * 0.25, z: 1.75 };
        if (b < 8) return { x: 18 + (b - 4) * 0.4, y: 6, z: 1.45 };
        return { x: 22.6, y: 7.6, z: 2.3 - (b - 8) * 0.06 };
      },
      shake: (t) => {
        const b = t / BEAT;
        return b >= 8 && (b % 1 < 0.12 || (b % 1 > 0.5 && b % 1 < 0.62)) ? 2.5 : 0;
      },
      update: (t) => {
        const b = t / BEAT;
        const wantDeck = Math.floor(order.length * Math.min(1, b / 3.6));
        for (; decked < wantDeck; decked++) s.deck[order[decked]] = 1;
        if (decked) markDirty();
        view.overlay = b >= 4 && b < 8 ? 'power' : 'none';
        const wantPower = b < 4 ? 0 : Math.min(splices.length, Math.floor((b - 4) * 1.5) + 1);
        for (; powered < wantPower; powered++) put(s, ...splices[powered]);
        const wantItems = b < 8 ? 0 : Math.min(hotTubsFirst.length, Math.floor((b - 8) * 2) + 1);
        const burst = b >= 11 ? hotTubsFirst.length : wantItems;
        for (; furnished < burst; furnished++) put(s, ...hotTubsFirst[furnished]);
        getDerived(s);
      },
    };
  },
  'worlds-1': () => ({
    s: day(),
    speed: 5,
    layer: (t) => (t < 4 * BEAT ? 0 : 1),
    xray: true,
    cam: drift({ x: 22.5, y: 9, z: 1.75 }, { x: 22.8, y: 8.6, z: 1.9 }, 8 * BEAT),
  }),
  'worlds-2': () => ({
    s: day(),
    speed: 5,
    layer: (t) => (t < 2 * BEAT ? 0 : 1),
    xray: true,
    cam: drift({ x: 34, y: 7.6, z: 1.9 }, { x: 34.2, y: 7.4, z: 2.05 }, 4 * BEAT),
  }),
  'worlds-3': () => ({
    s: day(),
    speed: 5,
    layer: (t) => (Math.floor(t / BEAT) % 2 ? 1 : 0),
    xray: true,
    cam: drift({ x: 13.5, y: 7.4, z: 1.95 }, { x: 13.3, y: 7.2, z: 2.1 }, 4 * BEAT),
  }),
  'night-fountain': () => {
    const s = nightWorld();
    const c = crewNamed(s, 'Jace');
    moveToMall(c, 22.5, 14.55, -0.9);
    c.state = 'working';
    c.activeJob = 'fountain';
    return {
      s,
      layer: () => 0,
      cam: drift({ x: 23, y: 14.0, z: 2.8 }, { x: 22.8, y: 14.1, z: 3.1 }, 4 * BEAT),
      update: (t) => {
        if (t > 1.5 * BEAT) bubble(c, s, t > 3 * BEAT ? '+$7' : '+$11', 'happy');
      },
    };
  },
  'night-vending': () => {
    const s = nightWorld();
    const c = crewNamed(s, 'Tyler');
    moveToMall(c, 18.5, 7.5, -Math.PI / 2);
    c.state = 'working';
    c.activeJob = 'vending';
    return {
      s,
      layer: () => 0,
      cam: drift({ x: 18.7, y: 7.2, z: 3.0 }, { x: 18.6, y: 7.1, z: 3.25 }, 4 * BEAT),
      shake: (t) => (Math.floor(t / BEAT) >= 1 && t % BEAT < 0.06 ? 2 : 0),
      update: (t) => {
        if (t > 3 * BEAT) bubble(c, s, '+$4  +3 food', 'happy');
      },
    };
  },
  'night-fries': () => {
    const s = nightWorld();
    const c = crewNamed(s, 'Brittany');
    moveToMall(c, 33.5, 3.5, -2.4);
    c.state = 'working';
    c.activeJob = 'gary';
    const g = guard(s, 40.5, 3.4, Math.PI);
    const garyPath = [
      { x: 40.5, y: 3.4 },
      { x: 34.4, y: 3.4 },
    ];
    const runOff = [
      { x: 33.5, y: 3.5 },
      { x: 27.5, y: 2.6 },
    ];
    return {
      s,
      layer: () => 0,
      cam: drift({ x: 34.6, y: 2.6, z: 2.7 }, { x: 34.8, y: 2.5, z: 2.9 }, 4 * BEAT),
      update: (t) => {
        if (t > 1.2 * BEAT) {
          c.state = 'leisure';
          walkTo(c, runOff, (t - 1.2 * BEAT) * 4.2);
        }
        walkTo(g, garyPath, t * 2.6);
        if (t > 2 * BEAT) bubble(g, s, '...for me?', 'happy');
      },
    };
  },
  'night-stock': () => {
    const s = nightWorld();
    const c = crewNamed(s, 'Dustin');
    moveToMall(c, 17.5, 1.4, -2.2);
    c.state = 'working';
    c.activeJob = 'stockroom';
    const path = [
      { x: 17.5, y: 1.4 },
      { x: 16.5, y: 2.6 },
      { x: 12.5, y: 2.6 },
    ];
    return {
      s,
      layer: () => 0,
      cam: drift({ x: 17, y: 1.6, z: 2.8 }, { x: 15.2, y: 1.9, z: 2.9 }, 4 * BEAT),
      update: (t) => {
        if (t > 2 * BEAT) {
          c.state = 'leisure';
          c.carrying.parts = 8;
          bubble(c, s, '+8 parts', 'happy');
          walkTo(c, path, (t - 2 * BEAT) * 3.2);
        }
      },
    };
  },
  'chaos-spotted': () => chase(0),
  'chaos-chase': () => chase(4 * BEAT),
  'chaos-escape': () => chase(10 * BEAT, true),
  'chaos-inspect': () => {
    const s = dayWorld(9 * 60 + 40, 0);
    const raccoon = put(s, 'raccoon', 35, 7);
    s.inspections.push({ id: 9001, room: LAYOUT.roomIndex.funzone, x: 34, y: 7, radius: 3, kind: 'complaint', at: s.time, state: 'climbing',
      npcId: -1, reason: '' });
    const dale = spawnNpc(s, 'inspector', 35, 8, { name: 'Dale', state: 'climb' });
    dale.x = 35.5;
    dale.y = 8.6;
    bubble(dale, s, 'Hmm...', 'info');
    const tyler = crewNamed(s, 'Tyler');
    const raven = crewNamed(s, 'Raven');
    const brit = crewNamed(s, 'Brittany');
    const flee = new Map<Crew, Pt[]>([
      [tyler, [{ x: 33.5, y: 6.35 }, { x: 31.5, y: 4.2 }, { x: 28.5, y: 3.2 }]],
      [raven, [{ x: 35.5, y: 9.75 }, { x: 37.5, y: 10.5 }, { x: 39.5, y: 10.5 }]],
      [brit, [{ x: 32.5, y: 8.1 }, { x: 31.5, y: 10.5 }, { x: 29.5, y: 10.5 }]],
    ]);
    for (const c of flee.keys()) c.state = 'fleeing';
    void raccoon;
    return {
      s,
      layer: (t) => (t < 1.5 * BEAT ? 0 : 1),
      xray: true,
      cam: drift({ x: 34.6, y: 7.6, z: 2.2 }, { x: 34, y: 7, z: 1.55 }, 4 * BEAT, easeOut),
      shake: (t) => (t < 0.08 || (t > 2 * BEAT && t < 2 * BEAT + 0.08) ? 4 : 0),
      update: (t) => {
        for (const [c, p] of flee) walkTo(c, p, Math.max(0, t - 1.5 * BEAT) * 3.4);
      },
    };
  },
  'chaos-raccoon': () => {
    const s = dayWorld(9 * 60 + 45, 0);
    const raccoon = put(s, 'raccoon', 35, 7)!;
    s.inspections.push({ id: 9001, room: LAYOUT.roomIndex.funzone, x: 34, y: 7, radius: 3, kind: 'complaint', at: s.time, state: 'climbing',
      npcId: -1, reason: '' });
    for (const n of ['Tyler', 'Raven', 'Brittany']) {
      const c = crewNamed(s, n);
      c.x = n === 'Tyler' ? 30.2 : n === 'Raven' ? 38.6 : 30.4;
      c.y = n === 'Tyler' ? 4.2 : n === 'Raven' ? 10.5 : 10.4;
      hold(c);
    }
    let done = false;
    return {
      s,
      layer: () => 1,
      xray: true,
      hud: 'toasts',
      cam: drift({ x: 34.5, y: 6, z: 1.9 }, { x: 34.2, y: 6.4, z: 2.1 }, 6 * BEAT),
      update: (t) => {
        if (done || t < 2 * BEAT) return;
        done = true;
        s.inspections = [];
        s.objects = s.objects.filter((o) => o !== raccoon);
        markDirty();
        app.toasts = [{ id: 1, text: '🏆 Achievement: It Was Raccoons', tone: 'achievement', until: performance.now() + 4000 }];
        for (const n of ['Tyler', 'Raven', 'Brittany'])
          bubble(crewNamed(s, n), s, n === 'Raven' ? '...' : n === 'Tyler' ? 'nice' : '♪', 'happy');
      },
    };
  },
  'gag-hotdog-card': () => ({ s: day(), speed: 5, layer: () => 0, cam: () => ({ x: 22.5, y: 15.5, z: 1.7 }) }),
  'gag-hotdog': () => {
    const s = dayWorld(DAY + 30, 80);
    const kayla = crewNamed(s, 'Kayla');
    moveToMall(kayla, 22.5, 16.5, 0.6);
    kayla.costume = { id: 'hotdog', until: 1e9 };
    kayla.state = 'working';
    kayla.activeJob = 'busk';
    return {
      s,
      speed: 5,
      layer: () => 0,
      cam: drift({ x: 22.4, y: 16.0, z: 2.9 }, { x: 22.4, y: 16.1, z: 3.1 }, 4 * BEAT),
      update: (t) => {
        moveToMall(kayla, 22.5, 16.5, 0.6);
        kayla.state = 'working';
        kayla.detect = 0;
        if (t > 0.5 * BEAT) bubble(kayla, s, '+$24', 'happy');
      },
    };
  },
  'gag-ferret-card': () => ({ s: day(), speed: 5, layer: () => 1, xray: true, cam: () => ({ x: 22.5, y: 8, z: 2.2 }) }),
  'gag-bandit': () => {
    const s = day();
    const pet = s.pet!;
    const path = [
      { x: 20.4, y: 9.6 },
      { x: 21.3, y: 9.0 },
      { x: 23.4, y: 9.2 },
      { x: 23.6, y: 7.4 },
    ];
    return {
      s,
      speed: 5,
      layer: () => 1,
      xray: true,
      cam: () => ({ x: pet.x, y: pet.y - 0.3, z: 2.6 }),
      update: (t) => walkTo(pet, path, t * 3.6),
    };
  },
  'gag-furby-card': () => ({ s: day(), speed: 5, layer: () => 0, cam: () => ({ x: 34.5, y: 19, z: 1.8 }) }),
  'gag-vent-card': () => ({ s: day(), speed: 5, layer: () => 0, cam: () => ({ x: 30, y: 7.5, z: 1.9 }) }),
  stakes: () => {
    const s = night();
    return {
      s,
      layer: () => 1,
      xray: true,
      cam: drift({ x: 24, y: 6, z: 0.95 }, { x: 24, y: 6.2, z: 1.08 }, 8 * BEAT),
    };
  },
  logo: () => ({
    s: day(),
    speed: 5,
    layer: () => 1,
    xray: true,
    cam: drift({ x: 21, y: 6.5, z: 1.1 }, { x: 27, y: 7, z: 1.2 }, 12 * BEAT),
  }),
  cutaway: () => ({
    s: day(),
    speed: 5,
    split: 10.5,
    cam: drift({ x: 15, y: 9.6, z: 1.7 }, { x: 31, y: 9.6, z: 1.7 }, 6, (u) => u),
  }),
  'stinger-gary': () => stinger(false),
  'stinger-reveal': () => stinger(true),
  end: () => ({ s: nightWorld(), layer: () => 0, cam: () => ({ x: 24, y: 13, z: 1 }) }),
};

let chaseWorld: { s: GameState; c: Crew; g: Npc; run: Pt[]; gary: Pt[] } | null = null;

function chase(offset: number, escape = false): Scene {
  if (!chaseWorld) {
    const s = nightWorld();
    const c = crewNamed(s, 'Jace');
    moveToMall(c, 22.5, 14.55, -0.9);
    c.carrying.cash = 30;
    const g = guard(s, 27.5, 15.4, Math.PI);
    const run = [
      { x: 22.5, y: 14.55 },
      { x: 19.6, y: 11.6 },
      { x: 19.4, y: 10.5 },
      { x: 18.5, y: 9.5 },
      { x: 18.5, y: 3.5 },
      { x: 9.5, y: 3.5 },
    ];
    const gary = [{ x: 27.5, y: 15.4 }, { x: 25.2, y: 15.6 }, { x: 22.6, y: 15.5 }, ...run];
    chaseWorld = { s, c, g, run, gary };
  }
  const { s, c, g, run, gary } = chaseWorld;
  const SPOT = 1 * BEAT;
  const RUN = 2 * BEAT;
  const speed = 4.2;
  const runLen = pathLength(run);
  const escapeAt = (runLen - 2.4) / speed + RUN;
  return {
    s,
    layer: () => 0,
    cam: (t) => {
      const T = t + (escape ? escapeAt - 0.1 : offset);
      if (T < RUN) return { x: 23.8, y: 13.9, z: lerp(2.0, 2.5, ease(T / RUN)) };
      if (escape) return { x: 10.6, y: 3.6, z: 2.4 };
      return { x: (c.x + g.x) / 2, y: (c.y + g.y) / 2 - 0.3, z: 2.15 };
    },
    shake: (t) => {
      const T = t + offset;
      return !escape && T > SPOT && T < SPOT + 0.25 ? 5 : 0;
    },
    update: (t) => {
      const T = t + (escape ? escapeAt - 0.1 : offset);
      if (T < SPOT) {
        c.state = 'working';
        c.activeJob = 'fountain';
        c.detect = Math.min(0.95, T / SPOT);
        walkTo(g, gary, T * 1.4);
        g.facing = Math.atan2(c.y - g.y, c.x - g.x);
        return;
      }
      c.detect = 0;
      c.state = 'fleeing';
      bubble(c, s, '!!', 'alert');
      g.state = 'chase';
      bubble(g, s, 'HEY!', 'alert');
      if (T < RUN) {
        g.facing = Math.atan2(c.y - g.y, c.x - g.x);
        c.facing = Math.PI * 0.75;
        return;
      }
      const d = (T - RUN) * speed;
      walkTo(c, run, d);
      const gd = SPOT * 1.4 + (T - SPOT) * speed * 0.8;
      walkTo(g, gary, Math.min(gd, pathLength(gary) - 1.4));
      if (d >= runLen) {
        c.layer = 1;
        g.state = 'search';
        bubble(g, s, 'Where...?', 'info');
        g.moving = false;
      }
    },
  };
}

function stinger(reveal: boolean): Scene {
  const s = nightWorld(23 * 60 + 50);
  const g = guard(s, 20.4, 10.2, 0);
  const path = [
    { x: 20.4, y: 10.2 },
    { x: 22.6, y: 9.4 },
  ];
  const lines: [string, string][] = [
    ['Kayla', '!'],
    ['Big Lou', '!'],
    ['Jace', '!'],
    ['Chad', '...'],
    ['Brittany', '!'],
    ['Dustin', '!'],
  ];
  if (reveal) {
    g.x = 22.6;
    g.y = 9.4;
    g.facing = -Math.PI / 2;
    bubble(g, s, '?', 'info');
    for (const [n, text] of lines) bubble(crewNamed(s, n), s, text, 'info');
  }
  return {
    s,
    layer: () => (reveal ? 1 : 0),
    xray: true,
    frozen: () => reveal,
    cam: reveal
      ? drift({ x: 22.3, y: 8.4, z: 2.05 }, { x: 22.1, y: 8.2, z: 2.2 }, 2.6)
      : drift({ x: 21, y: 9.2, z: 2.25 }, { x: 22.2, y: 9.0, z: 2.45 }, 3.2),
    update: (t) => {
      if (reveal) return;
      walkTo(g, path, t * 2.6);
      if (t > 1.15) {
        g.moving = false;
        g.facing = -Math.PI / 2;
        bubble(g, s, '?', 'info');
      }
    },
  };
}

// Reusable sets, actors and camera moves for standalone trailer cuts.
export const stage = {
  baseState,
  dayWorld,
  nightWorld,
  warm,
  deckOrder,
  put,
  populate,
  walkTo,
  bubble,
  clearQueues,
  chase,
  drift,
  ease,
  easeOut,
  lerp,
  scene: (id: string) => SCENES[id](),
};

const CSS = `
#cine { position: fixed; inset: 0; z-index: 1000; pointer-events: none; overflow: hidden; }
body.cine-hud-none #ui { display: none; }
body.cine-hud-toasts .hud > *:not(.toasts) { display: none !important; }
body.cine-hud-toasts #ui { zoom: calc(var(--u) * 1.5); }
body.cine-hud-toasts .toasts { top: 38%; bottom: auto; }
.cine-slam { position: absolute; left: 0; right: 0; bottom: 9%; text-align: center; font-family: var(--display); line-height: 0.86; letter-spacing: 2px; }
.cine-slam .line { display: block; font-size: calc(var(--u) * 132px); background: linear-gradient(180deg, #ffffff 0%, var(--teal-4) 40%, var(--teal-2) 50%, var(--teal-1) 53%, var(--teal-3) 76%, #ffffff 100%); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(calc(var(--u) * 6px) calc(var(--u) * 6px) 0 var(--pink-2)) drop-shadow(calc(var(--u) * 4px) calc(var(--u) * 4px) 0 var(--ink)) drop-shadow(0 0 calc(var(--u) * 2px) var(--ink)); transform-origin: 50% 60%; }
.cine-band { position: absolute; left: 0; right: 0; bottom: 0; height: 42%; background: linear-gradient(180deg, transparent, rgba(13, 10, 18, 0.55) 60%, rgba(13, 10, 18, 0.75)); }
.cine-tag { position: absolute; left: 5%; top: 7%; font-family: var(--label); text-transform: uppercase; font-size: calc(var(--u) * 40px); letter-spacing: calc(var(--u) * 8px); color: var(--pink-4); text-shadow: calc(var(--u) * 3px) calc(var(--u) * 3px) 0 var(--pink-1); padding: calc(var(--u) * 6px) calc(var(--u) * 18px); background: rgba(13, 10, 18, 0.7); }
.cine-pa { position: absolute; left: 50%; top: 7%; transform: translateX(-50%); width: calc(var(--u) * 1100px); max-width: 90%; zoom: calc(var(--u) * 1.6); }
.cine-pa .panel-head { margin-bottom: 0; }
.cine-pa .body { padding: 12px 16px 14px; font-size: 18px; line-height: 1.4; color: var(--cream); min-height: 58px; }
.cine-log { position: absolute; left: 50%; bottom: 9%; transform: translateX(-50%); zoom: calc(var(--u) * 2.4); padding: 10px 18px 12px; font-size: 20px; color: var(--cream); white-space: nowrap; }
.cine-log b { color: var(--gold); font-weight: 600; margin-right: 8px; }
.cine-cardwrap { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.18) 0 2px, transparent 2px 4px), radial-gradient(ellipse at center, rgba(40, 21, 79, 0.45), rgba(0, 0, 0, 0.7)); }
.cine-cardwrap .modal { zoom: calc(var(--u) * 2); overflow: visible; max-height: none; }
.cine-cardwrap .modal-art img { width: 128px; height: 128px; image-rendering: pixelated; }
.cine-cardwrap .btn.pressed { filter: brightness(1.25); transform: translateY(2px); }
.cine-flash { position: absolute; inset: 0; background: #fff; }
.cine-logo, .cine-end { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
.cine-logo .title-card { zoom: calc(var(--u) * 1.35); }
.cine-logo .title-tag { font-size: 18px; }
.cine-logo .cta { margin-top: 6px; font-family: var(--display); font-size: 40px; letter-spacing: 1px; color: var(--gold); text-shadow: 3px 3px 0 var(--ink); }
.cine-logo .url { font-family: var(--label); font-size: 28px; letter-spacing: 3px; color: var(--teal-4); text-shadow: 2px 2px 0 var(--ink); }
.cine-end { background: #07060c; }
#cine.portrait .cine-slam { bottom: 12%; }
#cine.portrait .cine-slam .line { font-size: 100px; }
#cine.portrait .cine-pa { width: 600px; top: 9%; }
#cine.portrait .cine-tag { top: 9%; font-size: 34px; }
#cine.portrait .cine-cardwrap .modal { zoom: 1.85; }
#cine.portrait .cine-board { zoom: 1.45; width: 600px; }
#cine.portrait .cine-board .sold { right: -30px; }
#cine.portrait .cine-log { zoom: 2.1; }
.cine-end .title-card { zoom: calc(var(--u) * 1.5); }
.cine-end .title-tag { font-size: 20px; }
.cine-board { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 640px; zoom: calc(var(--u) * 1.5); padding: 0 0 14px; }
.cine-board .row { display: flex; justify-content: space-between; align-items: baseline; padding: 6px 20px; font-family: var(--label); text-transform: uppercase; font-size: 24px; color: var(--muted); }
.cine-board .row b { font-family: var(--display); font-weight: normal; font-size: 60px; letter-spacing: 1px; color: var(--cream); }
.cine-board .row.you b { color: var(--green-hi); }
.cine-board .sold { position: absolute; right: -120px; top: -96px; font-family: var(--display); font-size: 92px; color: var(--pink-3); border: 8px solid var(--pink-3); padding: 0 18px; transform: rotate(-14deg); text-shadow: 4px 4px 0 var(--ink); box-shadow: 4px 4px 0 var(--ink); background: rgba(13, 10, 18, 0.6); }
`;

const viewOf = (layer: 0 | 1, xray: boolean, overlay: ViewState['overlay'] = 'none'): ViewState => ({
  ...app.view,
  layer,
  xray,
  overlay,
  hover: null,
  build: null,
  moving: null,
  demolish: false,
  dragStart: null,
  selectedCrew: null,
  flip: false,
});

const splitBuffer = document.createElement('canvas');

function drawSplit(s: GameState, cutY: number, clock: number, scale: number) {
  const renderer = app.renderer!;
  const canvas = renderer.canvas;
  splitBuffer.width = canvas.width;
  splitBuffer.height = canvas.height;
  renderer.draw(s, viewOf(0, false), clock);
  splitBuffer.getContext('2d')!.drawImage(canvas, 0, 0);
  renderer.draw(s, viewOf(1, true), clock);
  const a = renderer.worldToScreen(-40, cutY);
  const b = renderer.worldToScreen(90, cutY);
  const ctx = renderer.ctx as CanvasRenderingContext2D;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(b.x, b.y + 1e5);
  ctx.lineTo(a.x, a.y + 1e5);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(splitBuffer, 0, 0);
  ctx.restore();
  for (const [color, width, offset] of [
    ['#0d0a12', 11, 0],
    ['#2aa6a0', 7, -2],
    ['#dc348c', 4, 1],
    ['#ffc93e', 2, 3],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * scale;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y + offset * scale);
    ctx.lineTo(b.x, b.y + offset * scale);
    ctx.stroke();
  }
  ctx.restore();
}

interface Live {
  cap: Caption & { t0: number; t1: number };
  el: HTMLElement;
}

function buildCaption(cap: Caption): HTMLElement {
  const el = document.createElement('div');
  switch (cap.style) {
    case 'slam':
      el.className = 'cine-slam-wrap';
      el.innerHTML = `<div class="cine-band"></div><div class="cine-slam">${
        cap.text!.split('|').map((l) => `<span class="line">${l}</span>`).join('')
      }</div>`;
      break;
    case 'tag':
      el.className = 'cine-tag';
      el.textContent = cap.text!;
      break;
    case 'pa':
      el.className = 'cine-pa panel';
      el.innerHTML =
        `<div class="panel-head"><span>Northgate Mall PA</span><small>Now playing: muzak</small></div><div class="body"></div>`;
      break;
    case 'log':
      el.className = 'cine-log panel';
      el.innerHTML = `${cap.from ? `<b>${cap.from}</b>` : ''}${cap.text}`;
      break;
    case 'card': {
      el.className = 'cine-cardwrap';
      const src = cap.art!.startsWith('/') ? cap.art! : `/src/assets/icons/${cap.art}.png`;
      el.innerHTML =
        `<div class="modal panel"><div class="modal-art"><img src="${src}"></div><h2>${cap.title}</h2><div class="modal-body"><p>${cap.text}</p></div><div class="modal-choices"><button class="btn big">${cap.button}</button></div></div>`;
      break;
    }
    case 'flash':
      el.className = 'cine-flash';
      break;
    case 'logo':
      el.className = 'cine-logo title-screen';
      el.innerHTML =
        `<div class="vapor-grid"></div><div class="title-card"><div class="title-sub">Northgate Mall · Fall 2004</div><h1 class="title-logo">MALL<br>BATS</h1><div class="title-tag">Build a kingdom in the ceiling. Come out at night. Don't get caught.</div><div class="cta">Play free in your browser</div><div class="url">mall-bats.vercel.app</div></div>`;
      break;
    case 'end':
      el.className = 'cine-end';
      el.innerHTML =
        `<div class="title-card"><h1 class="title-logo">MALL<br>BATS</h1><div class="title-tag">Free in your browser · mall-bats.vercel.app</div></div>`;
      break;
  }
  return el;
}

function animateCaption(live: Live, age: number) {
  const { cap, el } = live;
  if (cap.style === 'slam') {
    el.querySelectorAll<HTMLElement>('.line').forEach((line, i) => {
      const a = age - i * BEAT * 2;
      const shown = a >= 0;
      line.style.visibility = shown ? 'visible' : 'hidden';
      const k = shown ? Math.exp(-a * 16) : 1;
      line.style.transform = `skewY(-4deg) scale(${1 + 0.55 * k + a * 0.015}) rotate(${-3 * k}deg)`;
    });
  } else if (cap.style === 'pa') {
    const body = el.querySelector<HTMLElement>('.body')!;
    body.textContent = cap.text!.slice(0, Math.floor(Math.max(0, age - 0.15) * 52));
  } else if (cap.style === 'flash') {
    el.style.opacity = String(Math.max(0, 1 - age / (cap.t1 - cap.t0)));
  } else if (cap.style === 'card') {
    const btn = el.querySelector<HTMLElement>('.btn')!;
    btn.classList.toggle('pressed', age > BEAT * 2);
  } else if (cap.style === 'logo') {
    const logo = el.querySelector<HTMLElement>('.title-logo')!;
    const k = Math.exp(-age * 9);
    logo.style.transform = `skewY(-4deg) scale(${1 + 0.6 * k})`;
    el.querySelector<HTMLElement>('.title-tag')!.style.visibility = age > BEAT * 2 ? 'visible' : 'hidden';
    el.querySelector<HTMLElement>('.cta')!.style.visibility = age > BEAT * 4 ? 'visible' : 'hidden';
    el.querySelector<HTMLElement>('.url')!.style.visibility = age > BEAT * 4 ? 'visible' : 'hidden';
    el.style.opacity = String(Math.min(1, age / 0.12));
  } else if (cap.style === 'log') {
    el.style.opacity = String(Math.min(1, age / 0.1));
  }
}

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

function auctionBoard(root: HTMLElement, age: number | null) {
  let el = root.querySelector<HTMLElement>('.cine-board');
  if (age === null) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.className = 'cine-board panel';
    el.innerHTML =
      `<div class="panel-head"><span>Auction · Dec 31 · Noon</span></div><div class="row"><span>Developer's bid</span><b>$42,500</b></div><div class="row you"><span>Your cash</span><b class="cash"></b></div><div class="sold">SOLD</div>`;
    root.appendChild(el);
  }
  const u = Math.min(1, age / (BEAT * 1.9));
  el.querySelector<HTMLElement>('.cash')!.textContent = money(18420 + (46870 - 18420) * (1 - Math.pow(1 - u, 2)));
  const stamp = el.querySelector<HTMLElement>('.sold')!;
  const sa = age - BEAT * 2;
  stamp.style.visibility = sa >= 0 ? 'visible' : 'hidden';
  stamp.style.transform = `rotate(-14deg) scale(${1 + 1.2 * Math.exp(-Math.max(0, sa) * 18)})`;
}

export function install(opts: { cut: string; clean: boolean; fps: number }) {
  const shots: Shot[] = CUTS[opts.cut];
  const total = duration(shots);
  const fps = opts.fps;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.id = 'cine';
  root.classList.toggle('portrait', window.innerHeight > window.innerWidth);
  document.body.appendChild(root);
  document.documentElement.style.setProperty('--u', String(Math.min(window.innerHeight / 1080, window.innerWidth / 1080)));
  (app.renderer as unknown as { drawRoomLabels: () => void }).drawRoomLabels = () => {};
  const captions = opts.clean
    ? []
    : shots.flatMap((shot) =>
      (shot.captions ?? []).map((c) => ({ ...c, t0: shot.start + c.at * shot.unit,
        t1: shot.start + (c.at + (c.dur ?? shot.dur / shot.unit - c.at)) * shot.unit })
      )
    );
  const live = new Map<object, Live>();
  const renderer = app.renderer!;
  const area = Math.sqrt((window.innerWidth * window.innerHeight) / (1920 * 1080));
  const portrait = window.innerHeight > window.innerWidth;
  const zoomScale = area * (portrait ? 1.1 : 1);

  let frame = 0;
  let current: Shot | null = null;
  let scene: Scene | null = null;
  let clock = 0;

  app.menu = 'none';
  app.paused = true;

  function enter(shot: Shot) {
    current = shot;
    scene = SCENES[shot.id]();
    app.state = scene.s;
    app.screen = 'game';
    app.toasts = [];
    app.levelUp = null;
    document.body.className = `cine-hud-${scene.hud ?? 'none'}`;
    refresh();
  }

  function render(T: number) {
    const shot = shots.find((s) => T >= s.start && T < s.start + s.dur) ?? shots[shots.length - 1];
    if (shot !== current) enter(shot);
    const sc = scene!;
    const t = T - shot.start;
    const dt = 1 / fps;
    sc.update?.(t, dt);
    if (sc.speed) {
      tick(sc.s, dt * sc.speed);
      clearQueues(sc.s);
      sc.update?.(t, 0);
    }
    if (!sc.frozen?.(t)) clock += (dt * 1000) / 33;
    const cam = sc.cam(t);
    renderer.cam.zoom = cam.z * zoomScale;
    renderer.centerOn(cam.x, cam.y);
    const shake = sc.shake?.(t) ?? 0;
    if (shake) {
      renderer.cam.x += Math.sin(frame * 2.7) * shake * area;
      renderer.cam.y += Math.cos(frame * 3.3) * shake * area;
    }
    const layer = sc.layer?.(t) ?? 0;
    const view = viewOf(layer, !!sc.xray && layer === 1, sc.overlay);
    if (sc.split !== undefined) drawSplit(sc.s, sc.split, clock, area);
    else renderer.draw(sc.s, view, clock);
    if (sc.hud && sc.hud !== 'none') refresh();

    const want = captions.filter((c) => T >= c.t0 && T < c.t1);
    for (const [key, l] of live)
      if (!want.includes(l.cap)) {
        l.el.remove();
        live.delete(key);
      }
    for (const cap of want) {
      if (!live.has(cap)) {
        const el = buildCaption(cap);
        root.appendChild(el);
        live.set(cap, { cap, el });
      }
      animateCaption(live.get(cap)!, T - cap.t0);
    }
    const stakes = shots.find((s) => s.id === 'stakes');
    auctionBoard(root,
      !opts.clean && stakes && T >= stakes.start + 4 * BEAT && T < stakes.start + stakes.dur ? T - stakes.start - 4 * BEAT : null);
  }

  (window as unknown as { __director: unknown }).__director = {
    seek(t: number) {
      frame = Math.round(t * fps);
      const shot = shots.find((s) => t >= s.start && t < s.start + s.dur) ?? shots[0];
      for (let f = Math.round(shot.start * fps); f < frame; f++) render(f / fps);
    },
  };
  (window as unknown as { __vt: { after: unknown } }).__vt.after = () => {
    render(frame / fps);
    frame++;
  };
  return total;
}

type Layout = 'left' | 'top' | 'none' | 'only';

const POSTERS: Record<string, { scene: () => Scene | Promise<Scene>; layout: Layout; zoom: number }> = {
  social: {
    scene: async () => {
      const { furnished } = await import('./one-more');
      const s = furnished(dayWorld(DAY, 52));
      const split = 11;
      s.npcs = s.npcs.filter((n) => n.y > split + 1);
      return { s, split, cam: () => ({ x: 25.55, y: 11.25, z: 3.31 }) };
    },
    layout: 'left',
    zoom: 1.1,
  },
  hero: { scene: () => ({ s: day(), split: 10.5, cam: () => ({ x: 23, y: 9.8, z: 1.3 }) }), layout: 'none', zoom: 1 },
  'hero-night': { scene: () => ({ s: night(), split: 10.5, cam: () => ({ x: 23, y: 9.8, z: 1.3 }) }), layout: 'none', zoom: 1 },
  wide: { scene: () => ({ s: day(), split: 10.5, cam: () => ({ x: 21.5, y: 9.4, z: 1.5 }) }), layout: 'left', zoom: 1 },
  tall: { scene: () => ({ s: day(), split: 10.5, cam: () => ({ x: 22.8, y: 9.4, z: 1.55 }) }), layout: 'top', zoom: 1 },
  logo: { scene: () => ({ s: day(), cam: () => ({ x: 22, y: 9, z: 1 }) }), layout: 'only', zoom: 1 },
};

const POSTER_CSS = `
html.poster #devtools { display: none !important; }
html.poster, html.poster body { background: transparent !important; }
html.poster.only #world { display: none; }
.cine-poster { position: absolute; inset: 0; display: flex; }
.cine-poster.left { align-items: center; justify-content: flex-start; padding-left: 5%; background: linear-gradient(90deg, rgba(13, 10, 18, 0.88), rgba(13, 10, 18, 0.55) 38%, transparent 62%); }
.cine-poster.top { align-items: flex-start; justify-content: center; padding-top: 7%; background: linear-gradient(180deg, rgba(13, 10, 18, 0.9), rgba(13, 10, 18, 0.5) 32%, transparent 55%); }
.cine-poster.only { align-items: center; justify-content: center; }
.cine-poster .title-card { text-align: center; }
.cine-poster .title-logo { margin: 14px 0 18px; }
.cine-poster.only .title-logo { margin: 0; }
`;

export async function poster(name: string, titleOnly = false) {
  const def = POSTERS[name];
  const w = window.innerWidth;
  const h = window.innerHeight;
  const area = Math.sqrt((w * h) / (1920 * 1080));
  document.documentElement.classList.add('poster', def.layout);
  const style = document.createElement('style');
  style.textContent = CSS + POSTER_CSS;
  document.head.appendChild(style);
  const sc = await def.scene();
  app.state = sc.s;
  app.screen = 'game';
  document.body.className = 'cine-hud-none';
  refresh();
  Object.assign(app.renderer!, { drawRoomLabels: () => {}, drawAgentHud: () => {} });
  const renderer = app.renderer!;
  const cam = sc.cam(0);
  renderer.cam.zoom = cam.z * area;
  renderer.centerOn(cam.x, cam.y);
  const clock = 400;
  if (sc.split !== undefined) drawSplit(sc.s, sc.split, clock, area);
  else renderer.draw(sc.s, viewOf(1, true), clock);
  if (def.layout === 'none') return;
  const root = document.createElement('div');
  root.id = 'cine';
  root.innerHTML =
    `<div class="cine-poster ${def.layout}"><div class="title-card"><div class="title-sub">Northgate Mall · Fall 2004</div><h1 class="title-logo">MALL<br>BATS</h1><div class="title-tag">Build a kingdom in the ceiling. Don't get caught.</div></div></div>`;
  document.body.appendChild(root);
  const card = root.querySelector<HTMLElement>('.title-card')!;
  const fit = def.layout === 'only'
    ? Math.min(w / 640, h / 420)
    : def.layout === 'left'
    ? Math.min(h / 560, w / 1100)
    : Math.min(w / 640, h / 900);
  card.style.zoom = String(fit * def.zoom);
  if (titleOnly || def.layout === 'only') {
    card.querySelector<HTMLElement>('.title-sub')!.remove();
    card.querySelector<HTMLElement>('.title-tag')!.remove();
  }
  if (h < 260) card.querySelector<HTMLElement>('.title-tag')?.remove();
}
